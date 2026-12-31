"""Detect back lining bounded by two photographed converging lapels."""
import numpy as np
from PIL import Image


def lapel_interior(image, *, jacket=False):
    alpha = np.asarray(image.getchannel("A"))
    ys, xs = np.nonzero(alpha >= 160)
    if not len(xs):
        return
    width = np.ptp(xs)
    # A small, tall jacket may still have two well resolved lapel edges.
    # Demand stronger contrast at this resolution to avoid cutting a zipper.
    compact = jacket and 80 <= width < 140 and np.ptp(ys) >= 1.3*width
    if (width < 140 and not compact) or np.ptp(ys) < .58*width:
        return
    mid = round(float(xs.min()+xs.max())/2)
    top = int(ys.min())
    step = max(2, round(.009*width))
    light = np.asarray(image.convert("L"), dtype=float)
    # Use a paired gradient, independent of the dye and of which
    # panel is lighter. Exclude open fronts and horizontal collar bands.
    contrast = abs(np.roll(light, step, 1)-np.roll(light, -step, 1))
    contrast = np.minimum(contrast, 32)
    best, surface = 0, None
    depths = np.linspace(.205, .52, 32)
    radii = np.linspace(.062, .118, 18)
    depths, radii, bends = (a.reshape(-1, 1) for a in np.meshgrid(depths, radii, [.10, .20, .30, .40]))
    levels = np.linspace(.06, .93, 44)
    y = top + np.rint(depths*levels*width).astype(int)
    if (alpha[top:top+round(.16*width), mid] > 210).mean() < .82:
        return
    distance = np.rint(width*radii*np.minimum(1, (1-levels)/(1-bends))).astype(int)
    for offset in (-step, 0, step):
        centre = mid+offset
        left, right = centre-distance, centre+distance
        responses = np.minimum(contrast[y, left], contrast[y, right])
        valid = (alpha[y, left] > 210) & (alpha[y, right] > 210)
        responses *= valid
        # Require support from both upper and lower edges, including
        # the converging tips. A central zipper alone fails this test.
        strength = np.min(np.stack([part.mean(axis=1) for part in np.array_split(responses, 3, axis=1)]), axis=0)
        scores = strength + .4*responses.mean(axis=1)
        choice = int(np.argmax(scores))
        if scores[choice] > best and strength[choice] >= 5 and (responses[choice] >= 5).mean() >= .62:
            best = scores[choice]
            surface = centre, depths[choice, 0], radii[choice, 0], bends[choice, 0]
    if surface is None or (compact and best < 18):
        return
    centre, depth, radius, bend = surface
    if depth <= .215:
        # A short V can be the top of a zipped standing collar.
        return
    y = np.arange(top, top+round(width*depth))
    x = np.arange(centre-round(.13*width), centre+round(.13*width))
    reach = radius*width*np.minimum(1, (1-(y-top)/(width*depth))/(1-bend))
    portion = np.clip(reach[:, None]-abs(x-centre), 0, 1)
    rear = np.zeros_like(alpha)
    rear[np.ix_(y, x)] = np.rint(alpha[np.ix_(y, x)]*portion).astype("uint8")
    return Image.fromarray(rear)
