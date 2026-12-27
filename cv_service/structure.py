"""Independent construction cues. No access to catalogue labels, paths or garment IDs."""
import numpy as np

FIELDS = ("neckline", "shoulder", "sleeve", "torso", "hem", "garmentLength", "waistRise",
          "bust", "fabric", "volume", "symmetry", "opening", "fastening", "interior", "trim",
          "pattern", "colour", "secondaryColours")


def describe_mask(mask, hints=None):
    hints = hints or {}
    evidence = {k: {"value": hints.get(k), "confidence": "provided" if hints.get(k) else "unknown"}
                for k in FIELDS}
    def record(**values):
        for k, v in values.items():
            if not hints.get(k):
                evidence[k] = {"value": v, "confidence": "inferred", "source": "silhouette"}
    a = np.asarray(mask) >= 128
    ys, xs = np.flatnonzero(a.any(axis=1)), np.flatnonzero(a.any(axis=0))
    if not len(xs):
        return evidence
    a = a[ys[0]:ys[-1]+1, xs[0]:xs[-1]+1]
    h, w = a.shape
    if min(h, w) < 44:
        return evidence
    def band(lo, hi):
        return a[round(lo*h):round(hi*h)]
    def width(lo, hi):
        return float(np.median(band(lo, hi).mean(axis=1)))
    def paired(lo, hi):
        strip = band(lo, hi)
        return (strip[:, :w//2].any(axis=1) & strip[:, w//2:].any(axis=1)
                & ~strip[:, round(.43*w):round(.57*w)].any(axis=1)).mean() > .75
    mid = a[:, round(.47*w):round(.53*w)].mean(axis=1) > .5
    if not mid.any():
        return evidence
    depth = mid.argmax()/h
    top, cap, chest = width(.03,.08), width(.12,.18), width(.23,.31)
    waist, edge = width(.56,.68), width(.84,.91)
    label = str(hints.get("subcategory") or "").lower()
    if hints.get("category") not in (None, "Tops", "Dresses"):
        return evidence
    if paired(.03,.115) and cap < .27:
        record(shoulder="thin straps", sleeve="sleeveless")
        if cap < .16 and width(.32,.39) > .88 and waist < .70 and .80 < h/w < 1.38:
            record(trim="lateral ties")
            record(shoulder="cold shoulder", sleeve="decorative")
    elif hints.get("category") == "Dresses":
        return evidence
    elif 1.25 < h/w < 2 and depth < .045 and .27 < top < .60 and cap < .71 and chest < .86 and (
            width(.46,.55) > .93 and .76 < waist < .99 and edge > .73):
        if a[round(.08*h):round(.35*h), round(.45*w):round(.55*w)].all():
            record(neckline="high neck", shoulder="halter" if cap < .55 else "neck band", sleeve="sleeveless")
    elif .88 < h/w < 1.4 and .045 < depth < .24 and top > .22 and cap > .60 and chest > .82 and (
            .56 < waist < .85 and width(.93,.97) < .83 and edge < .96 and mid[round(.86*h):round(.93*h)].all()
            and waist > .615):
        record(shoulder="strapless", sleeve="sleeveless", torso="structured corset",
               neckline="sweetheart", bust="shaped", hem="pointed" if width(.94,.98)<.65 else "curved")
    elif top > .93 and cap > .93 and chest > .87 and .48 < waist < .74 and edge < .8 and depth < .03:
        record(shoulder="off shoulder", neckline="off shoulder", trim="fold-over")
    elif 1.12 < h/w < 2 and .08 < depth < .38 and .1 < top < .44 and chest > .56 and waist > .74:
        y = band(.04,.10)
        if abs(np.nonzero(y)[1].mean()/w-.5) > .21:
            record(shoulder="one shoulder", neckline="asymmetric", symmetry="asymmetric", sleeve="sleeveless")
    elif .14 < depth < .34 and cap < .56 and chest > .89 and waist < .61 and edge > 1.22*waist:
        record(sleeve="puff", torso="peplum", hem="flared")
    if "corset" in label or "bustier" in label:
        record(torso="structured corset")
    return evidence


def features(mask, hints=None):
    return {key: value["value"] for key, value in describe_mask(mask, hints).items() if value["value"]}


def confirm_construction(prediction, mask):
    if prediction["category"] != "Tops" or prediction.get("containsWearer") or prediction.get("reviewReason"):
        return
    f = features(mask)
    label = {"one shoulder": "One-Shoulder Top", "halter": "Halter Top",
             "cold shoulder": "Cold-Shoulder Top", "off shoulder": "Off-Shoulder Top",
             "neck band": "Sleeveless Top"}.get(f.get("shoulder"))
    if f.get("torso") == "structured corset":
        label = "Corset"
    elif f.get("torso") == "peplum":
        label = "Peplum Top"
    if label:
        prediction["subcategory"] = label
