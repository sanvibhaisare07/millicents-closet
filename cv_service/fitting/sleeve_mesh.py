"""Build a shared-seam torso and two independently articulated sleeve panels."""
import numpy as np

from .construction import drape, ease_profile
from .calibration import AVATAR, body_landmarks, direction as arm_direction, extent as body_span
from .mesh import Mesh, pair, project_node
from .profiles import FitError
from .proportions import Proportions, torso_extent
from .sleeves import Sleeve, SleevedShape


def unit(vector: np.ndarray) -> np.ndarray:
    return vector / np.linalg.norm(vector)


def hanging_sleeve(sleeve, root, side, scale, body):
    """Alternate for a folded-in dropped seam with a short remaining sleeve.
    Keep the small first seam triangle intact, then spread the bend over
    the remaining photographed rows instead of stretching a single panel.
    """
    original = sleeve.sections[0]
    first = sleeve.sections[1]
    if abs(first[0, 1] - first[1, 1]) > 1 or np.linalg.norm(first[1]-original[1]) > .16*np.linalg.norm(original[0]-original[1]):
        return None
    cuff = sleeve.sections[-1]
    span = cuff[:, 1].mean()-first[:, 1].mean()
    if span <= 0:
        return None
    name = "Left" if side < 0 else "Right"
    elbow = body["elbow"+name]
    wrist = body["wrist"+name]
    joint = root[1] + (first[1]-original[1])*scale
    first_width = max(84, abs(first[0, 0]-first[1, 0])*scale)
    start = np.array([joint + [side*first_width, 0], joint])
    top = start.mean(axis=0)
    end = min(wrist[1]-5, top[1]+span*scale*3.16)
    rows = [root, start]
    for section in sleeve.sections[2:]:
        f = (section[:, 1].mean()-first[:, 1].mean())/span
        y = top[1]+f*(end-top[1])
        x = np.interp(y, [top[1], elbow[1], wrist[1]], [top[0], elbow[0]+side*11, wrist[0]])
        dx = side*max(abs(section[0, 0]-section[1, 0])*scale, 84-12*f)*.5
        dy = f*3
        rows.append(np.array([[x+dx, y+dy], [x-dx, y-dy]]))
    return rows


def target_sleeve(sleeve: Sleeve, root: np.ndarray, side: int, scale: float, body: dict,
                  garment_top: float, torso_width: float, *, keep_first_section: bool = False, drop=0., volume=1., gathered=False) -> list[np.ndarray]:
    name = "Left" if side < 0 else "Right"
    origin = root.mean(axis=0)
    elbow = np.array(body[f"elbow{name}"])
    wrist = np.array(body[f"wrist{name}"])
    if sleeve.short:
        shoulder, pit = root
        axis = unit(shoulder - pit)
        normal = side * np.array((-axis[1], axis[0]))
        sector = float(np.clip(sleeve.stations[-1] + .38, 1.32, 2.19))
        # Guide a small fitted cuff toward the upper arm normal. Retain
        # greater sweep and width for loose and gathered sleeves.
        arm = np.array([body[f"upperArmOuter{name}"], body[f"upperArmInner{name}"]])
        direction = unit(arm.mean(axis=0) - shoulder)
        outward = side * np.array([direction[1], -direction[0]])
        angle_to_arm = np.arccos(np.clip(axis @ outward, -1, 1))
        fitted = np.interp(sleeve.length * scale, [65, 102], [.76, 0])
        if gathered:
            fitted = 1.
        sector += fitted * (angle_to_arm - sector)
        # Keep some of the source cuff slope at a dropped seam. A tight
        # cap needs more rotation than a broad sleeve near the elbow.
        sector -= drop * .075
        root_radius = np.linalg.norm(shoulder - pit)
        cuff_width = float(np.clip(sleeve.length * scale, 54, 104 + 9*drop))*volume
        if gathered:
            cuff_width = min(cuff_width, np.linalg.norm(arm[0]-arm[1])*volume)
        source_root = np.linalg.norm(sleeve.sections[0][0] - sleeve.sections[0][1])
        sections = [root]
        for source, station in zip(sleeve.sections[1:], sleeve.stations[1:]):
            progress = station / sleeve.stations[-1]
            angle = progress * sector
            blend = progress * progress * (3 - 2 * progress)
            relative_scale = (1 - blend) * root_radius / source_root + blend * cuff_width / sleeve.length
            radius = np.linalg.norm(source[0] - source[1]) * relative_scale
            if gathered:
                # Preserve the curved cap but converge on the narrower
                # cuff earlier so the gathered edge wraps the upper arm.
                radius = min(radius, (1-blend)*root_radius + blend*cuff_width)
            outer = pit + radius * (np.cos(angle) * axis + np.sin(angle) * normal)
            sections.append(np.array((outer, pit)))
        return sections
    # The first turn seats the cloth around the upper arm, then the elbow and wrist guide it.
    arm = np.array((origin, origin + (side * 24, 43), (elbow[0] + side * 9, elbow[1] - 95), elbow, wrist))
    lengths = np.r_[0, np.cumsum(np.linalg.norm(np.diff(arm, axis=0), axis=1))]
    reach = max(sleeve.length, sleeve.cuff[:, 1].mean() - garment_top) / torso_width
    cuff_distance = float(np.interp(reach, [.70, 1.22], [.54 * lengths[-1], lengths[-1] - 12]))
    extent = min(lengths[-1] - 4, cuff_distance + 11)
    stations = sleeve.stations / sleeve.stations[-1] * extent
    bend_start = max(63, stations[1] + 8) if keep_first_section else 63
    initial = unit(root[0] - root[1])
    source_root = sleeve.sections[0]
    source_axis = unit(source_root[0] - source_root[1])
    source_basis = np.array((source_axis, (-source_axis[1], source_axis[0])))
    target_basis = np.array((initial, (-initial[1], initial[0])))
    rest_scale = np.linalg.norm(root[0] - root[1]) / np.linalg.norm(source_root[0] - source_root[1])
    sections = [root]
    for section, station in zip(sleeve.sections[1:], stations[1:]):
        centre = np.array([np.interp(station, lengths, arm[:, k]) for k in range(2)])
        before = np.array([np.interp(station - 23, lengths, arm[:, k]) for k in range(2)])
        after = np.array([np.interp(station + 23, lengths, arm[:, k]) for k in range(2)])
        guided = arm_direction("arm"+name, centre[1])
        tangent = unit(.78*unit(after-before)+.22*guided)
        perpendicular = np.array((tangent[1], -tangent[0])) * side
        turn = min(1.0, station / 113) ** .80
        normal = unit((1 - turn) * initial + turn * perpendicular)
        width = np.linalg.norm(section[0] - section[1]) * scale
        minimum = np.interp(centre[1], [455, elbow[1], wrist[1]], [57, 46, 34])
        minimum = max(minimum, np.ptp(body_span("arm"+name, centre[1]))+3)
        width = max(width*volume, minimum)
        bent = np.array((centre + normal * width / 2, centre - normal * width / 2))
        rest = origin + (section - source_root.mean(axis=0)) @ source_basis.T @ target_basis * rest_scale
        blend = np.clip((station - bend_start) / 147, 0, 1)
        blend = blend * blend * (3 - 2 * blend)
        sections.append(rest * (1 - blend) + bent * blend)
    return sections


def build_sleeved_mesh(shape: SleevedShape, plan: Proportions, *, off_shoulder: bool = False) -> Mesh:
    source = shape.rows
    body = body_landmarks()
    bust_width = np.diff(source["bust"][:, 0])[0]
    waist_width = np.diff(source["waist"][:, 0])[0]
    fit = str(plan.structure["fit"]).lower()
    _, compliance = drape(plan.structure["fabricAppearance"])
    allowance = ease_profile(fit)["ease"]
    ease = 1 + allowance["bust"] + np.clip((waist_width / bust_width - .96) * .25, -.025, .035)
    bust_left, bust_y = body["bustLeft"]
    bust_right = body["bustRight"][0]
    centre = (bust_left + bust_right) / 2
    scale = (bust_right - bust_left) * ease / bust_width
    target_shoulder = np.array([body["shoulderLeft"], body["shoulderRight"]])
    target_armpit = np.array([body["armpitLeft"], body["armpitRight"]])
    _, top, _, bottom = shape.bounds
    if off_shoulder:
        # A foldover yoke rests across both upper arms. Its depth comes
        # from the front panel above the observed lower sleeve corners.
        target_shoulder[:, 1] = body["shoulderEdgeLeft"][1] - 10
        target_shoulder[:, 0] += np.array([-1, 1])*26
        depth = (source["armpit"][:, 1]-source["shoulder"][:, 1])*scale
        target_armpit[:, 1] = np.clip(target_shoulder[:, 1]+depth*.74,
                                       body["armpitLeft"][1]+16, body["underbust"][1]-8)
        target_armpit[:, 0] += np.array([-1, 1])*10
    elif all(sleeve.short for sleeve in shape.sleeves):
        target_shoulder = np.array(AVATAR["teeShoulderSeamsPixels"], dtype=float)
        relaxed = plan.dropped
        # A dropped sleeve turns down farther out on the rounded shoulder.
        # Move the shared seam with it so the sleeve still covers the joint.
        edges = np.array([body["shoulderEdgeLeft"][0], body["shoulderEdgeRight"][0]])
        target_shoulder[:, 0] += .85 * relaxed * (edges - target_shoulder[:, 0])
        target_shoulder[:, 1] += 19*relaxed
        scale *= 1 + .15 * relaxed
        target_armpit[:, 0] += np.array([-1, 1]) * (6 + 28 * relaxed)
        shoulder_y = target_shoulder[:, 1].mean()
        bust_y = shoulder_y + (source["bust"][0, 1] - top) * scale
        # A low sleeve join is a seam station, not the anatomical bust.
        # Leave room below it even on a short, boxy cut.
        remaining = (plan.edge - source["bust"][0, 1]) * scale
        # Keep the measured side seam and stripes near their natural
        # scale. Distribute surplus stretch over the taller chest panel.
        expected = plan.target-remaining
        bust_y += relaxed * .78 * (expected-bust_y)
        # Balance vertical strain above and below a low join. Leaving
        # the whole height error in the yoke elongates prints and cuffs.
        natural = target_shoulder[:, 1].mean() + (source["bust"][0, 1] - source["shoulder"][:, 1].mean())*scale
        stiffness = .75 if plan.structure["construction"] == "structured" else .45-compliance
        bust_y -= min(.16*remaining, max(0, bust_y-natural)*stiffness)*relaxed
        bust_y = min(bust_y, plan.target - .78 * remaining)
        # Retain the measured seam-to-bust interval even on very low armholes.
        gap = (source["bust"][0, 1] - source["armpit"][:, 1]) * scale
        target_armpit[:, 1] = np.maximum(target_armpit[:, 1], bust_y - gap)
        # On a shallow seam, bound lateral shear relative to the available depth.
        seam_x = centre + (source["armpit"][:, 0] - source["bust"][:, 0].mean()) * scale
        target_armpit[:, 0] = np.clip(target_armpit[:, 0], seam_x - gap, seam_x + gap)
        bust_y = max(bust_y, target_armpit[:, 1].max() + 11)
    if not off_shoulder:
        # A low shoulder station can sit halfway down a gathered sleeve.
        # Seat that seam towards the outer deltoid, not the inner shoulder.
        depth = (source["shoulder"][:, 1].mean() - top) / bust_width
        short = all(sleeve.short for sleeve in shape.sleeves)
        drop = np.interp(depth, [.25, .36] if short else [.12, .23], [0., 1.])
        edges = np.array([body["shoulderEdgeLeft"][0], body["shoulderEdgeRight"][0]])
        target_shoulder[:, 0] += .78 * drop * (edges - target_shoulder[:, 0])
        target_shoulder[:, 1] += (16 if short else -9) * drop
        if not short and all(abs(s.sections[1][0, 1]-s.sections[1][1, 1]) < 1 for s in shape.sleeves):
            target_shoulder[:, 0] += .82*(edges-target_shoulder[:, 0])
            target_shoulder[:, 1] += 16
            # A dropped seam consumes more of the shoulder-to-elbow span.
            pit_depth = (source["armpit"][:, 1].mean()-top)*scale
            target_armpit[:, 1] = np.clip(target_shoulder[:, 1]+pit_depth*.82,
                                          target_armpit[:, 1], body["underbust"][1]-10)
            target_armpit[:, 0] += np.array([-5., 5.])
    # Different widths and hem positions continue to come from the photographed torso.
    bust_source_y = source["bust"][0, 1]
    bust_y = max(bust_y, target_armpit[:, 1].max() + 11)
    vertical = (plan.target - bust_y) / (plan.edge - bust_source_y)
    if vertical <= 0:
        raise FitError("The measured hem is above the sleeve seam. Check the length or spread the sleeves.")
    torso_target = {"shoulder": target_shoulder, "armpit": target_armpit}
    for key in ("bust", "waist", "hem"):
        section = source[key]
        width = np.diff(section[:, 0])[0] * scale
        offset = np.clip((section[:, 0].mean() - source["bust"][:, 0].mean()) * scale, -15, 15)
        y = bust_y + (section[0, 1] - bust_source_y) * vertical
        if key == "waist" and fit in ("fitted", "tight", "slim fit", "bodycon"):
            width = max(np.ptp(torso_extent(y))+6, width*.95)
        elif key == "hem" and plan.dropped:
            width *= 1+.012*plan.dropped
        if y > body["waistCenter"][1]:
            width = max(width, np.ptp(torso_extent(y)) + 6 + 2 * abs(offset))
        torso_target[key] = pair(centre + offset - width / 2, centre + offset + width / 2, y)
    pad = max(3, .035 * (bottom - top))
    cap_source = pair(*source["shoulder"][:, 0], top - pad)
    cap_y = target_shoulder[:, 1].mean() - (source["shoulder"][:, 1].mean() - top + pad) * scale
    minimum_top = 303+14*plan.dropped if all(s.short for s in shape.sleeves) else 315
    neck = str(plan.structure.get("neckline") or "").lower()
    if "high" in neck or "turtle" in neck:
        minimum_top = body["neckLeft"][1]-5
    elif "boat" in neck or "square" in neck:
        minimum_top = body["neckBase"][1]-15
    cap_target = pair(*target_shoulder[:, 0], cap_y if off_shoulder else max(minimum_top, cap_y))
    sample_end = bottom + shape.trim_depth + pad
    bottom_source = pair(*source["hem"][:, 0], sample_end)
    bottom_target = pair(*torso_target["hem"][:, 0], bust_y + (sample_end - bust_source_y) * vertical)
    src = []
    dst = []
    triangles = []
    region_lengths = []

    def panel(before, choices, columns: int, *, fan: bool = False):
        start = len(src)
        for a in before:
            src.extend(np.linspace(a[0], a[1], columns))
        def orient(triangle: tuple[int, int, int]) -> tuple[int, int, int]:
            p, q, r = (src[i] for i in triangle)
            u, v = q - p, r - p
            return triangle if u[0] * v[1] - u[1] * v[0] > 0 else (triangle[0], triangle[2], triangle[1])

        def distortion(patch: list[tuple[int, int, int]], target: list[np.ndarray]) -> float:
            worst = 0.0
            for p, q, r in patch:
                a = np.array((src[q] - src[p], src[r] - src[p])).T
                b = np.array((target[q - start] - target[p - start], target[r - start] - target[p - start])).T
                if min(np.linalg.det(a), np.linalg.det(b)) < 1:
                    return float("inf")
                largest, smallest = np.linalg.svd(b @ np.linalg.inv(a), compute_uv=False)
                worst = max(worst, largest / (4.2 * smallest), largest / (3.6 * scale), .25 * scale / smallest)
            return worst

        patches = []
        for row in range(len(before) - 1):
            for column in range(columns - 1):
                a = start + row * columns + column
                first = [orient((a, a + 1, a + columns))]
                options = [first]
                if not fan:
                    first.append(orient((a + 1, a + columns + 1, a + columns)))
                    options.append([orient((a, a + 1, a + columns + 1)), orient((a, a + columns + 1, a + columns))])
                patches.append(options)

        best = None
        for after in choices:
            target = [point for section in after for point in np.linspace(section[0], section[1], columns)]
            # The side seams may slope differently. Level the inner
            # stations only, keeping neckline binding and sleeve joins fixed.
            if columns == 5 and "chestSupportPixels" in plan.structure:
                for column in (1, 2, 3):
                    target[2*columns+column][1] = body["bustCenter"][1]
            winners = [min(((distortion(option, target), option) for option in options), key=lambda x: x[0])
                       for options in patches]
            score = max(item[0] for item in winners)
            if best is None or score < best[0]:
                best = score, target, [tri for _, patch in winners for tri in patch], after
        _, target, chosen, after = best
        dst.extend(target)
        triangles.extend(chosen)
        region_lengths.append(len(chosen))
        return after

    # Draw sleeves first so the torso remains in front where a relaxed silhouette overlaps an arm.
    cuffs_source, cuffs_target = [], []
    for index, side in enumerate((-1, 1)):
        sleeve = shape.sleeves[index]
        upper = np.array((target_shoulder[index], target_armpit[index]))
        style = str(plan.structure["sleeveType"]).lower()
        volume = 1.06 if any(word in style for word in ("puff", "bell", "balloon")) else 1.
        volume *= 1 + .12*(allowance["upperArm"]-.14) - .13*compliance
        chosen = [target_sleeve(sleeve, upper, side, scale, body, top, bust_width,
                                drop=plan.dropped, volume=volume, gathered=plan.structure.get("gatheredCap", False))]
        if not sleeve.short:
            chosen.append(target_sleeve(sleeve, upper, side, scale, body, top, bust_width, keep_first_section=True, volume=volume))
            hanging = hanging_sleeve(sleeve, upper, side, scale, body)
            if hanging is not None:
                chosen.append(hanging)
        targets = panel(sleeve.sections, chosen, 2, fan=sleeve.short)
        cuffs_source.append(sleeve.cuff.mean(axis=0))
        cuffs_target.append(targets[-1 if sleeve.short else -2].mean(axis=0))

    before = [cap_source, *source.values(), bottom_source]
    after = [cap_target, *torso_target.values(), bottom_target]
    if not off_shoulder and plan.dropped > .45 and all(s.short for s in shape.sleeves):
        # Split the yoke at the anatomical bust. The side vertices stay
        # exactly on the two shared sleeve edges. Preserve horizontal
        # features by distributing the vertical load across the entire row.
        start, end = target_shoulder[:, 1].mean(), target_armpit[:, 1].mean()
        chest = body["bustCenter"][1]
        if start+25 < chest < end-25:
            t = (chest-start)/(end-start)
            row = source["shoulder"] + t*(source["armpit"]-source["shoulder"])
            fitted_row = target_shoulder + t*(target_armpit-target_shoulder)
            before.insert(2, row)
            after.insert(2, fitted_row)
            plan.structure["chestSupportPixels"] = fitted_row.round(2).tolist()
            # Relax the width below the attachment towards a vertical hang.
            # Keep the photographed slope for shaping, flares and side ties.
            straight = str(plan.structure["silhouette"]).lower() in ("straight", "boxy")
            if straight and not plan.structure["asymmetricHem"]:
                for key in ("bust", "waist", "hem"):
                    section = torso_target[key]
                    rest = target_armpit[:, 0]+(source[key][:, 0]-source["armpit"][:, 0])*scale
                    section[:, 0] += .48*plan.dropped*(rest-section[:, 0])
    panel(before, [after], 5)
    src, dst = np.array(src), np.array(dst)
    original = {**source, "sleeve": np.array(cuffs_source)}
    fitted = {**torso_target, "sleeve": np.array(cuffs_target)}
    if shape.neckline is not None:
        try:
            neckline = np.array([project_node(point, src, dst, triangles) for point in shape.neckline])
        except FitError:
            neckline = None
        if neckline is not None:
            original["neckline"] = shape.neckline
            fitted["neckline"] = neckline
    return Mesh(src, dst, triangles, original, fitted, scale, tuple(region_lengths), proportions=plan)
