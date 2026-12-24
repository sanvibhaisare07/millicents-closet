"""Unmix source matte spill without changing the opacity of any garment pixel."""
import numpy as np
from PIL import Image, ImageFilter


def clean_edges(front, original):
    pixels = np.array(front)
    source = np.asarray(original)
    alpha = pixels[:, :, 3]
    # Work on the outer transition only. Never borrow across a cut seam,
    # transparent lace panel, or a newly removed rear surface.
    near = np.asarray(original.getchannel("A").filter(ImageFilter.MinFilter(5))) <= 12
    yy, xx = np.nonzero(near & (alpha > 0) & (alpha < 247) & (alpha == source[:, :, 3]))
    stats = {"boundarySamples": len(yy), "correctedPixels": 0}
    if not len(yy):
        return front, stats
    height, width = alpha.shape
    pending = np.ones(len(yy), bool)
    for dist in (1, 2, 3):
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)):
            ids = np.flatnonzero(pending)
            if not len(ids):
                break
            y, x = yy[ids], xx[ids]
            inside = (np.clip(y+dy*dist, 0, height-1), np.clip(x+dx*dist, 0, width-1))
            outside = (np.clip(y-2*dy, 0, height-1), np.clip(x-2*dx, 0, width-1))
            near_y, near_x = (y+inside[0])//2, (x+inside[1])//2
            match = ((alpha[inside] >= 248) & (source[outside][:, 3] <= 12)
                     & (alpha[near_y, near_x] >= alpha[y, x]))
            if not match.any():
                continue
            ids = ids[match]
            y, x = yy[ids], xx[ids]
            core = pixels[inside][match, :3].astype(float)
            matte = source[outside][match, :3].astype(float)
            # Require evidence that the pixel actually lies on the local
            # fabric-to-background colour line. Avoid neutralising trim.
            colour = pixels[y, x, :3].astype(float)
            axis = matte-core
            power = (axis*axis).sum(axis=1)
            spill = ((colour-core)*axis).sum(axis=1)/np.maximum(1, power)
            residual = np.max(abs(colour-core-spill[:, None]*axis), axis=1)
            opacity = alpha[y, x]/255
            keep = ((power > 3*22**2) & (spill > .07) & (spill <= 1.06)
                    & (abs(spill+opacity-1) < .20) & (residual < 18))
            # Taper uncertain corrections so neighbouring anti-aliased
            # pixels do not alternate between an outline and solid cloth.
            weight = np.clip((.20-abs(spill+opacity-1))/.11, 0, 1)
            cleaned = colour-axis*(weight*np.minimum(spill, 1.08-opacity))[:, None]
            pixels[y[keep], x[keep], :3] = np.clip(cleaned[keep].round(), 0, 255)
            pending[ids[keep]] = False
    stats["correctedPixels"] = int((~pending).sum())
    return Image.fromarray(pixels), stats
