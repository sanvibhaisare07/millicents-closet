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
