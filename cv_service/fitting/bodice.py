"""Shared contour grid for structured layers and one-piece garments."""
from dataclasses import replace

import numpy as np

from .calibration import body_landmarks, extent as body_extent, torso_extent
from .construction import drape, ease_profile
from .landmarks import Silhouette
from .lower import lower_mesh, split_row
from .mesh import Mesh, pair
from .panels import connected_mesh, rail, rail_mesh
from .profiles import FitError

DRESSES = {"dress", "mini-dress", "midi-dress", "maxi-dress", "jumpsuit"}
OUTER = {"outer", "coat", "open", "vest", "cropped-outer"}
BODICES = DRESSES | OUTER | {"asymmetric"}


def observed_front(alpha):
    """Require a sustained centre opening with material on both sides."""
    shape = Silhouette(alpha)
    stations = [shape.row(f) for f in np.linspace(.23, .91, 40)]
    centre = round(shape.center)
    half = max(1, round(.012*shape.width))
    rows = shape.solid[stations]
    band = rows[:, centre-half:centre+half+1]
    supported = (rows[:, :centre-half].sum(axis=1) > .12*shape.width) & (
        rows[:, centre+half:].sum(axis=1) > .12*shape.width)
    fraction = float((supported & ~band.any(axis=1)).mean())
    return "open" if fraction >= .4 else "continuous" if band.mean() > .96 else "uncertain"


def underlayer_outline(fitted, mesh):
    """Clip inner sleeves to the coat sides, keeping its front opening and hem clear."""
    if "shoulder" not in mesh.target_landmarks:
        return None
    width, height = fitted.size
    visible = np.asarray(fitted.getchannel("A")) >= 150
    left, right = [], []
    end = min(round(mesh.target_landmarks["hem"][0, 1]) - 12, round(body_landmarks()["wristLeft"][1]))
    for y in range(round(body_landmarks()["neckBase"][1]), end, 12):
        xs = np.flatnonzero(visible[y])
        if len(xs) < 2 or xs[-1] - xs[0] < 150:
            continue
        left.append([round(float(xs[0] + 6) / width, 5), round(y / height, 5)])
        right.append([round(float(xs[-1] - 6) / width, 5), round(y / height, 5)])
    if len(left) < 3:
        return None
    return [[0, 0], [1, 0], [1, right[0][1]], *right, [1, right[-1][1]], [1, 1], [0, 1],
            [0, left[-1][1]], *reversed(left), [0, left[0][1]]]


def attachment(shape, profile):
    """Distinguish a continuous bodice edge, narrow neck and single strap."""
    top = shape.span(shape.row(.08))[:, 0]
    position = (top.mean() - shape.center) / shape.width
    width = np.ptp(top) / shape.width
    if profile == "asymmetric":
        if abs(position) > .14 and width < .5:
            return "single"
        if width < .48 and abs(position) < .13:
            return "halter"
        raise FitError("The single shoulder or neck attachment is unclear.")
    if profile in DRESSES and width > .72 and shape.solid[shape.row(.05)].mean() * shape.solid.shape[1] > .70 * shape.width:
        return "bare"
    return "shoulder"


def joined_one_piece(alpha, waist_seam, top_mesh, hints):
    # Share the exact waist seam with the trouser mesh. Both parts sample
    # the same original canvas and meet on the same target row.
    lower = alpha.copy()
    lower.paste(0, (0, 0, alpha.width, int(waist_seam[0][0, 1])))
    short = str(hints.get("subcategory") or "").lower() in {"romper", "playsuit"}
    pants = lower_mesh(lower, "shorts" if short else "pants", waist_seam, hints=hints)
    joined = connected_mesh([top_mesh, pants], top_mesh.scale, "full")
    # Preserve the inseam, cuff measurements and silhouette without routing
    # an internal seam through the separate-bottom overlap logic.
    details = dict(pants.lower)
    details["legConstruction"] = details.pop("structure")
    return replace(joined, lower=details)


def paired_low_cuffs(shape):
    """Two narrow fabric runs continuing below the torso of a long-sleeved jacket."""
    # A closed front can end above both cuffs. The outer span then stays
    # wide all the way down, so the usual drop in width never happens.
    band = shape.solid[shape.row(.90):shape.row(.98)+1, shape.x0:shape.x1+1]
    quarter = round(.25 * shape.width)
    left = band[:, :quarter].mean(axis=1)
    right = band[:, -quarter:].mean(axis=1)
    centre = band[:, quarter:-quarter].mean(axis=1)
    paired = (left > .16) & (right > .16) & (centre < .04)
    torso = shape.solid[shape.row(.53):shape.row(.72), shape.x0+quarter:shape.x1-quarter]
    return paired.mean() >= .70 and torso.mean() >= .70


def stand_collar(shape):
    """A narrow, upright band of cloth above a much wider shoulder slope."""
    levels = [.03, .06, .09, .11, .18, .24]
    try:
        sections = [shape.span(shape.row(f))[:, 0] for f in levels]
    except FitError:
        return False
    widths = np.array([np.ptp(row) for row in sections]) / shape.width
    neck = widths[:4]
    return (.18 < neck.min() and neck.max() < .35 and np.ptp(neck) < .065
            and widths[4] > neck.max() * 1.55 and widths[5] > .55
            and all(abs(row.mean()-shape.center) < .045*shape.width for row in sections[:4])
            and all(shape.solid[shape.row(f), round(shape.center)] for f in levels))


def bodice_mesh(alpha, profile, hints=None):
    hints = hints or {}
    shape = Silhouette(alpha)
    # A detached speck below an otherwise complete hem must not stretch
    # the measurement canvas. Retain the original mask for sampling.
    occupied = np.flatnonzero(shape.solid.any(axis=1))
    gaps = np.flatnonzero(np.diff(occupied) > max(5, shape.height * .035))
    if gaps.size:
        edge = int(occupied[gaps[-1]])
        if edge > shape.row(.80) and shape.solid[edge + 1:].sum() <= 4:
            shape.y1 = edge
            shape.height = edge - shape.y0 + 1
    body = body_landmarks()
    ratio = shape.height / shape.width
    is_dress = profile in DRESSES
    is_outer = profile in OUTER
    if not .53 <= ratio <= 4.8 or (is_dress and ratio < .95):
        raise FitError("The full garment outline is unclear. Try a straight, front-facing photo.")
    kind = attachment(shape, profile)
    style = str(hints.get("subcategory") or "").lower()
    _, compliance = drape(hints.get("fabric"))
    ease = ease_profile(hints.get("fit"), "structured" if is_outer else "regular")["ease"]
    if is_dress and style == "strapless dress":
        kind = "bare"
    if profile == "open":
        if observed_front(alpha) != "open":
            raise FitError("The front opening is hidden. Lay the panels apart to show the layer underneath.")
    y0 = {"bare": 416, "halter": 315, "single": 348}.get(kind, 307 if is_outer else 332)
    low_cuffs = profile == "outer" and ratio >= 1.3 and paired_low_cuffs(shape)
    if is_outer:
        end_y = np.clip(305 + ratio * 590, 705, 1580)
        if low_cuffs:
            # The lowest point now measures sleeve length rather than jacket length.
            end_y = max(body["wristLeft"][1], body["wristRight"][1]) + 8
        if profile == "cropped-outer":
            end_y = min(end_y, 673)
        if profile == "vest":
            end_y = np.clip(340 + ratio * 300, 625, 825)
    elif is_dress:
        length = str(hints.get("garmentLength") or "").lower().replace("-", " ").removesuffix(" length")
        ends = {"mini": 1080, "knee": body["kneeLeft"][1], "midi": 1470,
                "ankle": body["ankleLeft"][1], "maxi": 1760, "full": 1780}
        end_y = ends.get(profile.removesuffix("-dress"), ends.get(length, np.clip(y0 + ratio * 545, 1030, 1800)))
    else:
        end_y = np.clip(y0 + ratio * 263, 548, 791)
        if hints:
            from .proportions import length_name, length_ranges
            band = length_ranges().get(length_name(hints.get("garmentLength")))
            if band and hints.get("manualLength"):
                end_y = np.clip(end_y, band[0]+5, band[1]-5)
    span = float(end_y - y0)
    scale = span / shape.height
    # A sudden decrease in the outer span locates the end of a sleeve
    # independently of whether its inner seam is touching the torso.
    widths = np.array([np.ptp(shape.span(shape.row(f))[:, 0]) for f in np.linspace(.13, .91, 79)])
    drop = int(np.argmax(widths[:-4] - widths[4:]))
    sleeves = (low_cuffs or (widths[drop] - widths[drop + 4]) > .15 * shape.width or
               (is_outer and profile != "vest" and ratio < 1.3))
    cuff = .15 + drop * .01 if not low_cuffs and widths[drop] - widths[drop + 4] > .15 * shape.width else .94
    if sleeves:
        scale = min(scale, 630 / shape.width)
    else:
        scale = min(scale, 405 / shape.width)
    centre = body["waistCenter"][0]
    waist_y = body["waistCenter"][1]
    waist_fraction = float(np.clip((waist_y - y0) / span, .18, .78))
    if profile == "jumpsuit":
        split = split_row(shape)
        if not split or split < shape.row(.31):
            raise FitError("A one-piece garment needs a visible waist and two separate legs.")
        waist_fraction = (split - shape.y0) / shape.height * .49
        span = (waist_y - y0) / waist_fraction
    waist_source = waist_fraction
    if is_dress:
        # A sustained pinch near the anatomical waist is stronger evidence
        # than total height. Avoid confusing a sleeve end for a waistband.
        samples = np.linspace(max(.09,waist_fraction-.10), min(.89,waist_fraction+.10), 21)
        spans = np.array([np.ptp(shape.span(shape.row(f))[:, 0]) for f in samples])
        narrow = np.convolve(spans, np.ones(3)/3, "valid")
        best = int(narrow.argmin())
        if 2 <= best < len(narrow)-2 and narrow[best] < .96*min(narrow[0], narrow[-1]):
            waist_source += float(np.clip(samples[best+1]-waist_fraction, -.04, .04))
    source, target, grid = {}, {}, []
    stations = {"neckline": min(.045, waist_fraction * .115), "bust": waist_fraction * .54, "waist": waist_fraction}
    if sleeves and is_outer:
        stations["shoulder"] = waist_fraction * .226
    upright = profile == "coat" and .78 <= ratio <= 1.12 and sleeves and stand_collar(shape)
    if upright and (cuff < .90 or not paired_low_cuffs(shape)):
        upright = False
    if upright:
        # The original shoulder sample can still be on the collar, which
        # stretches a high zipped neck to almost the entire shoulder span.
        stations.update(neckline=.105, shoulder=.18)
    if profile != "jumpsuit":
        if end_y > 985:
            stations["hip"] = (818 - y0) / span
        stations["hem"] = .955
    if sleeves and profile != "jumpsuit" and all(abs(cuff - f) > .045 for f in stations.values()):
        stations["cuff"] = cuff
    skirt_start = None
    if sleeves and is_dress and profile != "jumpsuit" and cuff < .7:
        # Below the cuff the apparent width drops from two sleeves plus
        # the bodice to just the skirt. Give the skirt its own seam rails.
        skirt_start = cuff + .055
        if all(abs(skirt_start - f) > .028 for f in stations.values()):
            stations["skirt"] = skirt_start
    for key, fraction in sorted(stations.items(), key=lambda item: item[1]):
        source_fraction = np.interp(fraction, [0, waist_fraction, 1], [0, waist_source, 1])
        y = shape.row(source_fraction)
        ty = y0 + fraction * span
        if key == "shoulder":
            # The photographed sleeve root sits below the collar. Map it
            # just past the shoulder joint without lowering the neckline.
            ty = body["shoulderLeft"][1] + 16 if upright else min(ty, body["shoulderLeft"][1] + 9)
        elif key == "neckline" and is_outer and sleeves:
            ty = body["neckBase"][1] if upright else min(ty, body["neckBase"][1] - 9)
        outer = shape.span(y)[:, 0]
        if np.ptp(outer) < .12 * shape.width and key != "neckline":
            raise FitError("The torso or hem is interrupted in the foreground mask.")
        has_sleeve = sleeves and fraction <= cuff + .035
        if has_sleeve:
            arm = np.array([body_extent("arm"+side, ty) for side in ("Left", "Right")])
            shoulder = body["shoulderEdgeRight"][0]-body["shoulderEdgeLeft"][0]
            reach = np.clip((ty-body["neckBase"][1])/130, 0, 1)
            bulk = ease["upperArm"]*(1.5 if "puffer" in style else 1)
            bulk *= 1-compliance
            if is_outer:
                # Include room for a base sleeve before the separate outfit allowance.
                bulk += ease_profile("relaxed")["ease"]["upperArm"]
            width = (1-reach)*shoulder*(1+ease["shoulders"]*.45) + reach*(
                arm[1, 1]-arm[0, 0]+np.ptp(arm, axis=1).sum()*bulk)
        else:
            minimum = np.interp(ty, [320, 490, 632, 815, 945, 1200], [254, 260, 198, 346, 372, 350])
            if body["bustCenter"][1] <= ty <= body["thighOuterLeft"][1]:
                region = "hips" if ty > waist_y else "waist" if key == "waist" else "bust"
                minimum = np.ptp(torso_extent(ty))*(1+ease[region])
            width = max(minimum, min(651, np.ptp(outer) * scale))
            if is_dress and style in {"bodycon dress", "fitted dress"} and key in {"bust", "waist"}:
                width = min(width, minimum*1.08)
        if is_dress and not has_sleeve and ty > waist_y:
            # Keep a single continuous waist. Only gradually release the
            # skirt below the full hip, with a floor for body coverage.
            release = np.clip((ty-body["fullHipLeft"][1])/max(1, end_y-body["fullHipLeft"][1]), 0, 1)
            if style in {"fit-and-flare dress", "a-line dress"}:
                width = min(640, width*(1+.13*(1-compliance)*release))
            elif style == "bodycon dress":
                width = min(width, np.interp(ty, [630, 815, 945, 1288, 1800], [221, 365, 386, 305, 287]))
        # The central panel follows the torso, while the lateral strips
        # preserve additional sleeve volume and the photographed opening.
        if has_sleeve and abs(fraction - cuff) <= .045:
            # Anchor at the widest part of the cuff, before the angled
            # opening starts to narrow back toward the body.
            bounds = np.array([shape.x0, shape.x1], dtype=float)
        elif key == "neckline" and (not sleeves or is_outer):
            bounds = np.array([shape.x0, shape.x1], dtype=float)
            if not sleeves:
                width = 280
                if kind == "halter":
                    neck_width = body["neckRight"][0]-body["neckLeft"][0]
                    width = np.clip(neck_width * shape.width/np.ptp(outer), 232, 338)
            else:
                bounds = shape.span(shape.row(stations["shoulder"]))[:, 0]
                width = 393
        else:
            bounds = outer
        columns = 5 if profile == "jumpsuit" else 7
        sx = np.linspace(*bounds, columns)
        tx = np.linspace(centre - width / 2, centre + width / 2, columns)
        if has_sleeve:
            # Respect sleeve separation and the posture of both forearms.
            envelope = np.interp(ty, [body["neckBase"][1], body["bustCenter"][1], waist_y,
                                      body["fullHipLeft"][1]], [135, 141, 135, 175])
            local = .5*np.ptp(torso_extent(ty))*(1+ease["torso"])
            half_body = np.clip(.7*envelope+.3*local, 127, width/2-45)
            tx[1:-1] = np.linspace(centre - half_body, centre + half_body, columns - 2)
        if skirt_start and fraction >= cuff - .045:
            core = shape.span(shape.row(max(fraction, skirt_start)))[:, 0]
            skirt_width = max(np.ptp(core) * scale, np.interp(ty, [640, 745, 830, 945, 1210],
                                                              [215, 299, 383, 387, 369]))
            allowance = .15 * shape.width
            sx[0] = min(shape.x0, core[0] - allowance)
            sx[-1] = max(shape.x1, core[1] + allowance)
            sx[1:-1] = np.linspace(*core, 5)
            tx[1:-1] = np.linspace(centre - skirt_width / 2, centre + skirt_width / 2, 5)
            extent = max(width / 2, skirt_width / 2 + 74)
            tx[0], tx[-1] = centre - extent, centre + extent
        if key != "skirt":
            # The sampled edge of the first pixel lies at -0.5. Report
            # its visible intersection, keeping the padded warp unchanged.
            visible = np.clip(outer, 0, alpha.width)
            source[key] = pair(*visible, y)
            target[key] = pair(*np.interp(visible, sx, tx), ty)
        pad = .21 * shape.width
        grid.append((rail([sx[0] - pad, *sx, sx[-1] + pad], y),
                     rail([tx[0] - pad * scale, *tx, tx[-1] + pad * scale], ty)))
    first, fitted = grid[0]
    top = body["neckLeft"][1] if upright else y0
    grid.insert(0, (rail(first[:, 0], shape.y0 - 3), rail(fitted[:, 0], top - 3 * scale)))
    if profile != "jumpsuit":
        last, fitted = grid[-1]
        grid.append((rail(last[:, 0], shape.y1 + 3), rail(fitted[:, 0], end_y + 3 * scale)))
    mesh = rail_mesh(grid, source, target, scale, "full")
    if profile == "jumpsuit":
        return joined_one_piece(alpha, grid[-1], mesh, hints)
    return mesh
