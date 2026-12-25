"""Derive temporary wearable layers from a cutout. Never change the stored alpha."""
from dataclasses import dataclass

import numpy as np
from PIL import Image, ImageChops

from ..segmentation import shoulder_structure
from .hanging import sleeve_surface
from .landmarks import extract
from .waistband import band_surface
from .lower import PANTS, SKIRTS, refine_inseam
from .profiles import FitError
from .sleeves import extract_sleeves
from .spill import recover_tank
from .surfaces import front_surface


@dataclass
class Wearable:
    image: Image.Image
    rear: Image.Image
    interior: Image.Image
    openings: Image.Image
    evidence: dict


def opening_mask(alpha):
    """Observed negative space between opposing edges, including splits and straps."""
    solid = np.asarray(alpha) >= 128
    bounded = np.maximum.accumulate(solid, axis=1) & np.maximum.accumulate(solid[:, ::-1], axis=1)[:, ::-1]
    return Image.fromarray(np.where(bounded & ~solid, 255 - np.asarray(alpha), 0).astype('uint8'))


def coarse_regions(alpha, profile, correction):
    # Provisional boundaries only. The fit remeasures the resulting surface.
    if profile == "camisole" or (profile == "auto" and shoulder_structure(alpha) == "Spaghetti Straps"):
        try:
            return "camisole", extract(alpha, "camisole", correction).landmarks, ()
        except FitError:
            if profile != "auto":
                raise
    if profile in {"tee", "tank", "auto"}:
        if correction is not None:
            return profile, extract(alpha, profile, correction).landmarks, ()
        if profile == "tank":
            try:
                return profile, extract(alpha, profile).landmarks, ()
            except FitError:
                pass
        try:
            outline = extract_sleeves(alpha)
            return "tee", outline.rows, outline.sleeves
        except FitError:
            pass
    return profile, {}, ()


def return_edge(pixels, start, end, depth, *, hem=False):
    """Find a shallow return behind a hem or cuff, bounded by two converging edges.

    Require a continuous inner contour under an opaque front, a widening
    central gap and a return to the same fabric on both sides. A straight
    contrast stripe or one stray thread cannot establish a second surface.
    """
    left, right = sorted((start, end), key=lambda p: p[0])
    span = right[0]-left[0]
    if span < 18 or abs(right[1]-left[1]) > span:
        return
    x = np.arange(max(0, int(np.ceil(left[0]))), min(pixels.shape[1], int(right[0])+1))
    if len(x) < .92*span:
        return
    line = np.interp(x, [left[0], right[0]], [left[1], right[1]])
    offsets = np.arange(-depth, depth+1)
    y = np.clip(np.rint(line[:, None]+offsets).astype(int), 0, len(pixels)-1)
    strip = pixels[y, x[:, None]]
    solid = strip[:, :, 3] >= 160
    last = len(offsets)-1-solid[:, ::-1].argmax(axis=1)
    usable = solid.any(axis=1) & (last < len(offsets)-1) & (last >= 4)
    if usable.mean() < .82:
        return
    # A return appears as a narrow shaded fold below the face, thickest
    # in the middle. Only follow the edge-connected run, never a tie.
    light = strip[:, :, :3].mean(axis=2)
    jump = light[:, :-1] - light[:, 1:]
    dist = last[:, None]-np.arange(jump.shape[1])
    valid = solid[:, :-1] & solid[:, 1:] & (dist >= 1) & (dist <= .65*depth)
    seam = np.where(valid, jump, -1).argmax(axis=1)
    rows = np.arange(len(x))
    width = last-seam
    matched = usable & valid[rows, seam] & (jump[rows, seam] >= 27)
    u = (x-left[0])/span
    middle = (u > .31) & (u < .69)
    wings = (u < .16) | (u > .84)
    # An angled cuff may converge at just the underarm end. Require
    # support at its centre and an actual taper on the other side.
    one_sided = (not hem and min(matched[u < .16].mean(), matched[u > .84].mean()) <= .2
                 and np.median(width[middle]) > np.median(np.where(matched, width, 0)[wings]))
    if matched[middle].mean() < .78 or (matched[wings].mean() > .48 and not one_sided):
        return
    if np.median(width[middle & matched]) < max(2, depth*.16):
        return
    # Reject contrast trim. A fold must darken relative to the garment
    # body, not just return from a bright decorative stripe to that body.
    reference = light[rows, np.maximum(0, seam-depth//2)]
    if np.median((reference-light[rows, last])[matched & middle]) < 20:
        return
    front = y[rows, seam]
    if np.max(abs(np.diff((front-line)[middle & matched]))) > max(2, depth*.24):
        return
    if hem and (np.ptp((y[rows, last]-line)[usable]) > depth*.65 or
                abs(np.median(front[middle])-np.median(line[middle])) > depth*.8):
        return
    result = np.zeros(pixels.shape[:2], np.uint8)
    take = matched[:, None] & (offsets[None, :]+depth > seam[:, None]) & solid
    # Include the translucent fringe of the same return. Stop at
    # the first clear pixel to avoid concealing a separate thread.
    beyond = (offsets[None, :]+depth > last[:, None])
    clear = np.maximum.accumulate(beyond & (strip[:, :, 3] == 0), axis=1)
    take |= matched[:, None] & beyond & ~clear
    result[y[take], np.broadcast_to(x[:, None], y.shape)[take]] = strip[:, :, 3][take]
    return result


def wearable_surface(cutout, profile, correction=None, hints=None):
    if profile in PANTS | {"bottom"}:
        cutout = refine_inseam(cutout)
    alpha = cutout.getchannel("A")
    family, regions, sleeves = coarse_regions(alpha, profile, correction)
    if profile in {"tee", "auto", "off-shoulder", "tank"} and not regions and correction is None:
        cutout, regions = sleeve_surface(cutout, profile == "off-shoulder")
        if regions and profile != "off-shoulder":
            family = "tee"
    recovery = recover_tank(cutout) if profile in {"tank", "auto"} and not regions and correction is None else None
    front, rear = recovery or front_surface(cutout, family, regions)
    if profile in PANTS | SKIRTS | {"bottom"}:
        front, rear = band_surface(cutout)
    method = "backdrop-and-scoop" if recovery else rear.info.get("method", "strap-ridges" if family == "camisole" else "paired-binding")
    interior = Image.new("L", cutout.size)
    found = []
    if family == "tee" and sleeves:
        pixels = np.asarray(cutout)
        span = np.ptp(regions["bust"][:, 0])
        for side, sleeve in zip(("left cuff", "right cuff"), sleeves):
            patch = return_edge(pixels, *sleeve.cuff, max(5, round(.09*span)))
            if patch is not None:
                interior = ImageChops.lighter(interior, Image.fromarray(patch))
                found.append(side)
        label = str((hints or {}).get("subcategory", "")).lower()
        if not any(word in label for word in ("asym", "wrap", "high-low", "peplum")):
            left, right = regions["hem"]
            inset = .16*(right-left)
            patch = return_edge(pixels, left+inset, right-inset, max(6, round(.14*span)), hem=True)
            if patch is not None:
                interior = ImageChops.lighter(interior, Image.fromarray(patch))
                found.append("hem")
    # A cuff return may remain visible outside the arm. Keep its texture
    # available for pose-dependent occlusion and out of landmark extraction.
    evidence = {"method": method if rear.getbbox() else "source-alpha",
                "rearBounds": rear.getbbox(), "rearPixels": int((np.asarray(rear) >= 128).sum()),
                "rearConfidence": "moderate" if rear.getbbox() else "unknown",
                "frontConfidence": "estimated", "interiorRegions": found,
                "unresolved": "Retain uncertain lining, leg returns, sheer areas and decorative construction."}
    return Wearable(front, rear, interior, opening_mask(front.getchannel("A")), evidence)
