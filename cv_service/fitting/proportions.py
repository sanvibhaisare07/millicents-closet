"""Measure a frontal top in source pixels and choose a continuous anatomical hem."""
from dataclasses import dataclass

import numpy as np

from .calibration import length_anchors, torso_extent
from .profiles import FitError


@dataclass(frozen=True)
class Proportions:
    edge: float
    target: float
    dropped: float
    measurements: dict
    structure: dict


def length_ranges():
    a = length_anchors()
    waist, navel = a["waist"], a["navel"]
    return {
        "micro-cropped": (a["underbust"] + 6, a["upper abdomen"]),
        "cropped": (a["upper abdomen"], waist - 12),
        "waist-length": (waist - 12, (waist + navel) / 2),
        "regular": ((waist + navel) / 2, a["hip"]),
        "hip-length": (a["hip"], a["full hip"]),
        "longline": (a["full hip"], a["upper thigh"]),
    }


def length_name(value):
    label = " ".join(str(value or "").lower().replace("-", " ").split())
    return {"underbust crop": "micro-cropped", "short crop": "cropped", "regular crop": "cropped",
            "upper hip length": "regular", "thigh length": "longline", "micro cropped": "micro-cropped", "micro crop": "micro-cropped",
            "crop": "cropped", "cropped": "cropped", "waist length": "waist-length",
            "regular": "regular", "regular length": "regular", "hip length": "hip-length",
            "longline": "longline", "long line": "longline"}.get(label)


def fitting_hints(row):
    attributes = row.get("attributes") or {}
    # Evaluator snapshots store a full fit result under "fit".
    if isinstance(row.get("fit"), dict):
        row = {**row, "fit": row.get("wardrobeFit")}
    fields = ("garmentLength", "fit", "silhouette", "sleeveLength", "sleeveType", "neckline", "category", "subcategory",
              "strapType", "fabric", "pattern", "trim", "opening", "fastening", "waistRise")
    return {**{k: row.get(k) or (attributes.get(k) or {}).get("value") for k in fields},
            "manualLength": bool(row.get("garmentLength"))}


def measure(alpha, profile, rows, *, sleeves=(), hints=None):
    hints = hints or {}
    mask = np.asarray(alpha) >= 128
    ys, xs = np.nonzero(mask)
    top = int(ys.min())
    width = lambda name: float(np.ptp(rows[name][:, 0]))
    height = lambda name: float(rows[name][:, 1].mean())
    bust = width("bust")
    waist, hem = width("waist"), width("hem")
    mid = rows["bust"][:, 0].mean()
    # Use the middle of the cloth. Cuffs, side ties and loose trim can
    # extend below the hem, and the photographed canvas may have padding.
    sample_x = np.rint(mid + np.linspace(-.38, .38, 41) * max(hem, bust)).astype(int)
    band = mask[:, np.clip(sample_x, 0, mask.shape[1] - 1)]
    ends = np.where(band.any(axis=0), len(mask) - 1 - np.argmax(band[::-1], axis=0), np.nan)
    if np.isfinite(ends).sum() < 24:
        raise FitError("The central hem cannot be located. Show the whole garment.")
    edge = float(np.nanmedian(ends[12:29]))
    if edge <= height("bust") + 2:
        raise FitError("The garment ends before a reliable bust-to-hem span.")
    shoulder = width("shoulder") if "shoulder" in rows else None
    neckline = height("neckline") if "neckline" in rows else None
    pit = height("armpit") if "armpit" in rows else None
    torso = float(np.median([bust, waist, hem]))
    tilt = float(np.nanmedian(ends[-8:]) - np.nanmedian(ends[:8]))
    curve = float(edge - np.nanmedian(np.r_[ends[:8], ends[-8:]]))
    hem_shape = ("asymmetric" if abs(tilt) > .09 * bust else "curved" if abs(curve) > .04 * bust else "straight")
    # In a tank, the full strap length is a poor predictor of usable fabric.
    # In a shirt, the sleeve span is a poor proxy for the width of the torso.
    span = edge - top
    gathered = False
    dropped = 0.
    boxy = False
    straps = profile in ("tank", "camisole")
    if straps:
        front = (edge - neckline) / bust
        ratio = front + .39 + .18 * np.clip((neckline - top) / bust - .39, -.10, .10)
    elif not shoulder:
        ratio = .28 + span / (.8 * bust + .2 * torso)
    else:
        depth = (pit - top) / bust if pit else 0
        # On a deep scoop with gathered short sleeves, much of the
        # apparent armhole depth is the raised cap above the neckline.
        gathered = (neckline is not None and sleeves and all(s.short and s.length < .5*bust for s in sleeves)
                    and neckline-top > .24*bust and depth > .85)
        if gathered:
            depth = (pit-neckline)/bust
        dropped = float(np.interp(depth, [.72, .89], [0, 1]) * np.interp(waist / bust, [.95, 1], [0, 1]))
        ratio = span / (.68 * bust + .32 * shoulder)
        if gathered:
            ratio -= (neckline-top)/bust
        # A low armhole alone does not imply a cropped torso. A short
        # boxy shirt with a shallow hem below very wide sleeves is ambiguous.
        ratio += .16 * dropped * np.interp(ratio, [.98, 1.12], [0, 1])
        # With both very broad sleeves and a short side seam, an armhole
        # can extend almost to the hem. Avoid interpreting it as a long body.
        boxy = bool(pit and depth > 1 and (edge - pit) < .34 * bust and np.ptp(xs) > 1.74 * bust)
        if boxy:
            ratio = 1.02 + .13 * (edge - pit) / bust
        if ratio > 1.4:
            ratio = 1.4 + (ratio - 1.4) * .73
        if profile == "off-shoulder":
            ratio += .16
    # Keep size and length independent. A genuinely low armhole on a
    # straight cut needs extra ease and enough side seam below the join.
    fit = (hints.get("fit") or "").lower()
    subtype = (hints.get("subcategory") or "").lower()
    if sleeves and all(s.short for s in sleeves):
        if fit.startswith(("slim", "tight", "fitted")):
            dropped *= .25
        elif "oversized" in (fit or subtype):
            dropped = max(dropped, .65)
        if not boxy and pit and not length_name(hints.get("garmentLength")):
            ratio += .105*dropped*np.interp((edge-pit)/bust, [.10, .21], [0, 1])
    flare = hem / waist
    shaped = waist < .90 * bust
    silhouette = ("flared" if flare > 1.23 else "fitted" if shaped else
                  "boxy" if boxy or (waist > .97 * bust and span < 1.16 * bust) else "straight")
    style = ("relaxed" if dropped > .45 else "fitted" if shaped else "regular")
    ranges = length_ranges()
    stops = [r[0] for r in ranges.values()] + [ranges["longline"][1]]
    # These dimensionless breakpoints interpolate within anatomical
    # intervals. They describe appearance, never physical sizing.
    target = float(np.interp(ratio, [.52, .76, .99, 1.12, 1.51, 1.90, 2.32], stops))
    evidence = "outline"
    hint = length_name(hints.get("garmentLength"))
    if not hint and subtype.startswith(("longline ", "cropped ")):
        hint = length_name(subtype.split()[0])
        if hint and abs(target - np.mean(ranges[hint])) < 140:
            target = float(np.clip(target, ranges[hint][0]+5, ranges[hint][1]-5))
    if hint:
        lower, upper = ranges[hint]
        if hints.get("manualLength"):
            target = float(np.clip(target, lower + 5, upper - 5))
            evidence = "wardrobe"
        elif lower - 22 <= target <= upper + 22:
            target = float(np.clip(target, lower + 2, upper - 2))
            evidence = "outline and recognition"
    name = next(label for label, (_, end) in ranges.items() if target <= end)
    ambiguous = (boxy or abs(tilt) > .15 * bust or min(abs(target - y) for y in stops[1:-1]) < 6 or
                 (dropped > .7 and not shaped and span / bust < 1.09))
    sleeve_spans = ([float(np.linalg.norm(s.cuff.mean(axis=0) - s.sections[0][0])) for s in sleeves]
                    if sleeves else None)
    measured = {
        "visibleWidth": int(xs.max() - xs.min() + 1), "visibleHeight": int(ys.max() - top + 1),
        "torsoWidth": torso, "bustWidth": bust, "waistWidth": waist, "hemWidth": hem,
        "shoulderWidth": shoulder, "shoulderToHem": edge - height("shoulder") if shoulder else None,
        "necklineToHem": edge - neckline if neckline is not None else None,
        "armpitToHem": edge - pit if pit is not None else None,
        "strapLength": height("strapAttachment") - height("shoulder") if "strapAttachment" in rows else None,
        "sleeveLengths": sleeve_spans, "hemY": edge, "waistY": height("waist"),
        "hemTilt": tilt, "hemCurve": curve, "lengthRatio": round(float(ratio), 4),
    }
    structure = {
        "construction": ("structured" if subtype in ("bustier", "corset", "corset top", "structured crop top") else
                         "flared" if "peplum" in subtype or silhouette == "flared" else "standard"),
        "sleeveType": hints.get("sleeveType") or ("puff" if gathered or "puff" in subtype else "bell" if "bell" in subtype else None),
        "category": hints.get("category"), "subcategory": hints.get("subcategory"), "family": profile,
        "garmentLength": None if ambiguous and evidence == "outline" else name,
        "targetRange": name, "targetHemY": round(target, 2), "rangePixels": ranges[name],
        "lengthEvidence": evidence, "structuralConfidence": "low" if ambiguous else "moderate",
        "silhouette": hints.get("silhouette") or silhouette, "fit": hints.get("fit") or style,
        "strapType": hints.get("strapType") or (profile if straps else None),
        "waistShaping": round(waist/bust, 3), "asymmetricHem": hem_shape == "asymmetric",
        "pattern": hints.get("pattern"), "fabricAppearance": hints.get("fabric"),
        "decorativeElements": hints.get("trim"), "shoulderDrop": round(float(dropped), 3),
        "hemShape": hem_shape, "neckline": hints.get("neckline"),
        "sleeveLength": hints.get("sleeveLength") or (("short" if sleeves[0].short else "long") if sleeves else None),
        "gatheredCap": bool(gathered),
        "shoulderCoverage": "straps" if straps else "bare" if profile in ("strapless", "off-shoulder") else "sleeved",
    }
    return Proportions(edge, target, dropped, measured, structure)
