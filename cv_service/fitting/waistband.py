"""Look for a front lip below a second curved edge. Never cut on colour alone."""
import numpy as np
from PIL import Image, ImageChops

from .landmarks import Silhouette


def band_surface(image):
    shape = Silhouette(image.getchannel("A"))
    left, right = shape.span(shape.row(.05))[:, 0]
    width = right-left
    unknown = (image, Image.new("L", image.size))
    if width < 95 or width*.16 > shape.height:
        return unknown
    x = np.arange(round(left+.10*width), round(right-.10*width))
    t = 2*(x-left)/width-1
    top = shape.solid[:, x].argmax(axis=0)
    # Two side seats and a shallow continuous back edge are required.
    if (np.ptp(top) > .065*width or np.median(top)-shape.y0 < .012*width
            or np.any(top > shape.y0+.07*width)):
        return unknown
    light = np.asarray(image.convert("L"), float)
    best, lip = 0, None
    for drop in range(round(.043*width), round(.098*width)):
        arc = shape.y0+np.rint(drop*(1-t*t)).astype(int)
        contrast = light[arc, x]-light[arc-2, x]
        hits = (contrast > 23) & (arc-top >= max(3, .018*width))
        support = min(np.mean(hits[t < -.15]), np.mean(hits[t > .15]))
        if support > best:
            best, lip = support, drop
    if best < .38:
        return unknown
    # Taper to zero at side seams. Preserve the lip itself and antialias
    # the new subpixel edge without increasing source alpha anywhere.
    u = 2*(np.arange(image.width)-left)/width-1
    edge = shape.y0+lip*np.maximum(0, 1-u*u)-1
    keep = np.clip(np.arange(image.height)[:, None]+1-edge, 0, 1)
    result = image.copy()
    result.putalpha(Image.fromarray(np.rint(np.asarray(image.getchannel("A"))*keep).astype("uint8")))
    rear = ImageChops.subtract(image.getchannel("A"), result.getchannel("A"))
    rear.info["method"] = "paired-waistband"
    return result, rear

def front_rails(shape, waist_y, hip_row, scale, pad, seam):
    """Measure the upper arc and map it and its binding with nearly uniform depth."""
    from .calibration import torso_extent
    from .panels import padded, rail

    # At the lip a curved band may contain just two disconnected corners.
    # Find the first continuous row before measuring the side seams.
    depth = hip_row-shape.y0
    sample = shape.y0+round(.22*depth)
    outer = shape.span(sample)[:, 0]
    x = np.arange(int(outer[0])+1, int(outer[1]))
    top = shape.solid[:, x].argmax(axis=0)
    valid = (top >= shape.y0) & (top < sample)
    start = min(sample, max(shape.y0+3, int(np.percentile(top[valid], 90))+1)) if valid.any() else sample
    sides = shape.span(start)[:, 0]
    width = np.ptp(sides)
    offsets = np.linspace(-1, 1, 5)
    edge = np.array([np.median(top[near]) if near.any() else shape.y0 for t in offsets
                     for near in [valid & (abs(2*(x-sides.mean())/width-t) < .13)]])
    edge = np.minimum(edge, start-1)
    # Preserve the front seam and grade out lateral slope across the center.
    arc = np.clip(edge-edge.min(), 0, .10*width)
    body = torso_extent(waist_y+4)
    fit_width = np.ptp(body)+6
    unit = fit_width/width
    bow = np.clip(.42*np.ptp(arc)*unit, 3, 8)
    rise = bow*(1-offsets**2)
    depth_px = np.clip(seam or width*.135, .085*width, min(.20*width, .46*depth))
    target_depth = np.clip(depth_px*unit, 14, 37)
    rows = []
    for delta, dy in ((-4, -4*unit), (depth_px, target_depth)):
        source = rail(padded(np.linspace(*sides, 5), pad), shape.y0+delta)
        source[:, 1] += np.pad(arc, 1, mode="edge")
        level = waist_y+dy
        bounds = torso_extent(max(waist_y, level))
        span = max(fit_width, np.ptp(bounds)+7)
        target = rail(padded(bounds.mean()+offsets*span/2, pad*scale), level)
        target[:, 1] += np.pad(rise, 1, mode="edge")
        rows.append((source, target))
    return rows, sides, start
