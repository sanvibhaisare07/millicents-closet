"""Waist, pelvis, skirt and independent trouser rails measured on a frontal cutout."""
from dataclasses import replace
import re

import numpy as np

from .calibration import AVATAR, body_landmarks
from .landmarks import Silhouette
from .mesh import Mesh, pair
from .panels import padded, rail, rail_mesh
from .profiles import FitError

PANTS = {"pants", "wide", "flare", "shorts"}
SKIRTS = {"skirt", "mini", "midi", "maxi", "flared-skirt"}


def leg_gap(shape, y):
    row = shape.solid[y, shape.x0:shape.x1 + 1]
    edges = np.flatnonzero(np.diff(np.r_[False, row, False]))
    if len(edges) < 4:
        return None
    gaps = edges[1:-1].reshape(-1, 2)
    central = [gap for gap in gaps if abs(gap.mean() - shape.width / 2) < .12 * shape.width
               and min(gap[0] - edges[0], edges[-1] - gap[1]) >= .13 * shape.width]
    if not central:
        return None
    return max(central, key=lambda gap: gap[1] - gap[0]) + shape.x0 - .5


def split_row(shape):
    """Require sustained daylight between two legs below a connected pelvis."""
    start = shape.row(.15)
    gaps = [leg_gap(shape, y) for y in range(start, shape.y1 + 1)]
    window = max(4, round(.025 * shape.height))
    present = np.array([gap is not None for gap in gaps])
    for index in np.flatnonzero(present):
        if (present[index:index + window].sum() >= .8 * window
                and present[index:].sum() >= .36 * len(present[index:])):
            return int(start + index)
    # Angled short cuffs can converge almost to the hem. Require a
    # widening notch between two independently visible inner corners.
    if shape.height < shape.width and shape.height >= 100:
        candidates = []
        for y in range(shape.row(.90), shape.y1 + 1):
            row = shape.solid[y, shape.x0:shape.x1 + 1]
            edges = np.flatnonzero(np.diff(np.r_[False, row, False]))
            if len(edges) != 4:
                candidates.clear()
                continue
            a, b, c, d = edges
            if abs((b + c) / 2 - shape.width / 2) > .05 * shape.width or min(b - a, d - c) < .02 * shape.width:
                break
            candidates.append((y, c - b))
        if len(candidates) >= 4:
            widths = np.array([gap for _, gap in candidates])
            if np.all(np.diff(widths) >= 0) and widths[-1] - widths[0] > .02 * shape.width:
                return candidates[0][0]
    return None


def leg_widths(shape, y, target_y, scale, profile):
    edges = shape.span(y)[:, 0]
    gap = leg_gap(shape, y)
    if gap is None:
        gap = np.full(2, shape.center)
    widths = np.abs(edges - gap) * scale
    if min(widths) > 115:
        widths = .15 * widths + .85 * widths.mean()
    contour = np.array(AVATAR["legContoursPixels"]).T
    left, inner_left, inner_right, right = [np.interp(target_y, contour[0], edge) for edge in contour[1:]]
    centre = (inner_left + inner_right) / 2
    minimum = np.array([centre - left, right - centre]) + 6
    if profile == "wide":
        widths *= 1.08
    if profile == "flare":
        widths *= np.interp(target_y, [1310, 1760], [1, 1.14])
    widths = np.maximum(minimum, np.minimum(widths, 303))
    return edges, gap, centre, widths


def join_legs(rows, sections, src, dst, scale):
    # Split the grid at the inseam, so a wide photograph gap is never
    # stretched across the avatar. The pelvis and both roots share vertices.
    meshes = [rail_mesh(rows, src, dst, scale, "lower")]
    for side in (0, 1):
        columns = slice(0, 4) if side == 0 else slice(3, 7)
        root = tuple(points[columns] for points in rows[-1])
        meshes.append(rail_mesh([root, *sections[side]], src, dst, scale, "lower"))
    triangles = []
    offset = 0
    for mesh in meshes:
        triangles.extend(tuple(index + offset for index in triangle) for triangle in mesh.triangles)
        offset += len(mesh.source)
    return Mesh(np.vstack([mesh.source for mesh in meshes]), np.vstack([mesh.target for mesh in meshes]),
                triangles, src, dst, float(scale), coverage="lower")


def lower_structure(shape, profile, split, short, waist_width, hip_row, hints):
    """Use local spans at each station. Distances are source pixels only."""
    subtype = hints.get("subcategory")
    description = re.sub(r"[-_‐‑–—]+", " ", (subtype or "").lower())
    explicit = re.search(r"\b(high|low|mid|medium) (?:rise|waisted)\b", description)
    rise = explicit.group(1).replace("medium", "mid") if explicit else None
    hip = shape.span(hip_row)[:, 0]
    waistband = shape.span(shape.row(.025))[:, 0]
    data = {"waistbandWidth": float(np.ptp(waistband)), "waistbandCenter": float(waistband.mean()),
            "hipWidth": float(np.ptp(hip)), "height": int(shape.height), "width": int(shape.width)}
    structure = {"category": "Bottoms", "subcategory": subtype, "family": profile,
                 "garmentLength": hints.get("garmentLength"), "silhouette": hints.get("silhouette")}
    if split is not None:
        ratio = (split-shape.y0) / waist_width
        data.update(crotchDepth=int(split-shape.y0), legLength=int(shape.y1-split), riseRatio=round(float(ratio), 4))
        # An apparently late split may be overlapping seams, not a tall waistband.
        if not explicit and ratio <= 1.14:
            rise = "high" if ratio >= .86 else "low" if ratio < .61 else None
        stations = {}
        for key, fraction in (("thigh", .15), ("knee", .46), ("calf", .68), ("opening", .93)):
            if short and key in ("knee", "calf"):
                continue
            y = round(split + (shape.y1-split)*fraction)
            gap = leg_gap(shape, y)
            if gap is None:
                continue
            outer = shape.span(y)[:, 0]
            stations[key] = {"y": y, "left": [float(outer[0]), float(gap[0])],
                             "right": [float(gap[1]), float(outer[1])],
                             "widths": np.abs(outer-gap).tolist()}
        data["legs"] = stations
        if "opening" in stations:
            openings = stations["opening"]["widths"]
            data["openingAsymmetry"] = round(abs(openings[0]-openings[1])/max(openings), 3)
        gap = leg_gap(shape, split)
        data["crotchPoint"] = [float(gap.mean() if gap is not None else shape.center), int(split)]
    structure.update(waistRise=rise, riseEvidence="metadata" if explicit else "outline" if rise else "uncertain",
                     structuralConfidence="moderate" if rise else "low")
    return {"measurements": data, "structure": structure}


def lower_mesh(alpha, profile, waist_seam=None, *, hints=None):
    shape = Silhouette(alpha)
    waist = shape.span(shape.row(.085))
    waist_width = np.ptp(waist[:, 0])
    if waist_width < .35 * shape.width or shape.solid[shape.row(.12)].sum() < .65 * waist_width:
        raise FitError("The waistband is folded or obscured.")
    split = split_row(shape)
    if profile == "bottom":
        if split is None and shape.height < shape.width:
            raise FitError("Check whether this is a skirt or shorts in Wardrobe. The leg openings are unclear.")
        profile = "pants" if split else "skirt"
    pants = profile in PANTS
    if pants and split is None:
        raise FitError("The two leg openings are hidden. Spread the legs slightly apart.")
    if not pants and split and split < shape.row(.48):
        raise FitError("The outline has two long legs. Check the garment type in Wardrobe.")
    body = body_landmarks()
    waist_y = body["waistCenter"][1]
    crotch_y = body["crotch"][1] + 8
    ratio = shape.height / waist_width
    short = pants and (profile == "shorts" or ratio < 1.47)
    if pants:
        fraction = (split - shape.y0) / shape.height
        if not .16 < fraction < (.995 if short else .54):
            raise FitError("The crotch and both inner seams could not be separated reliably.")
        # Low-rise shorts use a lower waistband. Avoid inferring a named rise from a single view.
        if short:
            waist_y += float(np.clip(120 - fraction * ratio * 102, 0, 76))
        leg_length = (shape.y1 - split) / waist_width
        end_y = crotch_y + (np.clip(leg_length * 375, 8, 366) if short else
                             np.clip(leg_length * 440, 680, 861))
        hip_row = round(shape.y0 + .62 * (split - shape.y0))
        scale = 355 / np.ptp(shape.span(min(split - 2, shape.row(.75)))[:, 0])
    else:
        end_y = {"mini": 1090, "midi": 1490, "maxi": 1770}.get(profile, waist_y + np.clip(ratio * 360, 380, 1160))
        hip_row = shape.row(175 / (end_y - waist_y))
        scale = 341 / np.ptp(shape.span(hip_row)[:, 0])

    details = lower_structure(shape, profile, split if pants else None, short, waist_width, hip_row, hints or {})
    pad = max(3, .055 * shape.width)
    src, dst, rows = {}, {}, []

    def station(key, y, ty, source_x, target_x):
        if key:
            src[key] = pair(source_x[0], source_x[-1], y)
            dst[key] = pair(target_x[0], target_x[-1], ty)
        rows.append((rail(padded(source_x, pad), y), rail(padded(target_x, pad * scale), ty)))

    def band(key, y, ty, width):
        edges = shape.span(y)[:, 0]
        centre = body["waistCenter"][0]
        station(key, y, ty, np.linspace(*edges, 5), np.linspace(centre - width / 2, centre + width / 2, 5))

    start = shape.row(.025)
    start_width = np.interp(waist_y, [632, 710], [202, 255])
    if waist_seam is None:
        band("waistband", start, waist_y + 9, start_width)
    else:
        rows.append(waist_seam)
        src["waistband"], dst["waistband"] = (points[[1, -2]] for points in waist_seam)
    band("hip", hip_row, 812, 341)
    if pants:
        if short:
            # Follow angled cuffs past the outer leg edge without dragging
            # the narrowing last rows all the way out to the hips.
            outer = shape.span(min(split, shape.row(.75)))[:, 0]
            centre = body["pelvisCenter"][0]
            station("crotch", split, crotch_y, np.linspace(*outer, 5), np.linspace(centre - 191, centre + 191, 5))
            y = round(split + .60 * (shape.y1 - split))
            ty = crotch_y + .60 * (end_y - crotch_y)
            station("hem", y, ty, np.linspace(*outer, 5), np.linspace(centre - 195, centre + 195, 5))
            src["openings"] = rail(np.linspace(*outer, 5)[1::2], y)
            dst["openings"] = rail([centre - 98, centre + 98], ty)
        else:
            band("crotch", split, crotch_y, 367)
        sections = ([], [])
        fractions = [] if short else [.08, .17, .28, .46, .62, .82, .96]
        for f in fractions:
            y = round(split + (shape.y1 - split) * f)
            ty = crotch_y + (end_y - crotch_y) * f
            edges, gap, centre, widths = leg_widths(shape, y, ty, scale, profile)
            left, right = centre - widths[0], centre + widths[1]
            clearance = min(3, np.ptp(gap) * scale / 2)
            for side, direction in enumerate((-1, 1)):
                outer = edges[side]
                edge = [left, right][side]
                inner = gap[side] - direction * clearance / scale
                source = [outer + direction * pad, outer, (outer + inner) / 2, inner]
                target = [edge + direction * pad * scale, edge, (edge + centre) / 2, centre]
                if side == 1:
                    source.reverse()
                    target.reverse()
                sections[side].append((rail(source, y), rail(target, ty)))
            if f == .46 or f == fractions[-1]:
                key = "knee" if f == .46 else "hem"
                src[key] = pair(*edges, y)
                dst[key] = pair(left, right, ty)
        if not short:
            src["openings"] = rail((edges + gap) / 2, y)
            dst["openings"] = rail([(left + centre) / 2, (right + centre) / 2], ty)
            for leg in sections:
                source, target = leg[-1]
                leg.append((rail(source[:, 0], shape.y1 + 3), rail(target[:, 0], end_y + 4)))
    else:
        for f in [.24, .57, .93]:
            y = round(hip_row + f * (shape.y1 - hip_row))
            ty = 812 + f * (end_y - 812)
            width = np.ptp(shape.span(y)[:, 0]) * scale
            if profile == "flared-skirt":
                width *= 1 + .12 * f
            band("hem" if f == .93 else None, y, ty, max(367 if ty < 1100 else 300, width))

    for index, y, ty in [(0, shape.y0 - 3, waist_y - 4), (-1, shape.y1 + 3, end_y + 4)]:
        source, target = rows[index]
        cap = (rail(source[:, 0], y), rail(target[:, 0], ty))
        if index == 0:
            if waist_seam is None:
                rows.insert(0, cap)
            if pants and not short:
                return replace(join_legs(rows, sections, src, dst, scale), lower=details)
        else:
            rows.append(cap)
    return replace(rail_mesh(rows, src, dst, float(scale), "lower"), lower=details)
