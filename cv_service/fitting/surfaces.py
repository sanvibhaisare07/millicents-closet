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


def _v_seam(cutout, shoulders):
    """A shallow back rim with a compact tag above two matching diagonal seams."""
    span = np.ptp(shoulders[:, 0])
    cx = round(shoulders[:, 0].mean())
    radius = round(.38*span)
    if span < 60 or cx-radius < 0 or cx+radius >= cutout.width:
        return
    alpha = np.asarray(cutout.getchannel("A"))
    cols = alpha[:, cx-radius:cx+radius+1] >= 128
    if not cols.any(axis=0).all():
        return
    rim = cols.argmax(axis=0)
    y = int(np.median(rim[radius-2:radius+3]))
    if y+.5*span >= cutout.height or not .04*span < y-rim.min() < .15*span:
        return
    luma = np.asarray(cutout.convert("L"), float)
    band = luma[y+2:y+round(.085*span), cx-radius//2:cx+radius//2+1]
    hits = abs(band-np.median(band, axis=1, keepdims=True)) > 36
    # At thumbnail scale the tag may only have two opaque core pixels.
    tag_min = 2 if span < 84 else .055*span
    if sum(tag_min <= len(xs) <= .16*span and np.ptp(xs) <= 1.45*len(xs)
           and abs(xs.mean()-radius//2) < .04*span for xs in map(np.flatnonzero, hits)) < 2:
        return
    # Test symmetric slopes. Require consistent evidence well away from
    # both the apex and the outer edge, on both sides independently.
    dx = np.arange(round(.035*span), round(.215*span))
    step = max(1, round(.017*span))
    best = .58
    edge = None
    for slope in np.linspace(.68, 1.34, 15):
        for apex in range(y+round(.24*span), y+round(.43*span), step):
            yy = np.rint(apex-slope*dx).astype(int)
            if yy.min() < y+step:
                continue
            xx = cx + np.array([[-1], [1]])*dx
            contrast = luma[yy+step, xx]-luma[yy-step, xx]
            support = np.min(((contrast > 7) & (contrast < 55)).mean(axis=1))
            if support > best:
                best = support
                edge = apex-slope*np.abs(np.arange(-radius, radius+1))
    if edge is None:
        return
    # Join the observed shoulder peaks rather than extending the V
    # into the straps. Taper the outer slopes to meet the back edge.
    for direction in (-1, 1):
        indices = radius + direction*np.arange(radius+1)
        peak = np.argmin(rim[indices])
        if peak < .20*span:
            return
        side = indices[peak//2:]
        join = np.clip((np.arange(len(side)) / (peak-peak//2)), 0, 1)
        edge[side] -= join**2 * (edge[indices[peak]]-rim[indices[peak]])
        edge[indices[peak:]] = rim[indices[peak:]]
    mask = np.zeros_like(alpha)
    for x, start, stop in zip(range(cx-radius, cx+radius+1), rim, edge):
        if stop > start:
            mask[:int(stop), x] = alpha[:int(stop), x]
            mask[int(stop), x] = round(alpha[int(stop), x]*(stop % 1))
    return Image.fromarray(mask)


def _crew_seam(cutout, shoulders):
    """Locate a second, converging seam inside a shallow round back rim."""
    width = np.ptp(shoulders[:, 0])
    cx = round(shoulders[:, 0].mean())
    radius = round(.22*width)
    if radius < 14 or cx-radius < 0 or cx+radius >= cutout.width:
        return
    x = np.arange(cx-radius, cx+radius+1)
    alpha = np.asarray(cutout.getchannel("A"))
    solid = alpha[:, x] >= 128
    if not solid.any(axis=0).all():
        return
    rim = solid.argmax(axis=0)
    u = (x-cx)/radius
    middle = abs(u) < .25
    rise = np.median(rim[middle])-np.array([rim[:radius//4].min(), rim[-radius//4:].min()])
    if min(rise) < .014*width or max(rise) > .068*width or np.ptp(rise) > .029*width:
        return
    light = np.asarray(cutout.convert("L"), float)
    gap = max(2, round(.022*width))
    if rim.max()+.12*width+gap >= cutout.height:
        return
    # Look for a seam valley narrower than the binding, curving up
    # independently of any horizontal stripes. Reject strong panel changes.
    candidates = []
    edge = np.convolve(np.pad(rim, 2, mode="edge"), np.ones(5)/5, mode="valid")
    for depth in range(max(3, round(.035*width)), round(.10*width)+1):
        curve = edge + depth*(1-u*u)
        y = np.rint(curve).astype(int)
        back, seam, face = (light[y+d, x] for d in (-gap, 0, gap))
        valid = (y-gap >= rim) & (abs(face-back) < 42) & (alpha[y, x] > 210)
        evidence = valid & (face-seam >= 7) & (back-seam >= 3)
        supports = [evidence[zone].mean() for zone in
                    (middle, (u < -.25) & (u > -.82), (u > .25) & (u < .82))]
        if min(supports) >= .28 and evidence.mean() >= .39:
            candidates.append((evidence.sum(), curve))
        elif gap == 2 and depth >= 5:
            # In a thumbnail a binding can occupy just one sample. Allow
            # one pixel of uncertainty, with a stronger two-sided contrast
            # requirement across the centre and both flanks.
            valley = np.minimum(seam, light[y+1, x])
            present = valid & (face-valley > 14) & (back-valley > 4)
            zones = (middle, (u < -.25) & (u > -.76), (u > .25) & (u < .76))
            if present[middle].mean() >= .8 and min(present[zone].mean() for zone in zones) >= .25:
                candidates.append((present.sum(), curve))
    if not candidates:
        return
    curve = max(candidates, key=lambda c: c[0])[1]
    out = np.zeros_like(alpha)
    for col, start, end in zip(x, rim, curve):
        stop = max(start, end - .5)
        out[:int(stop), col] = alpha[:int(stop), col]
        out[int(stop), col] = round(alpha[int(stop), col]*(stop % 1))
    return Image.fromarray(out)


def _inner_label(cutout, shoulders):
    """Locate a compact high-contrast tag between two darker neckline flanks."""
    alpha = np.asarray(cutout.getchannel("A"))
    light = np.asarray(cutout.convert("L"), dtype=float)
    width = np.ptp(shoulders[:, 0])
    mid = round(shoulders[:, 0].mean())
    radius = round(.22*width)
    if radius < 32 or mid-radius < 0 or mid+radius >= cutout.width:
        return
    x = np.arange(mid-radius, mid+radius+1)
    rim = (alpha[:, x] >= 128).argmax(axis=0)
    y = int(np.median(rim[radius-3:radius+4]))
    rises = y-np.array([rim[:radius//3].min(), rim[-radius//3:].min()])
    if rises.min() < round(.012*width) or rises.max() > .115*width:
        return
    patch = light[y+2:y+round(.20*width), x]
    if len(patch) < 8:
        return
    flank = np.median(np.column_stack((patch[:, :radius//3], patch[:, -radius//3:])), axis=1)
    bright = patch > flank[:, None]+63
    run = np.flatnonzero((bright[:, radius//2:3*radius//2].mean(axis=1) > .075)
                         & (bright[:, :radius//2].mean(axis=1) < .05)
                         & (bright[:, 3*radius//2:].mean(axis=1) < .05))
    if len(run) < 3 or run[0] < 2 or run[-1] >= len(patch)-3 or np.max(np.diff(run)) > .02*width:
        return
    hits = np.flatnonzero(bright[run].mean(axis=0) > .30)
    if not len(hits) or abs(hits.mean()-radius) > .055*width or np.ptp(hits) > .20*width:
        return
    depth = run[-1]+round(.023*width)+2
    u = (x-mid)/radius
    edge = rim + depth*np.maximum(0, 1-u*u)**.65
    if edge.max() >= cutout.height or np.any(edge[hits] < y+run[-1]):
        return
    rear = np.zeros_like(alpha)
    fade = np.clip(edge-np.arange(cutout.height)[:, None], 0, 1)
    rear[:, x] = np.rint(alpha[:, x]*fade).astype('uint8')
    return Image.fromarray(rear)


def front_surface(cutout, family, landmarks):
    if family in {"outer", "coat", "cropped-outer"}:
        from .lapels import lapel_interior
        lining = lapel_interior(cutout, jacket=family == "outer")
        if lining is not None:
            front = cutout.copy()
            front.putalpha(Image.fromarray(np.asarray(cutout.getchannel("A")) - np.asarray(lining)))
            lining.info["method"] = "paired-lapels"
            return front, lining
    if family == "camisole":
        return _straps(cutout, landmarks)
    if family in {"dress", "mini-dress", "midi-dress", "maxi-dress"}:
        box = cutout.getchannel("A").point(lambda a: 255 if a >= 128 else 0).getbbox()
        if box:
            left, top, right, _ = box
            seats = np.array([[x, top] for x in np.linspace(left, right, 5)[1::2]])
            label = _inner_label(cutout, seats)
            if label is not None:
                front = cutout.copy()
                front.putalpha(Image.fromarray(np.asarray(cutout.getchannel("A")) - np.asarray(label)))
                label.info["method"] = "scoop-label"
                return front, label
    rear = rear_binding_mask(cutout, family, landmarks)
    if family == "tee" and not rear.getbbox() and "shoulder" in landmarks:
        vee = _v_seam(cutout, landmarks["shoulder"])
        label = _tagged_collar(cutout, landmarks["shoulder"])
        # A flat lay can expose its inner tag with either spread or
        # hanging sleeves. Require the same bilateral scoop evidence.
        if label is None:
            label = _inner_label(cutout, landmarks["shoulder"])
        if vee is not None:
            rear = vee
            rear.info["method"] = "converging-v-seam"
        elif label is not None:
            rear = label
            rear.info["method"] = "scoop-label"
        else:
            seam = _crew_seam(cutout, landmarks["shoulder"])
            if seam is not None:
                rear = seam
                rear.info["method"] = "converging-crew-seam"
    if rear.getbbox() is None:
        return cutout, rear
    front = cutout.copy()
    front.putalpha(Image.fromarray(np.asarray(cutout.getchannel("A")) - np.asarray(rear)))
    return front, rear
