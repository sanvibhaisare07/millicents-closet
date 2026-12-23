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


def front_surface(cutout, family, landmarks):
    rear = rear_binding_mask(cutout, family, landmarks)
    if rear.getbbox() is None:
        return cutout, rear
    front = cutout.copy()
    front.putalpha(Image.fromarray(np.asarray(cutout.getchannel("A")) - np.asarray(rear)))
    return front, rear
