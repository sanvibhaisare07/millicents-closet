"""Validate visible cloth in avatar pixels. Empty skin below a crop is intentional."""
from itertools import product

import numpy as np

from .calibration import body_landmarks, length_anchors
from .profiles import FitError
from .proportions import torso_extent


def topology(mask):
    # Keep thin straps. Measure disconnected cloth and enclosed voids on
    # a small grid, ignoring sampling pinholes and isolated specks.
    y, x = np.nonzero(mask)
    if not len(y):
        return 0, 0
    block = max(1, round(max(np.ptp(x), np.ptp(y)) / 150))
    grid = np.zeros(((y.max()-y.min())//block+3, (x.max()-x.min())//block+3), bool)
    grid[1+(y-y.min())//block, 1+(x-x.min())//block] = True
    seen = np.zeros_like(grid)
    h, w = grid.shape
    counts = [0, 0]
    for i, j in product(range(h), range(w)):
        if seen[i, j]:
            continue
        cloth = grid[i, j]
        todo = [(int(i), int(j))]
        seen[i, j] = True
        size = 0
        while todo:
            a, b = todo.pop()
            size += 1
            for u, v in ((a-1, b), (a+1, b), (a, b-1), (a, b+1)):
                if 0 <= u < h and 0 <= v < w and not seen[u, v] and grid[u, v] == cloth:
                    seen[u, v] = True
                    todo.append((u, v))
        if (i or j) and size >= max(5, grid.size * .0015):
            counts[int(cloth)] += 1
    return tuple(counts)


def inspect_coverage(source, fitted, mesh):
    plan = mesh.proportions
    rows = mesh.target_landmarks
    alpha = np.asarray(fitted.getchannel("A")) >= 128
    anchors = length_anchors()
    body = body_landmarks()
    cx = round(body["waistCenter"][0])
    family = plan.structure["family"]
    straps = family in ("tank", "camisole")
    warnings = []
    bands = {}
    for name in ("bust", "underbust", "upper abdomen", "waist", "navel", "upper hip", "hip", "full hip"):
        y = round(anchors[name])
        left, right = np.rint(torso_extent(y)).astype(int)
        inset = round(.08 * (right-left))
        portion = alpha[y-3:y+4, left+inset:right-inset].mean()
        expected = y < plan.target - 14 and plan.structure["hemShape"] != "asymmetric"
        bands[name] = {"expected": bool(expected), "fraction": round(float(portion), 3)}
        if name == "bust" and portion < .55:
            raise FitError("Too little cloth reaches the bust. Check the mask and neckline.")
        if expected and portion < (.80 if straps else .88):
            warnings.append(name + " gap")

    def contacts(key, radius):
        return [bool(alpha[max(0, y-radius):y+radius+1, max(0, x-radius):x+radius+1].any())
                for x, y in np.rint(rows[key]).astype(int)]

    shoulder = contacts("shoulder", 13 if straps else 23) if family not in ("strapless", "off-shoulder") else None
    arms = contacts("sleeve", 20) if "sleeve" in rows else None
    if shoulder and not all(shoulder):
        warnings.append("shoulder contact")
    if family == "tee":
        for side, inward in (("Left", 1), ("Right", -1)):
            x, y = map(round, body["shoulderEdge" + side])
            x += inward * 14
            if not alpha[y-5:y+6, x-5:x+6].any():
                warnings.append(side.lower() + " shoulder edge")
    if arms and not all(arms):
        warnings.append("cuff contact")
    # Sample a narrow central band, away from sleeves, ties and angled side seams.
    band = alpha[:, cx-24:cx+25]
    if not band.any():
        raise FitError("The garment has no connected central torso.")
    columns = band[:, band.any(axis=0)]
    neck = float(np.median(np.argmax(columns, axis=0)))
    edge = float(np.median(len(band)-1-np.argmax(columns[::-1], axis=0)))
    delta = edge - plan.target
    # Compare curvature over the same fraction of the hem as in the source.
    hem = rows["hem"]
    offsets = np.linspace(-.38, .38, 41) * np.ptp(hem[:, 0])
    samples = np.rint(hem[:, 0].mean() + np.r_[offsets[:8], offsets[-8:]]).astype(int)
    sides = alpha[:, np.clip(samples, 0, alpha.shape[1]-1)]
    sides = sides[:, sides.any(axis=0)]
    curve = float(edge - np.median(len(band)-1-np.argmax(sides[::-1], axis=0))) if sides.size else None
    if curve is not None and abs(curve - mesh.scale * plan.measurements["hemCurve"]) > 35:
        warnings.append("hem curvature")
    if abs(delta) > 18:
        warnings.append("hem displacement")
    if abs(delta) > 48 and plan.structure["hemShape"] != "asymmetric":
        raise FitError("The visible hem missed its anatomical range. Review the hem landmarks.")
    if neck < anchors["neck"] - 15 or neck > anchors["bust"]:
        warnings.append("neck exposure")
    holes, parts = topology(np.asarray(source.getchannel("A")) >= 128)
    after_holes, after_parts = topology(alpha)
    if after_parts > max(1, parts):
        warnings.append("new disconnected cloth")
    if after_holes > holes:
        warnings.append("new opening")
    return {"bands": bands, "shoulderContact": shoulder, "armContact": arms,
            "centerNeckY": neck, "centerHemY": edge, "hemError": round(delta, 2), "hemCurve": curve,
            "openings": [holes, after_holes], "components": [parts, after_parts], "review": warnings}
