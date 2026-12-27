"""Inverse piecewise-affine sampling on a landmark-controlled triangular mesh."""
from dataclasses import dataclass

import numpy as np
from PIL import Image, ImageDraw

from .calibration import AVATAR, AVATAR_SIZE, body_landmarks
from .landmarks import Shape
from .construction import drape, ease_profile
from .profiles import FitError, PROFILES
from .proportions import Proportions, torso_extent


@dataclass(frozen=True)
class Mesh:
    source: np.ndarray
    target: np.ndarray
    triangles: list[tuple[int, int, int]]
    source_landmarks: dict[str, np.ndarray]
    target_landmarks: dict[str, np.ndarray]
    scale: float
    region_lengths: tuple[int, ...] = ()
    coverage: str = "upper"
    proportions: Proportions | None = None
    lower: dict | None = None
    panel_kind: str | None = None


def pair(left: float, right: float, y: float) -> np.ndarray:
    return np.array(((left, y), (right, y)), dtype=float)


def fit_sleeveless_contour(section: np.ndarray, source: dict[str, np.ndarray], plan: Proportions) -> np.ndarray:
    y = section[:, 1].mean()
    if y < AVATAR["sleevelessTorsoOutlinePixels"][0][0]:
        return section
    left, right = torso_extent(y)
    # Hold the armhole close to the torso, then retain extra ease on wider styles.
    bust_width = np.diff(source["bust"][:, 0])[0]
    hem_width = np.diff(source["hem"][:, 0])[0]
    waist_width = np.ptp(source["waist"][:, 0])
    flare = max(0, hem_width - bust_width) * (right - left) / bust_width
    straight = np.clip((min(waist_width, hem_width) / bust_width - .92) / .08, 0, 1)
    body = body_landmarks()
    ease = ease_profile(plan.structure["fit"])["ease"]
    levels = [body[key][1] for key in ("bustCenter", "underbust", "waistCenter", "upperHipLeft")]
    local = np.interp(y, levels, [ease[key] for key in ("bust", "underbust", "waist", "hips")])
    # The garment has thickness at the waistband, even for a fitted tank.
    contact = np.interp(y, levels, [2, 2, 5, 6])
    extra = np.interp(y, levels, [0, 0, .25, 1])*(.5*flare + 18*straight)
    limit = max(contact, min(np.interp(y, levels, [3, 3, 5, 6]), .5*(right-left)*local))+extra
    if y >= levels[1]:
        return pair(np.clip(section[0, 0], left-limit, left-contact),
                    np.clip(section[1, 0], right+contact, right+limit), y)
    return pair(max(section[0, 0], left-limit), min(section[1, 0], right+limit), y)


def row_targets(shape: Shape, profile_name: str, plan: Proportions) -> tuple[dict, float, float]:
    profile = PROFILES[profile_name]
    body = body_landmarks()
    rows = shape.landmarks
    bust_left, bust_y = body["bustLeft"]
    bust_right = body["bustRight"][0]
    bust_width = bust_right - bust_left
    scale = bust_width * profile.ease / np.diff(rows["bust"][:, 0])[0]
    first = profile.required[0]
    first_y = rows[first][:, 1].mean()
    source_bust_y = rows["bust"][:, 1].mean()
    vertical = (plan.target - bust_y) / (plan.edge - source_bust_y)
    first_target = np.array([body[name] for name in profile.upper_target])
    _, source_top, _, _ = shape.bounds
    fit_camisole = profile_name == "camisole" and bool(shape.contour)
    if profile_name == "strapless":
        visible_top = body["armpitLeft"][1] - (50 if plan.structure["construction"] == "structured" else 43)
    elif profile_name == "tee":
        visible_top = body["neckCenter"][1] - 8
    elif fit_camisole:
        visible_top = first_target[:, 1].mean() - 22
    else:
        visible_top = first_target[:, 1].mean() - (15 if shape.contour else 9)
    upper_y = visible_top + (first_y - source_top) / (source_bust_y - source_top) * (bust_y - visible_top)
    centre = (bust_left + bust_right) / 2
    targets = {}
    for name in profile.required:
        section = rows[name]
        y = section[:, 1].mean()
        width = np.diff(section[:, 0])[0] * scale
        if y < source_bust_y:
            progress = (y - first_y) / (source_bust_y - first_y)
            target_y = upper_y + progress * (bust_y - upper_y)
            if fit_camisole and name == "neckline":
                # Keep the cowl above the base layer while limiting vertical compression.
                neckline_limit = max(AVATAR["camisoleNecklineLimitY"], upper_y + (y - first_y) * scale * .60)
                target_y = min(target_y, neckline_limit)
            if name == first and profile_name != "strapless":
                reference = np.diff(first_target[:, 0])[0]
                width = (.78 * reference + .22 * width) if profile_name == "tee" else reference
                centre_x = first_target[:, 0].mean()
                targets[name] = pair(centre_x - width / 2, centre_x + width / 2, target_y)
                continue
            if name == "sleeve":
                reference = body["sleeveOuterRight"][0] - body["sleeveOuterLeft"][0]
                width = .64 * reference + .36 * width
            elif name == "armpit":
                reference = body["armpitRight"][0] - body["armpitLeft"][0]
                width = .70 * reference + .30 * width
        else:
            target_y = bust_y + (y - source_bust_y) * vertical
            body_left, body_right = torso_extent(target_y)
            blend = profile.body_blend*(1+drape(plan.structure["fabricAppearance"])[1])
            if plan.structure["construction"] in ("structured", "flared"):
                blend *= .3
            width = width * (1 - blend) + (body_right - body_left) * profile.ease * blend
            if plan.structure["hemShape"] == "asymmetric" and (
                    name == "hem" or (profile_name == "strapless" and y > source_bust_y)):
                # Below the bust a diagonal cut progressively loses one
                # side. Keep the bust axis fixed through *all* those rows.
                # Recentering the remaining cloth displaces the front hem.
                targets[name] = pair(*(centre + (section[:, 0] - rows["bust"][:, 0].mean()) * scale), target_y)
                continue
            if target_y >= body["waistCenter"][1]:
                width = max(width, body_right - body_left + 4)
        offset = float(np.clip((section[:, 0].mean() - rows["bust"][:, 0].mean()) * scale, -14, 14))
        targets[name] = pair(centre + offset - width / 2, centre + offset + width / 2, target_y)
    return targets, scale, visible_top


def build_mesh(shape: Shape, profile_name: str, plan: Proportions) -> Mesh:
    profile = PROFILES[profile_name]
    required = profile.required
    targets, scale, visible_top = row_targets(shape, profile_name, plan)
    sources = [shape.landmarks[name] for name in required]
    destinations = [targets[name] for name in required]
    x0, y0, x1, y1 = shape.bounds
    vertical_pad = max(4, (y1 - y0) * .045)
    end_rows = (y0 - vertical_pad, y1 + vertical_pad)
    for at, edge, adjacent, end_y in ((0, 0, 1, end_rows[0]), (len(sources) + 1, -1, -2, end_rows[1])):
        source_y = sources[edge][:, 1].mean()
        slope = ((destinations[edge][:, 1] - destinations[adjacent][:, 1]).mean() /
                 (source_y - sources[adjacent][:, 1].mean()))
        if at == 0 and profile_name == "camisole" and shape.contour:
            slope = (destinations[edge][:, 1].mean() - visible_top) / (source_y - y0)
        source_cap = pair(*sources[edge][:, 0], end_y)
        target_y = destinations[edge][:, 1].mean() + (end_y - source_y) * slope
        target_cap = pair(*destinations[edge][:, 0], target_y)
        sources.insert(at, source_cap)
        destinations.insert(at, target_cap)

    if shape.contour:
        source_y = [section[0, 1] for section in sources]
        target_rows = np.array(destinations)
        for contour in shape.contour:
            y = contour[0, 1]
            left = np.interp(y, source_y, target_rows[:, 0, 0])
            right = np.interp(y, source_y, target_rows[:, 1, 0])
            target_y = np.interp(y, source_y, target_rows[:, 0, 1])
            sources.append(contour)
            destinations.append(pair(left, right, target_y))
        fitted_rows = [fit_sleeveless_contour(section, shape.landmarks, plan) for section in destinations]
        for index, name in enumerate(required, start=1):
            targets[name] = fitted_rows[index]
        sources, destinations = zip(*sorted(zip(sources, fitted_rows), key=lambda row: row[0][0, 1]))

    pointed = False
    if shape.contour:
        # A V hem or two vest points rapidly narrow at the final rows.
        # Follow the last full side seams with the mesh, leaving the
        # actual alpha to describe the tips instead of widening them.
        last_full = sources[-3]
        if np.ptp(sources[-2][:, 0]) < .80*np.ptp(last_full[:, 0]):
            pointed = True
            sources = list(sources)
            for index in (-2, -1):
                sources[index] = pair(*last_full[:, 0], sources[index][0, 1])

    def expand(section: np.ndarray, padding: float) -> list[np.ndarray]:
        left, right = section
        return [left - (padding, 0), left, section.mean(axis=0), right, right + (padding, 0)]

    pad = .43 * (x1 - x0) + 4
    source = np.array([node for section in sources for node in expand(section, pad)])
    target = np.array([node for section in destinations for node in expand(section, pad * scale)])
    triangles = []
    for row in range(len(sources) - 1):
        for column in range(4):
            a = row * 5 + column
            triangles.extend(((a, a + 1, a + 5), (a + 1, a + 6, a + 5)))
    for name in profile.optional + (("hem",) if pointed else ()):
        if name in shape.landmarks:
            targets[name] = np.array([project_node(node, source, target, triangles) for node in shape.landmarks[name]])
    return Mesh(source, target, triangles, shape.landmarks, targets, scale, proportions=plan)


def project_node(node: np.ndarray, source: np.ndarray, target: np.ndarray, triangles: list) -> np.ndarray:
    for triangle in triangles:
        src, dst = source[list(triangle)], target[list(triangle)]
        source_basis = (src[1:] - src[0]).T
        if np.linalg.det(source_basis) <= 0:
            continue
        weights = np.linalg.solve(source_basis, node - src[0])
        if weights.min() >= -1e-7 and weights.sum() <= 1 + 1e-7:
            return dst[0] + weights @ (dst[1:] - dst[0])
    raise FitError("A detail landmark lies outside the fitting mesh.")


def bilinear(pixels: np.ndarray, xy: np.ndarray) -> np.ndarray:
    height, width = pixels.shape[:2]
    x, y = xy.T
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    dx, dy = x - x0, y - y0
    samples = np.zeros((len(x), pixels.shape[2]), dtype=np.float32)
    for shift_x, shift_y, weight in ((0, 0, (1 - dx) * (1 - dy)), (1, 0, dx * (1 - dy)),
                                      (0, 1, (1 - dx) * dy), (1, 1, dx * dy)):
        sx, sy = x0 + shift_x, y0 + shift_y
        valid = (sx >= 0) & (sx < width) & (sy >= 0) & (sy < height)
        samples[valid] += pixels[sy[valid], sx[valid]] * weight[valid, None]
    return samples


def fitting_image(cutout: Image.Image, mesh: Mesh, *, interior=None, projected=None) -> tuple[Image.Image, dict]:
    width, height = AVATAR_SIZE
    coverage = {}
    if mesh.panel_kind or mesh.region_lengths or mesh.coverage != "upper":
        sampled = Image.new("1", cutout.size)
        draw = ImageDraw.Draw(sampled)
        for triangle in mesh.triangles:
            draw.polygon([tuple(mesh.source[i]) for i in triangle], fill=1)
        visible = np.asarray(cutout.getchannel("A")) >= 128
        retained = np.count_nonzero(visible & np.asarray(sampled)) / max(1, np.count_nonzero(visible))
        if retained < .96:
            raise FitError("The mesh could not retain enough of the garment outline.")
        coverage["sourceCoverage"] = round(float(retained), 4)
    rgba = np.asarray(cutout, dtype=np.float32) / 255
    rgba[:, :, :3] *= rgba[:, :, 3:4]
    # A fifth premultiplied coverage channel follows exactly the same
    # samples and panel order. A front panel can hide an interior cuff.
    if interior is not None and interior.getbbox():
        rgba = np.dstack((rgba, np.asarray(interior, dtype=np.float32)/255))
    output = np.zeros((height, width, rgba.shape[2]), dtype=np.float32)
    panel = np.zeros_like(output) if mesh.region_lengths else output
    panel_ends = set(np.cumsum(mesh.region_lengths))
    distortions = []
    regions = {}
    body = body_landmarks()
    for index, triangle in enumerate(mesh.triangles, start=1):
        src = mesh.source[list(triangle)]
        dst = mesh.target[list(triangle)]
        source_basis = (src[1:] - src[0]).T
        target_basis = (dst[1:] - dst[0]).T
        if min(np.linalg.det(source_basis), np.linalg.det(target_basis)) < 1:
            raise FitError("The fitting mesh folded or contains overlapping rows.")
        transform = target_basis @ np.linalg.inv(source_basis)
        largest, smallest = np.linalg.svd(transform, compute_uv=False)
        distortion = largest / smallest
        if smallest < .25 * mesh.scale or largest > 3.6 * mesh.scale or distortion > 4.2:
            raise FitError("The fitting mesh would stretch a garment region too far.")
        distortions.append(float(distortion))
        y = dst[:, 1].mean()
        if mesh.coverage == "lower" or (mesh.coverage == "full" and y > body["waistCenter"][1]):
            waist = mesh.target_landmarks.get("waistband", mesh.target_landmarks.get("waist"))
            region = ("waistband" if waist is not None and y < waist[0, 1]+36 else
                      "hips" if y < body["crotch"][1] else
                      "skirt" if "crotch" not in mesh.target_landmarks else
                      "leftLeg" if dst[:, 0].mean() < body["crotch"][0] else "rightLeg")
        else:
            region = ("upper" if y < body["bustLeft"][1] else
                      "torso" if y < body["waistCenter"][1] else "lower")
            if mesh.region_lengths and index <= sum(mesh.region_lengths[:2]):
                region = "leftSleeve" if index <= mesh.region_lengths[0] else "rightSleeve"
        horizontal, vertical = np.linalg.norm(transform, axis=0) / mesh.scale
        regions.setdefault(region, []).append((horizontal, vertical, horizontal / vertical, distortion))
        x0, y0 = np.maximum(0, np.floor(dst.min(axis=0)).astype(int))
        x1, y1 = np.minimum((width - 1, height - 1), np.ceil(dst.max(axis=0)).astype(int))
        yy, xx = np.mgrid[y0:y1 + 1, x0:x1 + 1]
        xy = np.column_stack((xx.ravel(), yy.ravel()))
        weights = (xy - dst[0]) @ np.linalg.inv(target_basis).T
        inside = (weights >= -1e-8).all(axis=1) & (weights.sum(axis=1) <= 1 + 1e-8)
        source_xy = src[0] + weights[inside] @ source_basis.T
        panel[yy.ravel()[inside], xx.ravel()[inside]] = bilinear(rgba, source_xy)
        if index in panel_ends:
            output *= 1 - panel[:, :, 3:4]
            output += panel
            panel.fill(0)
    if output.shape[2] == 5:
        projected.paste(Image.fromarray(np.rint(np.clip(output[:, :, 4], 0, 1)*255).astype(np.uint8)))
        output = output[:, :, :4]
    alpha = output[:, :, 3:4]
    np.divide(output[:, :, :3], alpha, out=output[:, :, :3], where=alpha > 0)
    result = Image.fromarray(np.rint(np.clip(output, 0, 1) * 255).astype(np.uint8))
    bounds = result.getchannel("A").point(lambda value: 255 if value >= 128 else 0).getbbox()
    left, top, right, bottom = AVATAR["coveragePixels"][mesh.coverage]
    if bounds is None or bounds[0] < left or bounds[2] > right or bounds[1] < top or bounds[3] > bottom:
        raise FitError("The warped garment falls outside its calibrated body region.")
    if regions:
        coverage["regionalScale"] = {
            region: {key: [round(float(min(axis)), 3), round(float(max(axis)), 3)]
                     for key, axis in zip(("horizontal", "vertical", "aspect", "anisotropy"), zip(*values))}
            for region, values in regions.items()}
        coverage["targetSize"] = [bounds[2] - bounds[0], bounds[3] - bounds[1]]
    return result, {"maxAnisotropy": round(max(distortions), 3), "triangles": len(mesh.triangles),
                    "alphaBounds": bounds, "scale": round(float(mesh.scale), 4), **coverage}
