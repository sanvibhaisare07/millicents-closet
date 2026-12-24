"""Conservative separation for a visible pair of contrasting scoop bindings."""
import numpy as np
from PIL import Image


def _binding(values, span):
    # A thin edge band, interior, another band of the same polarity, then cloth.
    # Evaluate both polarities relative to local contrast. No palette assumptions.
    if len(values) < 7 or np.ptp(values) < 80:
        return None
    high = values > (np.min(values) + np.max(values)) / 2
    edges = np.flatnonzero(high[1:] != high[:-1]) + 1
    if len(edges) < 3:
        return None
    a, b, c = edges[:3]
    if not (max(1, .009 * span) <= min(a, c-b) and max(a, c-b) <= .075 * span
            and .012 * span <= b-a and b <= .16 * span and c < len(values)-1):
        return None
    if min(abs(values[:a].mean() - values[a:b].mean()),
           abs(values[b:c].mean() - values[a:b].mean()),
           abs(values[b:c].mean() - values[c:].mean())) < 60:
        return None
    return int(b)


def rear_binding_mask(cutout, family, landmarks):
    mask = np.zeros((cutout.height, cutout.width), dtype=np.uint8)
    if family != "tee" or "shoulder" not in landmarks:
        return Image.fromarray(mask)
    shoulders = landmarks["shoulder"]
    cx, cy = shoulders.mean(axis=0)
    span = np.ptp(shoulders[:, 0])
    if span < 50:
        return Image.fromarray(mask)
    alpha = np.asarray(cutout.getchannel("A"))
    light = np.asarray(cutout.convert("L"), dtype=float)
    samples = []
    for x in range(max(0, round(cx - span*.37)), min(cutout.width, round(cx + span*.37))):
        ys = np.flatnonzero(alpha[:, x] >= 128)
        if not len(ys) or abs(ys[0]-cy) > .17*span:
            continue
        y = ys[0]
        end = y + round(.21 * span)
        if np.min(alpha[y:end, x]) < 128:
            continue
        gap = _binding(light[y:end, x], span)
        if gap is not None:
            samples.append((x, y, gap))
    if len(samples) < .34*span:
        return Image.fromarray(mask)
    xs, back, gaps = np.transpose(samples)
    front = back + gaps
    center = abs(xs-cx) < .07*span
    wings = (xs < cx-.17*span, xs > cx+.17*span)
    # Require continuous, converging arcs on both sides. Parallel stripes,
    # single rims, interrupted collars and tags must not become openings.
    if (center.sum() < .08*span or np.diff(xs).max() > .055*span or
            np.max(abs(np.diff(front))) > .045*span):
        return Image.fromarray(mask)
    for side in wings:
        if (side.sum() < .035*span or
                np.median(front[center])-np.median(front[side]) < .04*span or
                np.median(gaps[center])-np.median(gaps[side]) < .014*span):
            return Image.fromarray(mask)
    for x in range(xs[0], xs[-1]+1):
        edge = round(np.interp(x, xs, front))
        mask[:edge, x] = alpha[:edge, x]
    return Image.fromarray(mask)


def _tagged_collar(cutout, shoulders):
    """Require a shallow central scoop and a small isolated neck label inside it."""
    pixels = np.asarray(cutout)
    alpha = pixels[:, :, 3]
    light = np.asarray(cutout.convert("L"), dtype=float)
    cx = round(shoulders[:, 0].mean())
    width = np.ptp(shoulders[:, 0])
    radius = round(.35 * width)
    if radius < 18 or cx-radius < 0 or cx+radius >= cutout.width:
        return
    columns = alpha[:, cx-radius:cx+radius+1] >= 128
    if not columns.any(axis=0).all():
        return
    rim = columns.argmax(axis=0)
    y = round(np.median(rim[radius-2:radius+3]))
    rise = y - np.array([rim[:radius//3].min(), rim[-radius//3:].min()])
    if min(rise) < .045*width or max(rise) > .145*width or np.ptp(rise) > .04*width:
        return
    # An isolated compact run must return to the same fabric on both sides.
    half = round(.15 * width)
    matches = []
    for j in range(y+2, min(cutout.height, y+round(.085*width))):
        row = light[j, cx-half:cx+half+1]
        background = np.median(np.r_[row[:half//3], row[-half//3:]])
        hit = np.flatnonzero(abs(row-background) > 52)
        if (.065*width <= len(hit) <= .17*width and np.ptp(hit) <= len(hit)
                and abs(hit.mean()-half) < .035*width):
            matches.append(j)
    if not matches or matches[-1]-matches[0] > .06*width:
        return
    depth = matches[-1] + max(2, round(.024*width)) - y
    # A contrast panel crossing the neckline can look like a label on
    # one row. Both flanks must continue as the same surrounding cloth.
    if y + depth >= cutout.height:
        return
    flanks = [cx-half, cx+half]
    if abs(light[y+1, cx] - np.mean(light[y+1, flanks])) > 45:
        return
    if np.max(abs(light[y+1, flanks] - light[y+depth, flanks])) > 48:
        return
    if y + depth + 1 >= cutout.height or np.any(abs(light[y+depth, cx-2:cx+3] -
                                                     np.median(light[y+depth, cx-half:cx+half])) > 45):
        return
    mask = np.zeros_like(alpha)
    smooth = np.convolve(np.pad(rim.astype(float), 2, mode="edge"), [1, 2, 3, 2, 1], mode="valid") / 9
    for offset, top in enumerate(smooth):
        x = cx-radius+offset
        edge = top + depth * max(0, 1-((x-cx)/radius)**2)
        mask[:int(edge), x] = alpha[:int(edge), x]
        mask[int(edge), x] = round(alpha[int(edge), x] * (edge % 1))
    return Image.fromarray(mask)


def _straps(cutout, landmarks):
    """Trace each narrow run until it joins the bodice. Keep the inner strand
    only when two ridges repeatedly enclose a pale, partly transparent valley."""
    pixels = np.array(cutout)
    alpha = pixels[:, :, 3]
    light = np.asarray(cutout.convert("L"), dtype=float)
    rear = np.zeros_like(alpha)
    shoulders = landmarks["shoulder"]
    span = np.ptp(shoulders[:, 0])
    mid = round(shoulders[:, 0].mean())
    for side, (sx, sy) in enumerate(shoulders):
        cols = np.arange(mid) if side == 0 else np.arange(cutout.width-1, mid-1, -1)
        runs, splits = [], []
        for y in range(max(0, round(sy-.3*span)), int(landmarks["neckline"][side, 1])):
            xs = cols[alpha[y, cols] > 48]
            if not len(xs):
                continue
            if np.ptp(xs) > .17*span or abs(xs.mean()-sx) > .15*span:
                if y >= sy:
                    break
                continue
            runs.append((y, xs))
            if len(xs) >= 5:
                values = light[y, xs]
                k = 2 + int(np.argmax(values[2:-2]))
                if (values[k] - max(values[:k].min(), values[k+1:].min()) > 48 and
                        alpha[y, xs[k]] < 236 and abs(k/(len(xs)-1)-.5) < .23):
                    splits.append((y, k/(len(xs)-1)))
        separate = len(splits) >= max(4, len(runs)*.24)
        if separate:
            # Fit a subpixel boundary through the observed valley. Following
            # the rounded width on every row would introduce a staircase.
            centers = [(y, np.mean(xs[[0, -1]])) for y, xs in runs if len(xs) >= 4]
            slope, origin = np.polyfit(*np.transpose(centers), 1)
        for y, xs in runs:
            if separate:
                keep = np.clip((cols - (origin + slope*y)) * (1 if side == 0 else -1) + .32, 0, 1)
                rear[y, cols] = np.rint(alpha[y, cols] * (1-keep)).astype(np.uint8)
                alpha[y, cols] -= rear[y, cols]
                xs = xs[alpha[y, xs] > 0]
            # Replace matte spill only at translucent boundaries with a
            # nearby opaque sample from this strap, keeping alpha intact.
            core = xs[alpha[y, xs] >= 245]
            if len(core):
                for x in xs[alpha[y, xs] < 240]:
                    nearest = core[np.argmin(abs(core-x))]
                    if light[y, x] - light[y, nearest] > 32:
                        pixels[y, x, :3] = pixels[y, nearest, :3]
    return Image.fromarray(pixels), Image.fromarray(rear)


def front_surface(cutout, family, landmarks):
    if family == "camisole":
        return _straps(cutout, landmarks)
    rear = rear_binding_mask(cutout, family, landmarks)
    if family == "tee" and not rear.getbbox() and "shoulder" in landmarks:
        label = _tagged_collar(cutout, landmarks["shoulder"])
        if label is not None:
            rear = label
            rear.info["method"] = "scoop-label"
    if rear.getbbox() is None:
        return cutout, rear
    front = cutout.copy()
    front.putalpha(Image.fromarray(np.asarray(cutout.getchannel("A")) - np.asarray(rear)))
    return front, rear
