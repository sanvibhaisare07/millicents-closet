"""Pose-dependent visibility and normalized overlap geometry, independent of outfits."""
from functools import lru_cache

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

from .calibration import AVATAR_SIZE, avatar_photo, stations, garment_visibility
from .profiles import FitError


@lru_cache(maxsize=1)
def body_core():
    """Exclude rear hair and negative space from the torso and arm occluders."""
    mask = Image.new("L", AVATAR_SIZE)
    draw = ImageDraw.Draw(mask)
    for name in ("support", "torso", "armLeft", "armRight", "legLeft", "legRight"):
        core = stations(name)
        draw.polygon([(left, y) for y, left, _ in core]+[(right, y) for y, _, right in reversed(core)], fill=255)
    return ImageChops.multiply(mask.filter(ImageFilter.GaussianBlur(1)), avatar_photo().getchannel("A"))


@lru_cache(maxsize=1)
def exposed_arms():
    """Only the foreground arms, inset at the side seam to retain garment thickness."""
    mask = Image.new("L", AVATAR_SIZE)
    draw = ImageDraw.Draw(mask)
    for side in ("Left", "Right"):
        core = stations("arm"+side)
        draw.polygon([(x+(4 if side == "Right" else 0), y) for y,x,_ in core] +
                     [(x-(4 if side == "Left" else 0), y) for y,_,x in reversed(core)], fill=255)
    return ImageChops.multiply(mask.filter(ImageFilter.GaussianBlur(1)), avatar_photo().getchannel("A"))


def conceal_returns(layer, interior, panel_kind=None):
    if panel_kind in {"neck band", "halter", "one shoulder", "structured corset", "strapped dress"}:
        interior = ImageChops.lighter(interior, ImageChops.multiply(layer.getchannel("A"), exposed_arms()))
    if not interior.getbbox():
        return layer, interior
    hidden = ImageChops.multiply(interior, body_core())
    front = layer.copy()
    front.putalpha(ImageChops.subtract(layer.getchannel("A"), hidden))
    return front, hidden


def band_height(image, columns, edge):
    """Estimate the lower seam below the measured top, in fitted pixels."""
    light = np.asarray(image.convert("L"), dtype=float)
    depth = np.arange(8, min(image.height-int(edge.max())-2, round(.22*np.ptp(columns))))
    if not len(depth):
        return None
    y = edge[:, None]+depth
    # Compare across the band, ignoring isolated buttons and pocket edges.
    change = abs(light[y+2, columns[:, None]]-light[y-2, columns[:, None]])
    support = np.mean(change > 12, axis=0)
    score = np.median(change, axis=0)*support
    peak = int(score.argmax())
    if support[peak] < .42 or score[peak] < 5:
        return None
    return int(depth[peak])


def composition_guides(image, mesh):
    """Capture the actual upper edge of a waistband, including small slopes."""
    w, h = image.size
    alpha = np.asarray(image.getchannel("A"))
    if mesh.lower and mesh.lower.get("structure", {}).get("category") == "Bottoms":
        y = round(mesh.lower["structure"]["targetWaistY"])
        band = alpha[y-32:y+29] >= 128
        x = np.flatnonzero(band.any(axis=0))
        if len(x) < 60:
            raise FitError("The waistband is missing at its target rise.")
        # Exclude side seams that only enter the strip far below the waist.
        top = y-32+band[:, x].argmax(axis=0)
        keep = top <= np.median(top)+10
        x, top = x[keep], top[keep]
        stations = np.linspace(0, len(x)-1, 25).round().astype(int)
        return {"waistbandHeightPixels": band_height(image, x, top),
                "waistEdge": [[round(float(x[i]/w), 6), round(float(top[i]/h), 6)] for i in stations]}
    if mesh.proportions or (mesh.panel_kind and mesh.coverage == "upper"):
        hem = mesh.target_landmarks["hem"]
        # Keep sleeves outside the tuck region, even on a long pullover.
        pad = .018*w
        sides = [max(0., (hem[0, 0]-pad)/w), min(1., (hem[1, 0]+pad)/w)]
        guide = {"torsoSpan": [round(float(x), 6) for x in sides]}
        # Record only a continuous, opaque torso at the waist. Do not use a
        # sleeve, side tie, sheer mesh or open panel to hide another layer.
        center = round(hem[:, 0].mean())
        traces = []
        for y in range(round(.29*h), min(int(hem[:, 1].mean()), round(.40*h)), 4):
            gaps = np.flatnonzero(alpha[y] < 192)
            left, right = gaps[gaps < center], gaps[gaps >= center]
            if len(left) and len(right) and right[0]-left[-1] > .18*w:
                traces.append([round(y/h, 6), round((int(left[-1])+1)/w, 6), round(int(right[0])/w, 6)])
        guide["waistCoverage"] = traces
        if mesh.proportions and mesh.proportions.structure.get("sleeveLayout") == "hanging":
            # Keep the wrist and sleeve on the foreground side of a tuck.
            guide["sleeveBoundary"] = [
                (mesh.target_landmarks[key]/AVATAR_SIZE).round(6).tolist()
                for key in ("bust", "waist", "hem")]
        return guide
    return {}


def quality_gates(surface, fitted, validation, hidden, original_alpha):
    """Fail destructive changes. Preserve ambiguity as review evidence."""
    alpha = surface.image.getchannel("A")
    if ImageChops.subtract(alpha, original_alpha).getbbox():
        raise FitError("Refinement painted over an original garment opening.")
    if ImageChops.multiply(alpha, surface.openings).getextrema()[1] > 64:
        raise FitError("Surface extraction filled an opening.")
    if ImageChops.multiply(alpha, surface.rear).getextrema()[1] > 64:
        raise FitError("Back fabric remains on the front surface.")
    coverage = validation.get("coverage", {})
    review = list(coverage.get("review", []))
    if "new opening" in review or "new disconnected cloth" in review:
        raise FitError("The transformation introduced a hole or separated the cloth.")
    if coverage.get("shoulderContact") == [False, False]:
        raise FitError("Neither shoulder touches the fitted garment.")
    visible = ImageChops.multiply(fitted.getchannel("A"), garment_visibility())
    if not visible.getbbox():
        raise FitError("The body mask hides the entire garment.")
    if hidden.getbbox() and np.sum(np.asarray(hidden), dtype=float) > .06*np.sum(np.asarray(visible), dtype=float):
        raise FitError("The interior estimate would hide too much fabric.")
    return {"status": "review" if review else "passed", "review": review,
            "returnPixelsHidden": int(np.count_nonzero(np.asarray(hidden))),
            "surfaceEvidence": surface.evidence["rearConfidence"],
            "edgeRefinement": surface.evidence.get("edges"), "visibleBounds": visible.getbbox()}
