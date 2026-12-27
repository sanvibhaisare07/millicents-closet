"""Read torso edges and independent sleeve sections from a frontal alpha mask."""
from dataclasses import dataclass

import numpy as np
from PIL import Image

from .profiles import FitError


@dataclass(frozen=True)
class Sleeve:
    # Each cross section runs from the shoulder-facing side to the underarm side.
    sections: tuple[np.ndarray, ...]
    stations: np.ndarray
    length: float
    cuff: np.ndarray
    short: bool


@dataclass(frozen=True)
class SleevedShape:
    bounds: tuple[int, int, int, int]
    rows: dict[str, np.ndarray]
    sleeves: tuple[Sleeve, Sleeve]
    neckline: np.ndarray | None
    trim_depth: int = 0


def central_span(row: np.ndarray, middle: int) -> tuple[int, int] | None:
    if not row[middle]:
        return None
    left = np.flatnonzero(~row[:middle])
    right = np.flatnonzero(~row[middle:])
    return (int(left[-1]) + 1 if len(left) else 0,
            middle + int(right[0]) - 1 if len(right) else len(row) - 1)


def sleeve_sections(points: np.ndarray, root: np.ndarray, side: int, body_width: float) -> Sleeve:
    centre = root.mean(axis=0)
    vectors = points - centre
    if np.quantile(vectors[:, 1], .995) < .67 * body_width:
        return short_sleeve(points, root, side, body_width)
    distance = np.linalg.norm(vectors, axis=1)
    outward = vectors[distance >= np.quantile(distance, .75)].mean(axis=0)
    axis = outward / max(np.linalg.norm(outward), 1e-8)
    if side * axis[0] < .09 or axis[1] < -.48:
        raise FitError("The cuff direction could not be separated from the torso.")
    # A vertical flat lay often has a diagonal shoulder-to-cuff vector
    # even though the actual forearm and cuff run straight down.
    if axis[1] > .93:
        axis = np.array([0., 1.])
    normal = np.array((axis[1], -axis[0])) * side
    u, v = vectors @ axis, vectors @ normal
    minimum = max(float(np.max((root - centre) @ axis)) + 2, .12 * body_width)
    length = float(np.quantile(u, .997))
    if length < max(minimum + .06 * body_width, .13 * body_width):
        raise FitError("The sleeve opening could not be located beyond the underarm.")
    half_band = max(1.8, min(.025 * body_width, .052 * (length - minimum)))
    sections = [root]
    stations = [0.0]
    for station in np.linspace(minimum, length - half_band, 6):
        sample = v[np.abs(u - station) <= half_band]
        if sample.size < 5:
            continue
        inner, outer = np.quantile(sample, (.005, .995))
        if outer - inner < .055 * body_width:
            continue
        pad = max(1.3, .012 * body_width)
        sections.append(centre + axis * station + np.array([[outer + pad], [inner - pad]]) * normal)
        stations.append(float(station))
    if len(sections) < 4 or stations[-1] < .82 * length:
        raise FitError("The sleeve outline is too incomplete to locate its cuff.")
    cuff = sections[-1].copy()
    end = max(length + 2, float(np.max(u)) + 1.5)
    sections.append(cuff + axis * (end - stations[-1]))
    stations.append(end)
    return Sleeve(tuple(sections), np.array(stations), length, cuff, False)


def short_sleeve(points: np.ndarray, root: np.ndarray, side: int, body_width: float) -> Sleeve:
    shoulder, pit = root
    axis = (shoulder - pit) / np.linalg.norm(shoulder - pit)
    outer = side * np.array((-axis[1], axis[0]))
    vectors = points - pit
    radii = np.linalg.norm(vectors, axis=1)
    angles = np.arctan2(vectors @ outer, vectors @ axis)
    usable = (angles > 0) & (radii >= .15 * body_width)
    if not np.any(usable):
        raise FitError("The short sleeve opening is hidden or too narrow to locate.")
    end = min(2.30, float(np.quantile(angles[usable], .991)) + .035)
    if end < .36:
        raise FitError("The short sleeve opening is hidden or too narrow to locate.")
    stations = np.linspace(0, end, max(4, round(end / .20) + 1))
    sections = [root]
    last_radius = np.linalg.norm(shoulder - pit)
    for angle in stations[1:]:
        local = radii[usable & (np.abs(angles - angle) < .14)]
        if local.size:
            last_radius = max(.15 * body_width, float(np.quantile(local, .985)))
        rail = pit + (last_radius + max(2, .014 * body_width)) * (np.cos(angle) * axis + np.sin(angle) * outer)
        sections.append(np.array((rail, pit)))
    cuff = sections[-1]
    return Sleeve(tuple(sections), stations, float(np.linalg.norm(cuff[0] - cuff[1])), cuff, True)


def extract_sleeves(alpha: Image.Image, *, off_shoulder: bool = False) -> SleevedShape:
    return _measure_sleeves(alpha, off_shoulder, refine_cuffs=False)


def _measure_sleeves(alpha: Image.Image, off_shoulder: bool, refine_cuffs: bool) -> SleevedShape:
    full = np.asarray(alpha) >= 128
    ys, xs = np.nonzero(full)
    if not len(xs):
        raise FitError("The garment mask has no visible foreground.")
    x0, x1, y0, y1 = int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())
    solid = full[y0:y1 + 1, x0:x1 + 1]
    height, width = solid.shape
    if min(height, width) < 44:
        raise FitError("The top is too small to read the sleeve and cuff outlines.")
    middle = width // 2
    centre_rows = np.flatnonzero(solid[:, max(0, middle - 2):middle + 3].sum(axis=1) >= 3)
    if not len(centre_rows):
        raise FitError("The torso could not be located between the sleeves.")
    hem = int(centre_rows[-1])
    def row(fraction: float) -> int:
        return round(hem * fraction)
    spans = [central_span(band, middle) for band in solid]
    lower = [spans[y] for y in range(row(.83), row(.95)) if spans[y] is not None]
    if hem < .55 * (height - 1) or not lower:
        raise FitError("The torso hem is hidden or the top is not front-facing.")
    torso = np.median(lower, axis=0)
    body_width = float(torso[1] - torso[0])
    if body_width < .29 * width or body_width > .86 * width:
        raise FitError("Both sleeves must be visible and separated from the torso.")

    shoulders, pits, sleeves = [], [], []
    for index, side in enumerate((-1, 1)):
        probe = int(np.clip(round(torso[index] + side * .055 * body_width), 0, width - 1))
        # The central run detaches from the sleeve at the first persistent underarm gap.
        reaches = np.array([span is not None and span[0] <= probe <= span[1] for span in spans])
        span_window = max(3, round(.035 * hem))
        join = None
        for y in range(row(.17), min(row(.89), hem - span_window)):
            if (spans[y] is not None and not reaches[y] and not np.any(reaches[y:y + span_window])
                    and reaches[max(0, y - span_window):y].mean() >= .65):
                join = y
                break
        # A tapered side seam may touch the probe for several more
        # rows after the sleeve ends. Look for a cuff step followed by
        # a stable torso edge, rather than following it into the waist.
        if refine_cuffs and join is not None:
            for y in range(max(row(.17), join-round(.20*hem)), join):
                if spans[y] is None or spans[y-1] is None:
                    continue
                step = side*(spans[y-1][index]-spans[y][index])
                after = [v[index] for v in spans[y:y+span_window] if v is not None]
                if (step >= max(2, .045*body_width) and len(after) == span_window
                        and np.ptp(after) <= .025*body_width
                        and abs(after[0]-torso[index]) <= .09*body_width):
                    join = y
                    break
        if join is None:
            raise FitError("Both underarms must be visible. Spread the sleeves apart on a flat surface.")
        edge = float(np.median([span[index] for span in spans[join:join + span_window] if span is not None]))
        strap = int(np.clip(round(torso[index] + side * (.09 if off_shoulder else .035) * body_width), 1, width - 2))
        top_rows = np.flatnonzero(solid[:join, strap - 1:strap + 2].sum(axis=1) >= 2)
        if not len(top_rows) or top_rows[0] >= join - max(5, row(.10)):
            raise FitError("A shoulder seam could not be located above the underarm.")
        top = int(top_rows[0])
        root = np.array(((strap, top - .5), (edge, join - .5)), dtype=float)

        yy, xx = np.nonzero(solid)
        seam = np.interp(yy, root[:, 1], root[:, 0])
        beyond = side * (xx - seam) > 0
        # Below the seam use the observed central span to exclude a flared hem.
        inside = np.array([span if span is not None else (-1, width) for span in spans])
        # Cuffs can continue below the centre hem. At that height
        # there is no central span to subtract. Keep the outer panel
        # until the first persistent gap, still excluding centre ties.
        below = (yy > hem) & (side * (xx - torso[index]) > 0)
        beyond &= (yy < join) | below | (side * (xx - inside[yy, index]) > 1)
        # Do not let side ties disconnected from the sleeve drive its angle.
        # The torso trim panel below still samples these pixels.
        occupied = np.bincount(yy[beyond], minlength=height) > 0
        gaps = np.flatnonzero(~occupied[join:-1] & ~occupied[join+1:])
        if len(gaps):
            beyond &= yy < join + gaps[0]
        points = np.column_stack((xx[beyond], yy[beyond]))
        if len(points) < .022 * body_width ** 2:
            raise FitError("A sleeve is folded, cropped, or hidden in the mask.")
        sleeve = sleeve_sections(points, root, side, body_width)
        shoulders.append(root[0])
        pits.append(root[1])
        offset = np.array((x0, y0))
        sleeves.append(Sleeve(tuple(section + offset for section in sleeve.sections), sleeve.stations,
                              sleeve.length, sleeve.cuff + offset, sleeve.short))

    if sleeves[0].short != sleeves[1].short or abs(pits[0][1] - pits[1][1]) > .19 * hem:
        raise FitError("One sleeve overlaps the torso or hides its underarm. Lay both sleeves clear of the body.")
    if abs(sleeves[0].length - sleeves[1].length) > .32 * max(sleeve.length for sleeve in sleeves):
        if not refine_cuffs and all(s.short for s in sleeves):
            # One bounded retry. Keep all size and symmetry checks.
            return _measure_sleeves(alpha, off_shoulder, refine_cuffs=True)
        raise FitError("The two sleeves differ too much in length for a reliable frontal fit.")

    def torso_band(y: int) -> np.ndarray:
        span = spans[y]
        if span is None or span[1] - span[0] < .40 * body_width:
            raise FitError("The torso outline is incomplete below the sleeves.")
        return np.array(((span[0] - 1.5, y), (span[1] + 1.5, y)))

    last_pit = max(pit[1] for pit in pits)
    lower_edge = row(.965) if last_pit > row(.80) else row(.94)
    gap = min(.055 * hem, .30 * (lower_edge - last_pit))
    bust = max(row(.44), round(last_pit + gap))
    waist = max(row(.76), round((bust + lower_edge) / 2))
    if min(waist - bust, lower_edge - waist) < max(3, .015 * hem):
        raise FitError("There is too little visible torso below the underarms.")
    rows = {"shoulder": np.array(shoulders), "armpit": np.array(pits), "bust": torso_band(bust),
            "waist": torso_band(waist), "hem": torso_band(lower_edge)}
    # A ruched hem can split into several runs. The centre still determines
    # garment length, but the mesh must also sample ties beside and below it.
    trim_depth = 0
    if all(sleeve.short for sleeve in sleeves) and height > hem + 1:
        left = max(0, round(torso[0] - .12 * body_width))
        right = min(width, round(torso[1] + .12 * body_width) + 1)
        band = solid[lower_edge:hem + 1 + round(.18 * body_width), left:right]
        occupied = np.flatnonzero(band.sum(axis=1) >= 2)
        if len(occupied) and occupied[-1] > hem - lower_edge:
            trim_depth = int(occupied[-1] + lower_edge - hem)
            edges = np.flatnonzero(band.sum(axis=0) >= 2) + left
            if len(edges):
                rows["hem"][0, 0] = min(rows["hem"][0, 0], edges[0] - 1.5)
                rows["hem"][1, 0] = max(rows["hem"][1, 0], edges[-1] + 1.5)
    neck = None
    for y in range(max(0, int(centre_rows[0]) - row(.18)), int(centre_rows[0])):
        left = np.flatnonzero(solid[y, :middle])
        right = np.flatnonzero(solid[y, middle:]) + middle
        if len(left) and len(right) and .14 * body_width <= right[0] - left[-1] <= .80 * body_width:
            neck = np.array(((left[-1], y), (right[0], y))) + (x0, y0)
    return SleevedShape((x0, y0, x1, y0 + hem), {key: section + (x0, y0) for key, section in rows.items()},
                        tuple(sleeves), neck, trim_depth)
