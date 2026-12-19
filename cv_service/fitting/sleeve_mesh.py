"""Build a shared-seam torso and two independently articulated sleeve panels."""
import numpy as np

from .calibration import body_landmarks
from .mesh import Mesh, pair, project_node
from .profiles import FitError
from .sleeves import Sleeve, SleevedShape


def unit(vector: np.ndarray) -> np.ndarray:
    return vector / np.linalg.norm(vector)


def target_sleeve(sleeve: Sleeve, root: np.ndarray, side: int, scale: float, body: dict,
                  garment_top: float, garment_height: float) -> list[np.ndarray]:
    name = "Left" if side < 0 else "Right"
    origin = root.mean(axis=0)
    elbow = np.array(body[f"elbow{name}"])
    wrist = np.array(body[f"wrist{name}"])
    if sleeve.short:
        shoulder, pit = root
        axis = unit(shoulder - pit)
        normal = side * np.array((-axis[1], axis[0]))
        sector = float(np.clip(sleeve.stations[-1] + .38, 1.32, 2.19))
        root_radius = np.linalg.norm(shoulder - pit)
        cuff_width = float(np.clip(sleeve.length * scale, 54, 104))
        source_root = np.linalg.norm(sleeve.sections[0][0] - sleeve.sections[0][1])
        sections = [root]
        for source, station in zip(sleeve.sections[1:], sleeve.stations[1:]):
            progress = station / sleeve.stations[-1]
            angle = progress * sector
            relative_scale = (1 - progress) * root_radius / source_root + progress * cuff_width / sleeve.length
            radius = np.linalg.norm(source[0] - source[1]) * relative_scale
            outer = pit + radius * (np.cos(angle) * axis + np.sin(angle) * normal)
            sections.append(np.array((outer, pit)))
        return sections
    # The first turn seats the cloth around the upper arm, then the elbow and wrist guide it.
    arm = np.array((origin, origin + (side * 24, 43), (elbow[0] + side * 9, elbow[1] - 95), elbow, wrist))
    lengths = np.r_[0, np.cumsum(np.linalg.norm(np.diff(arm, axis=0), axis=1))]
    reach = max(sleeve.length, sleeve.cuff[:, 1].mean() - garment_top) / garment_height
    cuff_distance = float(np.interp(reach, [.55, .97], [.54 * lengths[-1], lengths[-1] - 12]))
    extent = min(lengths[-1] - 4, cuff_distance + 11)
    stations = sleeve.stations / sleeve.stations[-1] * extent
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
        tangent = unit(after - before)
        perpendicular = np.array((tangent[1], -tangent[0])) * side
        turn = min(1.0, station / 113) ** .80
        normal = unit((1 - turn) * initial + turn * perpendicular)
        width = np.linalg.norm(section[0] - section[1]) * scale
        minimum = np.interp(centre[1], [455, elbow[1], wrist[1]], [57, 46, 34])
        width = max(width, minimum)
        bent = np.array((centre + normal * width / 2, centre - normal * width / 2))
        rest = origin + (section - source_root.mean(axis=0)) @ source_basis.T @ target_basis * rest_scale
        blend = np.clip((station - 63) / 147, 0, 1)
        blend = blend * blend * (3 - 2 * blend)
        sections.append(rest * (1 - blend) + bent * blend)
    return sections


def build_sleeved_mesh(shape: SleevedShape, *, off_shoulder: bool = False) -> Mesh:
    source = shape.rows
    body = body_landmarks()
    bust_width = np.diff(source["bust"][:, 0])[0]
    waist_width = np.diff(source["waist"][:, 0])[0]
    ease = float(np.clip(1.02 + (waist_width / bust_width - .85) * .62, 1.02, 1.19))
    bust_left, bust_y = body["bustLeft"]
    bust_right = body["bustRight"][0]
    centre = (bust_left + bust_right) / 2
    scale = (bust_right - bust_left) * ease / bust_width
    target_shoulder = np.array([body["shoulderLeft"], body["shoulderRight"]])
    target_armpit = np.array([body["armpitLeft"], body["armpitRight"]])
    if off_shoulder:
        target_shoulder[:, 1] += 66
        target_armpit[:, 1] += 20
    # Different widths and hem positions continue to come from the photographed torso.
    _, top, _, bottom = shape.bounds
    bust_source_y = source["bust"][0, 1]
    vertical = min(scale, (829 - bust_y) / (bottom - bust_source_y))
    torso_target = {"shoulder": target_shoulder, "armpit": target_armpit}
    for key in ("bust", "waist", "hem"):
        section = source[key]
        width = np.diff(section[:, 0])[0] * scale
        offset = np.clip((section[:, 0].mean() - source["bust"][:, 0].mean()) * scale, -15, 15)
        y = bust_y + (section[0, 1] - bust_source_y) * vertical
        torso_target[key] = pair(centre + offset - width / 2, centre + offset + width / 2, y)
    # An off-shoulder seam can sit a little below the normal bust landmark.
    torso_target["bust"][:, 1] = np.maximum(torso_target["bust"][:, 1], target_armpit[:, 1].max() + 11)
    pad = max(3, .035 * (bottom - top))
    cap_source = pair(*source["shoulder"][:, 0], top - pad)
    cap_y = target_shoulder[:, 1].mean() - (source["shoulder"][:, 1].mean() - top + pad) * min(scale, 1.65 * vertical)
    cap_target = pair(*target_shoulder[:, 0], max(303 if not off_shoulder else 415, cap_y))
    bottom_source = pair(*source["hem"][:, 0], bottom + pad)
    bottom_target = pair(*torso_target["hem"][:, 0], bust_y + (bottom + pad - bust_source_y) * vertical)
    src = []
    dst = []
    triangles = []
    region_lengths = []

    def panel(before: list[np.ndarray], after: list[np.ndarray], columns: int, *, fan: bool = False):
        start = len(src)
        first_triangle = len(triangles)
        for a, b in zip(before, after):
            src.extend(np.linspace(a[0], a[1], columns))
            dst.extend(np.linspace(b[0], b[1], columns))
        def orient(triangle: tuple[int, int, int]) -> tuple[int, int, int]:
            p, q, r = (src[i] for i in triangle)
            u, v = q - p, r - p
            return triangle if u[0] * v[1] - u[1] * v[0] > 0 else (triangle[0], triangle[2], triangle[1])

        def distortion(patch: list[tuple[int, int, int]]) -> float:
            worst = 0.0
            for p, q, r in patch:
                a = np.array((src[q] - src[p], src[r] - src[p])).T
                b = np.array((dst[q] - dst[p], dst[r] - dst[p])).T
                if min(np.linalg.det(a), np.linalg.det(b)) < 1:
                    return float("inf")
                largest, smallest = np.linalg.svd(b @ np.linalg.inv(a), compute_uv=False)
                worst = max(worst, largest / smallest, largest / scale, scale / smallest)
            return worst

        for row in range(len(before) - 1):
            for column in range(columns - 1):
                a = start + row * columns + column
                patch = [orient((a, a + 1, a + columns))]
                if not fan:
                    patch.append(orient((a + 1, a + columns + 1, a + columns)))
                    alternate = [orient((a, a + 1, a + columns + 1)), orient((a, a + columns + 1, a + columns))]
                    patch = min((patch, alternate), key=distortion)
                triangles.extend(patch)
        region_lengths.append(len(triangles) - first_triangle)

    # Draw sleeves first so the torso remains in front where a relaxed silhouette overlaps an arm.
    cuffs_source, cuffs_target = [], []
    for index, side in enumerate((-1, 1)):
        sleeve = shape.sleeves[index]
        upper = np.array((target_shoulder[index], target_armpit[index]))
        targets = target_sleeve(sleeve, upper, side, scale, body, top, bottom - top)
        panel(sleeve.sections, targets, 2, fan=sleeve.short)
        cuffs_source.append(sleeve.cuff.mean(axis=0))
        cuffs_target.append(targets[-1 if sleeve.short else -2].mean(axis=0))

    panel([cap_source, *source.values(), bottom_source], [cap_target, *torso_target.values(), bottom_target], 5)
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
    return Mesh(src, dst, triangles, original, fitted, scale, tuple(region_lengths))
