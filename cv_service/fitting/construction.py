"""Appearance priors, never physical measurements or fabric specifications."""
from .calibration import body_landmarks

# Additional projected width as a fraction of the local anatomical span.
REGIONS = ("shoulders", "bust", "underbust", "torso", "waist", "hips",
           "upperArm", "forearm", "thigh", "knee", "lowerLeg")
EASE = {
    "body-hugging": (.00, .01, .01, .01, .01, .01, .02, .02, .01, .02, .02),
    "fitted":       (.01, .03, .03, .03, .03, .03, .05, .04, .04, .05, .05),
    "slim":         (.02, .05, .05, .06, .05, .04, .08, .06, .06, .08, .07),
    "regular":      (.03, .09, .11, .12, .12, .05, .14, .10, .08, .14, .15),
    "relaxed":      (.06, .13, .18, .20, .27, .08, .24, .18, .12, .20, .23),
    "loose":        (.08, .16, .21, .25, .32, .11, .32, .24, .17, .26, .30),
    "oversized":    (.12, .22, .27, .34, .43, .18, .45, .32, .24, .36, .40),
    "boxy":         (.09, .18, .24, .30, .41, .13, .31, .25, .16, .25, .29),
    "flared":       (.02, .06, .07, .09, .05, .14, .12, .24, .07, .11, .45),
    "structured":   (.05, .08, .09, .10, .08, .07, .15, .12, .08, .14, .16),
}


def ease_profile(value, fallback="regular"):
    label = str(value or "").lower().replace(" ", "-").removesuffix("-fit")
    label = {"bodycon": "body-hugging", "tight": "body-hugging", "wide": "loose",
             "tapered": "slim", "bootcut": "flared"}.get(label, label)
    if label not in EASE:
        label = fallback if fallback in EASE else "regular"
    return {"style": label, "ease": dict(zip(REGIONS, EASE[label]))}


def length_profile(y):
    if y is None:
        return None
    body = body_landmarks()
    levels = (("upperAbdomen", "underbust crop"), ("waistCenter", "short crop"),
              ("navel", "waist-length"), ("hipLeft", "upper-hip length"),
              ("fullHipLeft", "hip-length"), ("thighOuterLeft", "longline"),
              ("kneeLeft", "thigh-length"), ("calfLeft", "midi-length"),
              ("ankleLeft", "ankle-length"))
    if abs(y-body["kneeLeft"][1]) < 55:
        return "knee-length"
    if body["waistCenter"][1]-32 <= y < body["waistCenter"][1]-12:
        return "regular crop"
    return next((name for point, name in levels if y <= body[point][1]+4), "full-length")


def drape(value):
    """Lateral compliance prior. Unknown fabric keeps the outline-only solution."""
    fabric = str(value or "").lower()
    material = next((label for label, words in (
        ("rigid", ("denim", "leather", "canvas")), ("knit", ("knit", "wool")),
        ("stretch", ("stretch", "elastane", "ribbed")), ("fluid", ("satin", "silk")),
        ("light", ("chiffon", "linen")), ("cotton", ("cotton",)),
    ) if any(word in fabric for word in words)), None)
    return material, {"rigid": -.18, "knit": .08, "stretch": .22, "fluid": .15,
                      "light": .1, "cotton": -.04}.get(material, 0.)


def describe(structure, hints, surface, manual):
    fabric = str(hints.get("fabric") or "").lower()
    structured = structure.get("construction") == "structured"
    stiff = structured or any(word in fabric for word in ("denim", "leather", "canvas"))
    soft = any(word in fabric for word in ("silk", "jersey", "chiffon"))
    shoulder = structure.get("shoulderCoverage")
    sleeve = str(hints.get("sleeveType") or "").lower()
    if shoulder == "sleeved":
        shoulder = ("raglan" if "raglan" in sleeve else "puff" if "puff" in sleeve else
                    "structured" if structured else "dropped" if structure["shoulderDrop"] > .45 else "standard")
    if structure.get("family") == "off-shoulder":
        shoulder = "off-shoulder"
    material, _ = drape(fabric)
    return {
        **ease_profile(hints.get("fit") or structure.get("fit") or structure.get("legSilhouette"),
                       "structured" if structure.get("category") == "Outerwear" else "regular"),
        "materialResponse": material,
        "shoulder": shoulder, "lengthProfile": length_profile(structure.get("targetHemY")),
        "stiffness": "firm" if stiff else "soft" if soft else "unknown",
        "stretch": "possible" if any(x in fabric for x in ("stretch", "elastane", "ribbed")) else "unknown",
        "opening": hints.get("opening"), "fastening": hints.get("fastening"),
        "confidence": {"front": surface.get("frontConfidence"), "rear": surface.get("rearConfidence"),
                       "landmarks": "manual" if manual else structure.get("structuralConfidence", "unrated"),
                       "length": structure.get("lengthEvidence", "estimated")},
    }

def structural_record(structure, hints, measurements, landmarks, evidence):
    """Complete each family's record. Null means unknown or unobserved."""
    family = structure["family"]
    if structure.get("category") == "Bottoms":
        support = ["waistband", "hip"]
    elif family == "strapless" or "shoulder" not in landmarks:
        support = ["neckline", "bust", "waist"]
    else:
        support = ["shoulder", "bust"]
    structure["supports"] = [key for key in support if key in landmarks]
    for key in ("category", "subcategory", "fit", "garmentLength", "neckline", "sleeveType",
                "sleeveLength", "strapType", "waistRise", "legSilhouette", "skirtSilhouette",
                "hemShape", "waistShaping", "opening", "fastening", "pattern"):
        structure.setdefault(key, hints.get(key))
    structure.setdefault("fabricAppearance", hints.get("fabric"))
    structure["shoulderConstruction"] = evidence.get("shoulder")
    structure["armholes"] = landmarks.get("armpit")
    structure["bustShaping"] = None
    structure["hipToWaist"] = (round(measurements["hipWidth"]/measurements["waistbandWidth"], 3)
                               if measurements.get("waistbandWidth") else None)
    structure["recognition"] = hints.get("recognition")
    structure["confidence"] = evidence["confidence"]
