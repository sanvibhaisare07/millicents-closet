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
    sample_width, sample_center = np.ptp(hem[:, 0]), hem[:, 0].mean()
    vertical = mesh.scale
    diagonal = family == "strapless" and plan.structure["hemShape"] == "asymmetric"
    if diagonal:
        # Match the same source columns used by measure(). The narrow
        # bottom tip alone has no counterpart on the opposite side.
        sample_center = rows["bust"][:, 0].mean()
        sample_width = mesh.scale * max(plan.measurements["hemWidth"], plan.measurements["bustWidth"])
        vertical = (plan.target-rows["bust"][0, 1]) / (plan.edge-mesh.source_landmarks["bust"][0, 1])
    offsets = np.linspace(-.38, .38, 41) * sample_width
    samples = np.rint(sample_center + np.r_[offsets[:8], offsets[-8:]]).astype(int)
    sides = alpha[:, np.clip(samples, 0, alpha.shape[1]-1)]
    sides = sides[:, sides.any(axis=0)]
    curve = float(edge - np.median(len(band)-1-np.argmax(sides[::-1], axis=0))) if sides.size else None
    if diagonal:
        if sides.shape[1] != len(samples):
            warnings.append("missing hem edge")
        else:
            ends = len(band)-1-np.argmax(sides[::-1], axis=0)
            tilt = np.median(ends[-8:])-np.median(ends[:8])
            if abs(tilt-vertical*plan.measurements["hemTilt"]) > 35:
                warnings.append("hem tilt")
    if curve is not None and abs(curve - vertical * plan.measurements["hemCurve"]) > 35:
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


def inspect_support(image, mesh, guides):
    """Compare rendered cloth with the proposed supports, not just the bounding box."""
    body = body_landmarks()
    alpha = np.asarray(image.getchannel("A")) >= 128
    marks = mesh.target_landmarks
    review, checks = [], {}
    if mesh.panel_kind:
        cx = round(body["waistCenter"][0])
        for key in ("bustCenter", "underbust", "waistCenter"):
            y = round(body[key][1])
            left, right = np.rint(torso_extent(y)).astype(int)
            portion = float(alpha[y-3:y+4, left+8:right-8].mean())
            checks[key] = round(portion, 3)
            if portion < .55:
                raise FitError("A bodice panel misses the calibrated torso.")
            if portion < .92:
                review.append(key+" gap")
        if "shoulder" in marks:
            contact = [bool(alpha[y-15:y+16, x-14:x+15].any()) for x,y in np.rint(marks["shoulder"]).astype(int)]
            checks["shoulderContact"] = contact
            if not any(contact):
                raise FitError("Neither shoulder support touches the cloth.")
            if not all(contact):
                review.append("shoulder contact")
        neck = int(np.median(alpha[:,cx-15:cx+16].argmax(axis=0)))
        checks["centerNeckY"] = neck
        if neck > body["armpitLeft"][1]:
            review.append("low centre neckline")
    if "waistEdge" in guides:
        top = np.array(guides["waistEdge"])*image.size
        nominal = mesh.lower["structure"]["targetWaistY"]
        middle = np.median(top[:, 1])
        checks["riseErrorPx"] = round(float(middle-nominal), 2)
        checks["sideSpikePx"] = round(float(max(0, middle-top[:, 1].min())), 2)
        if abs(middle-nominal) > 16 or checks["sideSpikePx"] > 13:
            review.append("waistband alignment")
        if abs(middle-nominal) > 26 or checks["sideSpikePx"] > 24:
            raise FitError("The visible waistband misses its support or has a raised side.")
        end = mesh.lower["structure"]["targetHemY"]
        checks["hemErrorPx"] = int(np.where(alpha)[0].max()+1-end)
        if abs(checks["hemErrorPx"]) > 27:
            review.append("lower hem displacement")
        for name in ("upperHip", "hip"):
            if name not in marks:
                continue
            y = round(marks[name][:, 1].mean())
            left, right = np.rint(torso_extent(y)).astype(int)
            coverage = float(alpha[y-2:y+3, left+4:right-4].mean())
            checks[name+"Coverage"] = round(coverage, 3)
            if coverage < .84:
                review.append(name+" coverage")
    if "crotch" in marks:
        y = round(marks["crotch"][:, 1].mean())
        checks["crotchDropPx"] = round(y-body["crotch"][1])
        if not -3 <= checks["crotchDropPx"] <= 42:
            raise FitError("Crotch is outside the calibrated pelvis.")
        for name in ("openings", "knee"):
            if name not in marks:
                continue
            level = round(marks[name][:, 1].mean())
            x = round(body["crotch"][0])
            # Angled cuffs can finish above their innermost corner.
            band = alpha[max(y-8, level-44):level+5]
            spans = [int(part.any(axis=0).sum()) for part in (band[:, :x], band[:, x:])]
            checks[name+"SpansPx"] = spans
            if min(spans) < 12:
                review.append(name+" contact")
    if mesh.coverage == "full":
        y = round(marks["waist"][0, 1])
        checks["waistSpanPx"] = int(alpha[y].sum())
        if checks["waistSpanPx"] < 45:
            review.append("waist continuity")
    return {"support": checks, "review": review}
