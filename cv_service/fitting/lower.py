"""Waist, pelvis, skirt and independent trouser rails measured on a frontal cutout."""
from dataclasses import replace
import re

import numpy as np
from PIL import Image

from .calibration import extent, body_landmarks
from .landmarks import Silhouette
from .mesh import Mesh, pair
from .panels import connected_mesh, padded, rail, rail_mesh
from .profiles import FitError
from .construction import drape, ease_profile
from .waistband import front_rails
from .proportions import torso_extent

PANTS = {"pants", "wide", "flare", "shorts"}
SKIRTS = {"skirt", "mini", "midi", "maxi", "flared-skirt"}


def refine_inseam(cutout):
    """Recover a missed section between two confirmed stretches of daylight.
    Require a consistent background, partial alpha and cloth on both sides.
    """
    shape = Silhouette(cutout.getchannel("A"))
    split = split_row(shape)
    if split is None or split > shape.row(.54):
        return cutout
    data = np.array(cutout)
    samples = []
    for y in range(split, shape.row(.94)):
        gap = leg_gap(shape, y)
        if gap is not None:
            x = round(gap.mean())
            if data[y, x, 3] < 48:
                samples.append((y, x))
    if len(samples) < .08*shape.height:
        return cutout
    ys, xs = np.transpose(samples)
    background = np.median(data[ys, xs, :3], axis=0)
    if np.median(abs(data[ys, xs, :3]-background)) > 9:
        return cutout
    radius = max(4, round(.12*shape.width))
    for y in range(ys[0], ys[-1]+1):
        center = round(np.interp(y, ys, xs))
        stripe = data[y, center-radius:center+radius+1]
        near = np.max(abs(stripe[:, :3]-background), axis=1) < 18
        if not near[radius] or near[0] or near[-1]:
            continue
        left = np.flatnonzero(~near[:radius])[-1]+1
        right = radius + np.flatnonzero(~near[radius:])[0]
        region = stripe[left:right, 3]
        if region.max() < 248 and np.min(stripe[[0, -1], 3]) > 215:
            region[:] = 0
    return Image.fromarray(data)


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


def trouser_cut(details, profile, waist):
    description = (details["structure"]["subcategory"] or "").lower()
    if "bootcut" in description:
        return "bootcut"
    if profile == "flare":
        return "flared"
    if any(x in description for x in ("skinny", "legging")):
        return "fitted"
    if any(x in description for x in ("jogger", "tapered", "sweatpant")):
        return "tapered"
    if "mom jeans" in description:
        return "tapered"
    if "straight" in description or "formal trousers" in description:
        return "straight"
    if "cargo" in description or "relaxed" in description:
        return "relaxed"
    if profile == "wide":
        return "wide"
    stations = details["measurements"]["legs"]
    if "opening" not in stations or "knee" not in stations:
        return "regular"
    knee = np.mean(stations["knee"]["widths"]) / waist
    hem = np.mean(stations["opening"]["widths"]) / waist
    if hem < .29 and knee < .41:
        return "fitted"
    if hem > 1.23*knee:
        return "flared"
    if hem > .68:
        return "wide"
    if hem < .8*knee:
        return "tapered"
    return "relaxed" if knee > .59 else "straight"


def leg_widths(shape, y, target_y, scale, cut):
    edges = shape.span(y)[:, 0]
    gap = leg_gap(shape, y)
    if gap is None:
        gap = np.full(2, shape.center)
    widths = np.abs(edges - gap) * scale
    if cut in ("straight", "relaxed", "wide") and target_y > 1100:
        # A shadow can close the gap for part of one leg. Estimate ease
        # from nearby open rows but never paint over a photographed gap.
        nearby = []
        for offset in (-.10, -.055, -.02, 0, .02, .055, .10):
            row = y + round(offset * shape.height)
            if shape.y0 < row < shape.y1:
                seam = leg_gap(shape, row)
                if seam is not None and np.ptp(seam) > .015 * shape.width:
                    nearby.append(abs(shape.span(row)[:, 0] - seam) * scale)
        if nearby:
            widths = np.median(nearby, axis=0)
    left, inner_left = extent("legLeft", target_y)
    inner_right, right = extent("legRight", target_y)
    centre = (inner_left + inner_right) / 2
    space = max(0, (inner_right-inner_left)/2 - 4)
    clearance = min(3, np.ptp(gap) * scale / 2)
    if cut == "fitted":
        clearance = min(space, np.ptp(gap)*scale/2)
    elif cut == "tapered":
        clearance = min(.55*space, np.ptp(gap)*scale/2)
    minimum = np.array([centre - left, right - centre]) + 6 - clearance
    if cut == "fitted":
        widths = np.minimum(widths, minimum + 9)
    elif cut == "wide":
        widths *= 1.04
    elif cut in ("flared", "bootcut"):
        widths *= np.interp(target_y, [1310, 1760], [1, 1.13 if cut == "flared" else 1.06])
    widths = np.maximum(minimum, np.minimum(widths, 303))
    return edges, gap, centre, widths, clearance


def join_legs(rows, sections, src, dst, scale):
    # Split the grid at the inseam, so a wide photograph gap is never
    # stretched across the avatar. The pelvis and both roots share vertices.
    meshes = [rail_mesh(rows, src, dst, scale, "lower")]
    for side in (0, 1):
        columns = slice(0, 4) if side == 0 else slice(3, 7)
        root = tuple(points[columns] for points in rows[-1])
        meshes.append(rail_mesh([root, *sections[side]], src, dst, scale, "lower"))
    return connected_mesh(meshes, scale, "lower")


def lower_structure(shape, profile, split, short, waist_width, hip_row, hints):
    """Use local spans at each station. Distances are source pixels only."""
    subtype = hints.get("subcategory")
    description = re.sub(r"[-_‐‑–—]+", " ", (subtype or "").lower())
    explicit = re.search(r"\b(high|low|mid|medium) (?:rise|waisted)\b", description)
    rise = explicit.group(1).replace("medium", "mid") if explicit else None
    override = re.fullmatch(r"(high|mid|medium|low)(?:[ -](?:rise|waisted))?", str(hints.get("waistRise") or "").lower())
    if override:
        rise = override.group(1).replace("medium", "mid")
        explicit = override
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
            rise = "high" if ratio >= .86 else "low" if ratio < .61 else "mid"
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


def skirt_shape(shape, structure, data, label):
    hem_width = float(np.ptp(shape.span(shape.row(.87))[:, 0]))
    flare = hem_width / data["hipWidth"]
    structure["skirtSilhouette"] = ("pencil" if "pencil" in label else
                                    "flared" if structure["family"] == "flared-skirt" or flare > 1.23 else "straight")
    data["hemWidth"] = hem_width
    # Follow daylight from below the hem instead of treating any dark
    # vertical fold as a slit. A skirt never gets a trouser crossover.
    xs = np.arange(shape.x0, shape.x1+1)
    mask = shape.solid[:, xs]
    ends = np.where(mask.any(axis=0), len(mask)-1-np.argmax(mask[::-1], axis=0), -1)
    edges = shape.span(shape.row(.84))[:, 0]
    usable = (xs > edges[0]+.06*shape.width) & (xs < edges[1]-.06*shape.width) & (ends > 0)
    if not usable.any():
        raise FitError("The photographed skirt hem is missing.")
    valid = ends[usable]
    n = max(1, len(valid)//5)
    slope = float(np.median(valid[-n:])-np.median(valid[:n]))
    data["hemTilt"] = slope
    limit = np.linspace(np.median(valid[:n]), np.median(valid[-n:]), len(valid))
    notch = np.flatnonzero(limit-valid > .09*shape.height)
    runs = np.split(notch, np.flatnonzero(np.diff(notch)>1)+1)
    slit = max(runs, key=len)
    structure.update(asymmetricHem=abs(slope)>.08*shape.height,
                     slitX=round(float(xs[usable][slit].mean()), 1) if len(slit) >= 3 else None,
                     pleated=True if "pleat" in label else None)


def lower_mesh(alpha, profile, waist_seam=None, *, hints=None, binding=None):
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
    if not pants and split and split < shape.row(.48) and "slit" not in ((hints or {}).get("subcategory") or "").lower():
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
    structure = details["structure"]
    label = (structure["subcategory"] or "").lower()
    if short:
        structure["family"] = "shorts"
        if "bermuda" in label:
            end_y = body["kneeLeft"][1]-28
        elif "mid-thigh" in label or "mid thigh" in label:
            end_y = (body["kneeLeft"][1]+body["thighOuterLeft"][1])/2
        elif "very short" in label:
            end_y = min(end_y, body["thighOuterLeft"][1]-35)
        structure["targetLength"] = ("bermuda" if end_y >= 1210 else "mid-thigh" if end_y >= 1070
                                     else "short" if end_y >= 970 else "very short")
    cut = "regular"
    if pants and not short:
        cut = trouser_cut(details, profile, waist_width)
        length = (structure["garmentLength"] or "").lower()
        cropped = "cropped" in (structure["subcategory"] or "").lower() or length in ("cropped", "capri")
        if cropped:
            end_y = body["calfLeft"][1] + 80
        elif length in ("ankle length", "ankle"):
            end_y = body["ankleLeft"][1]
        elif cut == "wide":
            # A late split can result from touching wide inseams.
            end_y = max(end_y, body["ankleLeft"][1] + 35)
        structure.update(legSilhouette=cut, targetLength="cropped" if cropped else "full")
    if waist_seam is None:
        waist_y = {"high": body["waistCenter"][1], "low": body["hipLeft"][1]-36,
                   "mid": body["navel"][1]}.get(structure["waistRise"], body["navel"][1]-14)
    if not pants:
        length = (structure["garmentLength"] or "").lower()
        if profile not in ("mini", "midi", "maxi"):
            end_y = {"mini": 1090, "knee": 1288, "midi": 1490, "maxi": 1770}.get(
                length.replace(" length", ""), waist_y + np.clip(ratio*360, 380, 1130))
        structure["targetLength"] = "mini" if end_y < 1240 else "midi" if end_y < 1660 else "maxi"
        hip_row = shape.row((812-waist_y)/(end_y-waist_y))
        scale = 341 / np.ptp(shape.span(hip_row)[:, 0])
        details["measurements"]["hipWidth"] = float(np.ptp(shape.span(hip_row)[:, 0]))
        skirt_shape(shape, structure, details["measurements"], label)
    structure.update(targetWaistY=round(float(waist_y)), targetHemY=round(float(end_y)))
    _, compliance = drape((hints or {}).get("fabric"))
    allowance = ease_profile((hints or {}).get("fit") or cut)["ease"]
    if pants and not short:
        crotch_y += np.clip((allowance["thigh"]-.08)*110, -4, 19)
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

    hip_y = max(body["pelvisCenter"][1]-31, waist_y+.62*(crotch_y-waist_y)) if pants else 812
    if waist_seam is None:
        binding_rows, sides, start = front_rails(shape, waist_y, hip_row, scale, pad, binding)
        rows.extend(binding_rows)
        src["waistband"] = pair(*sides, start)
        dst["waistband"] = pair(*(torso_extent(waist_y+9)+[-3, 3]), waist_y+9)
        details["measurements"].update(waistbandWidth=float(np.ptp(sides)), bindingDepth=binding)
        for marks, index in ((src, 0), (dst, 1)):
            marks["bandBase"] = rows[-1][index][[1, -2]]
        # Keep the pelvis from becoming a straight triangle below the belt.
        level = max(body["upperHipLeft"][1], rows[-1][1][:, 1].max()+.40*(hip_y-rows[-1][1][:, 1].max()))
        sy = round(np.interp(level, [rows[-1][1][:, 1].mean(), hip_y], [rows[-1][0][:, 1].mean(), hip_row]))
        if sy > rows[-1][0][:, 1].max()+3 and hip_row-sy > 3 and level < hip_y-6:
            band("upperHip", sy, level, np.ptp(torso_extent(level))*(1+.57*allowance["hips"])+4)
    else:
        rows.append(waist_seam)
        src["waistband"], dst["waistband"] = (points[[1, -2]] for points in waist_seam)
    hip_width = np.ptp(torso_extent(hip_y))*(1+allowance["hips"]*(1-compliance))
    band("hip", hip_row, hip_y, hip_width)
    if pants:
        if short:
            # Follow angled cuffs past the outer leg edge without dragging
            # the narrowing last rows all the way out to the hips.
            # On rolled shorts the widest point can precede the split.
            # Each side follows its own outer corner, easing toward its thigh.
            band_pixels = shape.solid[hip_row:]
            xs = np.flatnonzero(band_pixels.any(axis=0))
            centre = body["pelvisCenter"][0]
            gap = leg_gap(shape, split)
            mid = gap.mean() if gap is not None else shape.center
            outer = np.array([xs[0]-.5, xs[-1]+.5])
            source = np.r_[np.linspace(outer[0], mid, 3), np.linspace(mid, outer[-1], 3)[1:]]
            corner = np.array([hip_row+np.flatnonzero(band_pixels[:, edge])[0] for edge in xs[[0, -1]]])
            tilt = np.clip((split-corner)*scale*.56, 0, 32)
            for key, y, ty in (("crotch", split, crotch_y), ("hem", shape.y1+3, end_y+4)):
                legs = np.array([extent("leg"+side, ty) for side in ("Left", "Right")])
                widths = np.maximum(np.ptp(legs, axis=1)+9, abs(outer-mid)*scale*.93)
                widths = np.minimum(widths, np.ptp(legs, axis=1)*(1+allowance["thigh"])+10)
                if abs(outer.mean()-mid) < .01*np.ptp(outer):
                    widths[:] = widths.max()
                target = np.r_[np.linspace(centre-widths[0], centre, 3), np.linspace(centre, centre+widths[1], 3)[1:]]
                station(key, y, ty, source, target)
                rows[-1][1][:, 1] += np.pad([tilt[0], tilt[0]*.5, 0, tilt[1]*.5, tilt[1]], 1, mode="edge")
            for marks, index in ((src, 0), (dst, 1)):
                # Landmarks belong to actual cloth, not padded raster vertices.
                opening = rows[-1][index][[2, 4]].copy()
                opening[:, 1] -= 4 if index else 3
                marks["openings"] = opening
                marks["hem"][:, 1] -= 4 if index else 3
            return replace(rail_mesh(rows, src, dst, float(scale), "lower"), lower=details)
        else:
            band("crotch", split, crotch_y, np.ptp(torso_extent(crotch_y))*(1+.65*allowance["hips"])+4)
        sections = ([], [])
        fractions = [.08, .17, .28, .46, .55, .65, .74, .82, .91, .96]
        target_legs = []
        for f in fractions:
            y = round(split + (shape.y1 - split) * f)
            ty = crotch_y + (end_y - crotch_y) * f
            if waist_seam is None:
                knee = body["kneeLeft"][1]
                ty = np.interp(f, [0, .46, 1], [crotch_y, knee, end_y])
            edges, gap, centre, widths, clearance = leg_widths(shape, y, ty, scale, cut)
            leg_ease = np.interp(ty, [body[k+"Left"][1] for k in ("thighOuter", "knee", "ankle")],
                                 [allowance[k] for k in ("thigh", "knee", "lowerLeg")])
            # Gathered jogger cuffs narrow below the calf. Keep the
            # knee and thigh relaxed even when the cuff is very small.
            if "jogger" in label or "mom jeans" in label:
                volume = .12 if "jogger" in label else .07
                widths *= 1 + volume*np.interp(f, [.15, .60, .9], [1, .62, 0])
            # Let the photographed silhouette dominate the cut.
            widths *= 1 + .12 * max(0, leg_ease - .10)
            left, right = centre - clearance - widths[0], centre + clearance + widths[1]
            target_legs.append([round(float(n), 2) for n in (ty, left, centre-clearance, centre+clearance, right)])
            for side, direction in enumerate((-1, 1)):
                outer = edges[side]
                edge = [left, right][side]
                inner = gap[side] - direction * min(3 / scale, np.ptp(gap)/2)
                inseam = centre + direction * max(0, clearance-3)
                source = [outer + direction * pad, outer, (outer + inner) / 2, inner]
                target = [edge + direction * pad * scale, edge, (edge + inseam) / 2, inseam]
                if side == 1:
                    source.reverse()
                    target.reverse()
                sections[side].append((rail(source, y), rail(target, ty)))
            if f == .46 or f == fractions[-1]:
                key = "knee" if f == .46 else "hem"
                src[key] = pair(*edges, y)
                dst[key] = pair(left, right, ty)
        details["targetLegContours"] = target_legs
        src["openings"] = rail((edges + gap) / 2, y)
        dst["openings"] = rail([(left + centre) / 2, (right + centre) / 2], ty)
        for leg in sections:
            source, target = leg[-1]
            leg.append((rail(source[:, 0], shape.y1 + 3), rail(target[:, 0], end_y + 4)))
    else:
        for f in [.24, .57, .93]:
            y = round(hip_row + f * (shape.y1 - hip_row))
            ty = 812 + f * (end_y - 812)
            if f == .93 and structure["asymmetricHem"]:
                # The final rows only contain the low tip. Map the full
                # lower envelope to avoid stretching that tip across the skirt.
                x = np.flatnonzero(shape.solid[shape.row(.7):].any(axis=0))
                span = min(650, max(325, (x[-1]-x[0])*scale))
                cx = body["waistCenter"][0]
                station("hem", y, ty, np.linspace(x[0], x[-1], 5), np.linspace(cx-span/2, cx+span/2, 5))
                continue
            width = np.ptp(shape.span(y)[:, 0]) * scale
            if structure["skirtSilhouette"] == "flared":
                # The folds already carry volume. Limit added flare
                # where it would spread photographed pleats apart.
                width *= 1 + (.045 if structure["pleated"] else .12) * (1-compliance) * f
            elif structure["skirtSilhouette"] == "pencil":
                width = min(width, 377 - 38*f)
            band("hem" if f == .93 else None, y, ty, max(367 if ty < 1100 else 300, width))

    if pants:
        return replace(join_legs(rows, sections, src, dst, scale), lower=details)
    source, target = rows[-1]
    rows.append((rail(source[:, 0], shape.y1 + 3), rail(target[:, 0], end_y + 4)))
    return replace(rail_mesh(rows, src, dst, float(scale), "lower"), lower=details)
