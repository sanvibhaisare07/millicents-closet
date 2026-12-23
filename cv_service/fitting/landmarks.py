"""Read proportional control rows and visible details from a frontal silhouette."""
from dataclasses import dataclass

import numpy as np
from PIL import Image

from .profiles import FitError, PROFILES


@dataclass(frozen=True)
class Shape:
    bounds: tuple[int, int, int, int]
    landmarks: dict[str, np.ndarray]
    contour: tuple[np.ndarray, ...] = ()


class Silhouette:
    def __init__(self, alpha: Image.Image):
        self.solid = np.asarray(alpha) >= 128
        ys, xs = np.nonzero(self.solid)
        if not len(xs):
            raise FitError("The garment mask has no visible foreground.")
        self.x0, self.x1 = int(xs.min()), int(xs.max())
        self.y0, self.y1 = int(ys.min()), int(ys.max())
        self.width = self.x1 - self.x0 + 1
        self.height = self.y1 - self.y0 + 1
        if min(self.width, self.height) < 28:
            raise FitError("The garment outline is too small to locate fitting landmarks.")
        self.center = (self.x0 + self.x1) / 2

    def row(self, fraction: float) -> int:
        return round(self.y0 + (self.height - 1) * fraction)

    def span(self, y: int) -> np.ndarray:
        # A narrow strip smooths single-row holes in lace and isolated mask pixels.
        band = self.solid[max(0, y - 1):y + 2]
        xs = np.flatnonzero(band.sum(axis=0) >= min(2, len(band)))
        if len(xs) < 2:
            raise FitError("A continuous garment outline could not be read at a fitting row.")
        return np.array(((xs[0] - .5, y), (xs[-1] + .5, y)), dtype=float)

    def torso_contour(self, rows: list[float]) -> tuple[np.ndarray, ...]:
        extra = []
        for fraction in (.32, .43, .55, .65, .80, .88, .975):
            y = self.row(fraction)
            if min(abs(y - row) for row in rows) >= max(3, .026 * self.height):
                if self.solid[y].sum() >= .56 * self.width:
                    extra.append(self.span(y))
        return tuple(extra)

    def paired_straps(self, profile: str) -> np.ndarray:
        candidates = []
        for y in sorted({self.y0 + round(self.width * f) for f in (.065, .11, .16, .21, .26, .30)}):
            foreground = np.flatnonzero(self.solid[y])
            left, right = np.split(foreground, [np.searchsorted(foreground, self.center)])
            if not len(left) or not len(right):
                continue
            widths = (float(left[-1] - left[0] + 1), float(right[-1] - right[0] + 1))
            centres = ((left[0] + left[-1]) / 2, (right[0] + right[-1]) / 2)
            upper = .16 if profile == "camisole" else .38
            lower = .0 if profile == "camisole" else .075
            if (centres[1] - centres[0] >= .36 * self.width and
                    all(lower <= width / self.width <= upper for width in widths)):
                candidates.append((y, centres))
        # A V-shaped neckline with its straps cut off can look like two bands for a few rows.
        first_visible = .10 if profile == "tank" else .12
        if (len(candidates) < 3 or candidates[0][0] > self.y0 + first_visible * self.width or
                candidates[-1][0] - candidates[0][0] < .12 * self.width):
            raise FitError("Two intact shoulder straps could not be located. Use a front-facing image with both straps visible.")
        y, centres = candidates[len(candidates) // 2 - 1]
        return np.array(((centres[0], y), (centres[1], y)), dtype=float)

    def center_neckline(self) -> int:
        width = max(1, round(self.width * .025))
        middle = round(self.center)
        present = self.solid[self.y0:self.row(.59), middle - width:middle + width + 1].mean(axis=1)
        rows = np.flatnonzero(present >= .5)
        if not len(rows):
            raise FitError("The centre of the neckline could not be located.")
        return self.y0 + int(rows[0])


def strappy(shape: Silhouette, profile: str) -> dict:
    shoulders = shape.paired_straps(profile)
    y = shape.center_neckline()
    if y <= shoulders[:, 1].mean() + .025 * shape.height:
        raise FitError("The strap openings are missing or too shallow to fit reliably.")
    # Keep the neck-to-bust interval independent of fabric below the waist.
    bust = min(shape.row(.68), max(shape.y0 + round(.55 * shape.width), y + round(.16 * shape.width)))
    neckline = shape.span(y + round(.032 * shape.width))
    attachments = shoulders.copy()
    for index, (x, y0) in enumerate(shoulders):
        column = shape.solid[round(y0):round(neckline[0, 1]) + 1, round(x)]
        hits = np.flatnonzero(column)
        if len(hits):
            attachments[index, 1] = round(y0) + hits[-1]
    return {"shoulder": shoulders, "neckline": neckline, "bust": shape.span(bust),
            "strapAttachment": attachments}


def strapless(shape: Silhouette) -> dict:
    for fraction in (.09, .15, .20):
        y = shape.row(fraction)
        if shape.solid[y].sum() < .55 * shape.width:
            raise FitError("The mask does not show a continuous strapless neckline.")
    return {"neckline": shape.span(shape.row(.09)), "bust": shape.span(shape.row(.35))}


def tee(shape: Silhouette) -> dict:
    body = float(np.median([np.diff(shape.span(shape.row(fraction))[:, 0])[0] for fraction in (.85, .89, .93)]))
    sections = [shape.span(y) for y in sorted({shape.row(fraction) for fraction in np.linspace(.16, .85, 28)})]
    widths = [np.diff(section[:, 0])[0] for section in sections]
    wide = [index for index, width in enumerate(widths) if width >= 1.20 * body]
    if not wide or wide[-1] == len(sections) - 1:
        raise FitError("Short sleeves and their underarm boundaries could not be separated from the torso.")
    sleeve = sections[max(wide, key=widths.__getitem__)]
    armpit = next((section for section, width in zip(sections[wide[-1] + 1:], widths[wide[-1] + 1:])
                   if width <= 1.14 * body), sections[-1])
    if (armpit[0, 0] - sleeve[0, 0] < .045 * body or
            sleeve[1, 0] - armpit[1, 0] < .045 * body):
        raise FitError("The mask does not show two clear short sleeves in a frontal view.")
    armpit_y = int(armpit[:, 1].mean())
    bust = max(shape.row(.47), armpit_y + round(min(.06 * shape.height, (shape.row(.94) - armpit_y) * .44)))
    landmarks = {"shoulder": shape.span(shape.row(.09)), "sleeve": sleeve, "armpit": armpit,
                 "bust": shape.span(bust)}
    for fraction in (.04, .065, .085):
        y = shape.row(fraction)
        xs = np.flatnonzero(shape.solid[y])
        left, right = xs[xs < shape.center], xs[xs >= shape.center]
        if len(left) and len(right) and right[0] - left[-1] > .10 * body:
            landmarks["neckline"] = np.array(((left[-1], y), (right[0], y)), dtype=float)
            break
    return landmarks


def extract(alpha: Image.Image, profile_name: str, correction: dict | None = None) -> Shape:
    silhouette = Silhouette(alpha)
    profile = PROFILES[profile_name]
    aspect = silhouette.height / silhouette.width
    if correction is None and not profile.min_aspect <= aspect <= profile.max_aspect:
        raise FitError("The foreground proportions do not match this garment profile.")

    if correction is not None:
        landmarks = corrected_landmarks(correction, alpha.size, profile.required)
    else:
        if profile_name in ("camisole", "tank"):
            landmarks = strappy(silhouette, profile_name)
        elif profile_name == "strapless":
            landmarks = strapless(silhouette)
        else:
            landmarks = tee(silhouette)
        bust = landmarks["bust"][:, 1].mean()
        waist = max(silhouette.row(.75), round(bust + (silhouette.row(.95) - bust) * .50))
        landmarks["waist"] = silhouette.span(waist)
        landmarks["hem"] = silhouette.span(silhouette.row(.95))

    rows = [landmarks[name][:, 1].mean() for name in profile.required]
    if any(gap < 2 for gap in np.diff(rows)) or rows[-1] - rows[0] < .45 * silhouette.height:
        raise FitError("The garment landmarks overlap or are out of order.")
    bounds = (silhouette.x0, silhouette.y0, silhouette.x1, silhouette.y1)
    if rows[0] < silhouette.y0 - silhouette.height * .06 or rows[-1] > silhouette.y1 + silhouette.height * .06:
        raise FitError("The fitting landmarks sit outside the visible garment.")
    contour = silhouette.torso_contour(rows) if profile_name in {"camisole", "tank"} and correction is None else ()
    return Shape(bounds, landmarks, contour)


def corrected_landmarks(correction: dict, size: tuple[int, int], required: tuple[str, ...]) -> dict[str, np.ndarray]:
    if not isinstance(correction, dict) or set(correction) != set(required):
        raise FitError("A correction needs exactly the required fitting rows for this profile.")
    result = {}
    for name in required:
        try:
            pair = np.asarray(correction[name], dtype=float)
        except (TypeError, ValueError) as error:
            raise FitError("A correction contains an invalid coordinate.") from error
        if (pair.shape != (2, 2) or not np.isfinite(pair).all() or np.any((pair < 0) | (pair > 1))
                or pair[0, 0] >= pair[1, 0]):
            raise FitError("Each correction row needs two ordered, normalized points.")
        result[name] = pair * size
    return result
