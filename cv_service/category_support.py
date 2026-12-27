"""Structural corroboration for close broad decisions on isolated cutouts."""
import numpy as np

from .segmentation import has_short_legs, isolated_trousers


def support(mask, category, candidate):
    solid = np.asarray(mask) >= 128
    y, x = np.nonzero(solid)
    if not len(x):
        return False
    a = solid[y.min():y.max()+1, x.min():x.max()+1]
    h,w = a.shape
    if min(h,w) < 36:
        return False
    centre = a[:, round(.4*w):round(.6*w)]
    def band(lo, hi):
        return a[round(h*lo):round(h*hi)]
    if category == "Bottoms":
        if candidate in {"Trousers", "Jeans", "Leggings"}:
            return isolated_trousers(mask)
        if candidate == "Shorts":
            return has_short_legs(mask)
        if candidate == "Skirt":
            # A short, level band, continuous middle and fabric widening
            # to the lower section. Open necks and separated legs fail.
            top = a.argmax(axis=0)[round(.32*w):round(.68*w)]
            band_width = band(.04,.12).mean()
            hem = band(.68,.85).mean()
            return (np.ptp(top) < .045*h and .36 < band_width < .90 and hem > 1.08*band_width
                    and centre[round(.05*h):round(.88*h)].mean() > .97)
    if category == "Dresses" and candidate.endswith("Dress"):
        # Look for a neckline, intact upper chest and continuous lower
        # panels flaring below a measured waist. Straps alone are insufficient.
        cap = band(.035,.075)
        paired = (cap[:, :w//2].any(axis=1) & cap[:, w//2:].any(axis=1)).mean()
        neck = float(np.median(centre.argmax(axis=0)))/h
        widths = a.mean(axis=1)
        waist = np.quantile(widths[round(.31*h):round(.51*h)], .2)
        return (paired > .75 and .06 < neck < .28 and h > 1.6*w and
                centre[round(.3*h):round(.84*h)].mean() > .97 and
                .34 < waist < .90 and band(.65,.84).mean() > 1.12*waist)
    return False
