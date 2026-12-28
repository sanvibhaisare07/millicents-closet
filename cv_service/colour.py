"""Estimate dominant photographed colours from a weighted garment foreground."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from .colour_names import PALETTE

MAX_CLUSTERS = 6
MERGE_DISTANCE = 12
MIN_PROPORTION = .08


def lab(rgb: np.ndarray) -> np.ndarray:
    channels = np.asarray(rgb, dtype=np.float64) / 255
    linear = np.where(channels > 0.04045, ((channels + 0.055) / 1.055) ** 2.4, channels / 12.92)
    xyz = linear @ np.array([[0.4124564, 0.2126729, 0.0193339],
                            [0.3575761, 0.7151522, 0.1191920],
                            [0.1804375, 0.0721750, 0.9503041]])
    xyz /= np.array([0.95047, 1, 1.08883])
    x, y, z = np.moveaxis(np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116), -1, 0)
    return np.stack([116 * y - 16, 500 * (x - y), 200 * (y - z)], axis=-1)


SHADE_REFERENCES = [(name, family, bytes.fromhex(hex_value[1:]))
                    for family, shades in PALETTE.items() for name, hex_value in shades.items()]
COLOUR_CENTRES = lab(np.array([list(rgb) for _, _, rgb in SHADE_REFERENCES]))


def colour_name(centre: np.ndarray) -> tuple[str, str]:
    lightness, a, b = centre
    chroma = np.hypot(a, b)
    if lightness < 28:
        # Dark dyes retain reproducible hue. Only nearly achromatic dark pixels count as black.
        if lightness >= 12 and a >= 18 and a > 1.55*b:
            return ("Burgundy" if b <= .53*a else "Maroon"), "Red"
        if lightness >= 12 and a >= 5.5 and b >= 7 and chroma >= 10:
            return "Chocolate", "Brown"
        if lightness >= 10 and b <= -8 and -b >= abs(a):
            return "Navy", "Blue"
        if lightness < 23 and chroma < 11:
            return "Black", "Neutral"
    if 37 <= lightness < 58 and 10 < a < 21 and -9 < b < .50*a:
        return "Mauve", "Purple"
    # Keep warm, light fabrics separate from bright neutral whites.
    # A pale ivory sample is less yellow than cream at comparable L*.
    if 82 <= lightness <= 91 and -1 <= a < 9 and 10 <= b <= 23:
        return "Cream", "Neutral"
    if chroma < 8:
        if lightness >= 87:
            return "White", "Neutral"
        return ("Charcoal" if lightness < 35 else "Grey"), "Neutral"

    # In yellow-greens the hue and saturation separate muted sage from
    # strongly yellow olive even when a shadow makes sage as dark as grey.
    light_weight = .65 if a <= -6 and b >= 8 and 40 <= lightness <= 75 else 1.15
    distances = np.linalg.norm((COLOUR_CENTRES - centre) * (light_weight, 1, 1), axis=1)
    best, runner_up = np.argsort(distances)[:2]
    name, family, _ = SHADE_REFERENCES[best]
    if family != "Neutral" and (distances[best] > 24 or
                               (SHADE_REFERENCES[runner_up][1] == family and distances[runner_up] - distances[best] < 2.5)):
        return family, family
    return name, family


def cluster_centres(points: np.ndarray, mass: np.ndarray) -> np.ndarray:
    centres = [points[mass.argmax()]]
    nearest = np.full(len(mass), np.inf)
    for _ in range(MAX_CLUSTERS - 1):
        nearest = np.minimum(nearest, np.linalg.norm(points - centres[-1], axis=1))
        candidate = int(np.argmax(np.where(nearest >= MERGE_DISTANCE, nearest * np.sqrt(mass), 0)))
        if nearest[candidate] < MERGE_DISTANCE:
            break
        centres.append(points[candidate])

    fitted = np.array(centres)
    for _ in range(8):
        groups = np.linalg.norm(points[:, None] - fitted, axis=2).argmin(axis=1)
        updated = np.array([np.average(points[groups == index], axis=0, weights=mass[groups == index])
                            for index in np.unique(groups)])
        if fitted.shape == updated.shape and np.allclose(fitted, updated, atol=.2):
            fitted = updated
            break
        fitted = updated

    while len(fitted) > 1:
        distances = np.linalg.norm(fitted[:, None] - fitted, axis=2)
        np.fill_diagonal(distances, np.inf)
        first, second = np.unravel_index(np.argmin(distances), distances.shape)
        if distances[first, second] >= MERGE_DISTANCE:
            break
        groups = np.linalg.norm(points[:, None] - fitted, axis=2).argmin(axis=1)
        combine = (groups == first) | (groups == second)
        fitted[first] = np.average(points[combine], axis=0, weights=mass[combine])
        fitted = np.delete(fitted, second, axis=0)
    return fitted


def border_background(rgb: np.ndarray, opacity: np.ndarray, weights: np.ndarray) -> np.ndarray | None:
    """Find a small mask leak that matches a flat background and touches the photo border."""
    height, width = opacity.shape
    border = np.zeros_like(opacity, dtype=bool)
    border[[0, -1], :] = True
    border[:, [0, -1]] = True
    empty_border = border & (opacity < .06)
    if empty_border.sum() < .40 * border.sum():
        return None
    reference = lab(rgb[empty_border])
    centre = np.median(reference, axis=0)
    if np.quantile(np.linalg.norm(reference - centre, axis=1), .85) > 6:
        return None

    matches = np.linalg.norm(lab(rgb) - centre, axis=2) <= 7
    # Padding connects matches touching any of the four edges to the same flood fill.
    connected = Image.fromarray(np.pad(matches, 1, constant_values=True).astype(np.uint8)).copy()
    ImageDraw.floodfill(connected, (0, 0), 2)
    leak = np.asarray(connected)[1:height + 1, 1:width + 1] == 2
    if weights[leak].sum() > .25 * weights.sum():
        return None
    return leak


def dominant_palette(cutout: Image.Image, *, check_background: bool = False, include_lab: bool = False) -> list[dict]:
    sample = cutout.copy()
    # Sample actual pixels so the exported swatch never averages two garment colours.
    sample.thumbnail((180, 180), Image.Resampling.NEAREST)
    alpha = sample.getchannel("A")
    opacity = np.asarray(alpha, dtype=np.float64) / 255
    local_opacity = np.asarray(alpha.filter(ImageFilter.BoxBlur(1)), dtype=np.float64) / 255
    rgb = np.asarray(sample)[:, :, :3]
    foreground = opacity >= .55
    weight_map = opacity ** 4 * (.35 + .65 * local_opacity) * foreground
    if check_background:
        leak = border_background(rgb, opacity, weight_map)
        if leak is not None:
            foreground &= ~leak
    weights = weight_map[foreground]
    total = weights.sum()
    if total < min(32, .25 * opacity.size):
        return []

    rgb = rgb[foreground]
    pixels = lab(rgb)
    # Fit on weighted Lab bins, then measure each cluster against all sampled pixels.
    _, bins = np.unique(np.floor(pixels / 5).astype(int), axis=0, return_inverse=True)
    mass = np.bincount(bins, weights=weights)
    points = np.column_stack([np.bincount(bins, weights=channel * weights) / mass for channel in pixels.T])
    centres = cluster_centres(points, mass)
    distances = np.linalg.norm(pixels[:, None] - centres, axis=2)
    groups = distances.argmin(axis=1)

    # Folds can split one dye across multiple clusters. Count their
    # combined area before discarding small colours, but never merge
    # unrelated colour names merely because a garment has a print.
    shades = {}
    for index, centre in enumerate(centres):
        shades.setdefault(colour_name(centre), []).append(index)
    colours = []
    for (name, family), indices in shades.items():
        members = np.isin(groups, indices)
        proportion = float(weights[members].sum() / total)
        if proportion < MIN_PROPORTION:
            continue
        # Use an observed pixel near the weighted median lightness so
        # a specular glint or a deep shadow cannot supply the swatch.
        samples = pixels[members]
        mass = weights[members]
        order = np.argsort(samples[:, 0])
        mid = order[np.searchsorted(mass[order].cumsum(), mass.sum()/2)]
        aim = np.average(samples, axis=0, weights=mass)
        # Warm illumination can push white folds into cream. Require a
        # sustained low-chroma lit area within the same cluster, ignoring
        # clipped glare, isolated glints and neighbouring white stripes.
        if name == "Cream" and np.hypot(aim[1], aim[2]) < 12:
            lit = ((samples[:, 0] >= 89) & (samples[:, 0] < 97) &
                   (np.hypot(samples[:, 1], samples[:, 2]) < 10))
            if mass[lit].sum() >= .10 * total:
                name = "White"
        aim[0] = samples[mid, 0]
        closest = (np.linalg.norm(samples-aim, axis=1) / np.sqrt(mass)).argmin()
        hex_rgb = "#" + bytes(rgb[members][closest]).hex().upper()
        colours.append({"name": name, "family": family, "hex": hex_rgb,
                        **({"lab": samples[closest].round(2).tolist()} if include_lab else {}),
                        "proportion": round(proportion, 2)})
    # A corrected name may coincide with a separate white cluster.
    by_name = {}
    for colour in sorted(colours, key=lambda c: c["proportion"], reverse=True):
        existing = by_name.get(colour["name"])
        if existing is None:
            by_name[colour["name"]] = colour
        else:
            existing["proportion"] = min(1., round(existing["proportion"] + colour["proportion"], 2))
    return sorted(by_name.values(), key=lambda colour: colour["proportion"], reverse=True)[:4]
