"""Conservative recovery for a tank merged into a uniform photo backdrop."""
import numpy as np
from PIL import Image, ImageFilter

from .landmarks import extract
from .profiles import FitError


def recover_tank(cutout):
    alpha = np.array(cutout.getchannel("A"))
    h, w = alpha.shape
    if min(w, h) < 120 or max((alpha[:, j] >= 128).mean() for j in (0, -1)) < .25:
        return
    pixels = np.asarray(cutout)[:, :, :3].astype(np.float32)
    border = pixels[:, [0, -1]].reshape(-1, 3)
    ground = np.median(border, axis=0)
    if np.mean(np.max(np.abs(border-ground), axis=1) < 6) < .90:
        return
    core = pixels[h//2:2*h//3, 2*w//5:3*w//5]
    direction = np.median(core, axis=(0, 1))-ground
    direction -= direction.mean()
    strength = np.linalg.norm(direction)
    if strength < 4 or strength > 32:
        return
    # Project out brightness so the cast shadow cannot extend the cloth.
    contrast = (pixels-ground) @ direction / (strength*strength)
    solid = (alpha >= 128) & (contrast > .40)
    support = Image.fromarray(solid.astype('uint8')*255).filter(ImageFilter.MedianFilter(5))
    candidate = np.array(support) > 0
    y, x = np.nonzero(candidate)
    if not len(x) or len(x) < .45*np.count_nonzero(alpha >= 128):
        return
    width = int(np.ptp(x))
    if width < .40*w or x.min() < 4 or x.max() >= w-4:
        return
    # Keep all trim and interior markings between the two observed edges.
    # At the neck the left and right bands are traced independently.
    cx = round((int(x.min())+int(x.max()))/2)
    top = int(y.min())
    band = candidate[top:top+round(.38*width), cx-4:cx+5]
    closed = np.flatnonzero(band.mean(axis=1) > .75)
    if not len(closed) or not .08*width < closed[0] < .32*width:
        return
    rim = top+closed[0]
    light = pixels.mean(axis=2)
    # Find a sustained step from the shadowed back panel to the front.
    gap = max(2, round(.012*width))
    ys = np.arange(rim+round(.19*width), min(h-gap, rim+round(.55*width)))
    if not len(ys):
        return
    strip = light[:, cx-round(.10*width):cx+round(.1*width)]
    steps = strip[ys+gap]-strip[ys-gap]
    score = np.median(steps, axis=1) * ((steps > 3).mean(axis=1) >= .6)
    center = ys[np.argmax(score)]
    if max(score) < 5:
        return
    # Require a complete pair of straps above an inset front opening.
    horizontal = candidate[top+round(.08*width):rim].mean(axis=0) > .65
    a, b = np.flatnonzero(horizontal[:cx]), np.flatnonzero(horizontal[cx:])
    if not len(a) or not len(b):
        return
    binding = np.clip(.60*min(np.ptp(a), np.ptp(b)), .095*width, .14*width)
    radius = min(cx-a[0], b[-1]) - binding
    if not .19*width < radius < .36*width:
        return
    keep = np.zeros_like(alpha)
    for row in range(top, int(y.max())+1):
        cols = np.flatnonzero(candidate[row])
        if len(cols) > .025*width:
            keep[row, cols[0]:cols[-1]+1] = 255
    keep = np.array(Image.fromarray(keep).filter(ImageFilter.MedianFilter(5)))
    cleaned = np.minimum(alpha, keep)
    xs = np.arange(w)
    arc = np.sqrt(np.clip(1-((xs-cx)/radius)**2, 0, 1))
    edge = top+(center-top)*arc
    front = np.minimum(cleaned, (255*np.clip(np.arange(h)[:, None]-edge+1, 0, 1)).astype('uint8'))
    image = cutout.copy()
    image.putalpha(Image.fromarray(front))
    try:
        extract(image.getchannel("A"), "tank")
    except FitError:
        return
    return image, Image.fromarray(cleaned-front)
