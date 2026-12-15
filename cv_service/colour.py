"""Estimate a small palette from high-opacity garment pixels."""
import numpy as np
from PIL import Image, ImageFilter

NAMED_RGB = {
    "Black": (27, 26, 28), "Charcoal": (55, 56, 60), "Grey": (128, 128, 128), "White": (245, 245, 245),
    "Ivory": (244, 235, 212), "Cream": (230, 211, 171), "Beige": (200, 174, 143), "Tan": (177, 135, 93),
    "Brown": (106, 65, 43), "Burgundy": (108, 31, 51), "Red": (185, 45, 47), "Orange": (220, 112, 42),
    "Yellow": (226, 193, 57), "Olive": (104, 109, 52), "Green": (55, 119, 73), "Mint": (145, 197, 163),
    "Teal": (35, 114, 117), "Navy": (36, 49, 81), "Blue": (57, 105, 168), "Light Blue": (155, 191, 215),
    "Purple": (116, 71, 140), "Lavender": (181, 155, 195), "Pink": (214, 133, 159),
}


def lab(rgb: np.ndarray) -> np.ndarray:
    channels = np.asarray(rgb, dtype=np.float64) / 255
    linear = np.where(channels > 0.04045, ((channels + 0.055) / 1.055) ** 2.4, channels / 12.92)
    xyz = linear @ np.array([[0.4124564, 0.2126729, 0.0193339],
                            [0.3575761, 0.7151522, 0.1191920],
                            [0.1804375, 0.0721750, 0.9503041]])
    xyz /= np.array([0.95047, 1, 1.08883])
    x, y, z = np.moveaxis(np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116), -1, 0)
    return np.stack([116 * y - 16, 500 * (x - y), 200 * (y - z)], axis=-1)


LANGUAGE_COLOURS = tuple(NAMED_RGB)
COLOUR_CENTRES = lab(np.array(tuple(NAMED_RGB.values())))


def dominant_palette(cutout: Image.Image) -> list[dict]:
    sample = cutout.copy()
    sample.thumbnail((200, 200), Image.Resampling.LANCZOS)
    mask = np.asarray(sample.getchannel("A").filter(ImageFilter.MinFilter(3))) >= 235
    rgb = np.asarray(sample.convert("RGB"))[mask]
    if len(rgb) < 128:
        return []
    pixels = Image.fromarray(rgb.reshape(1, -1, 3)).quantize(colors=6, method=Image.Quantize.MEDIANCUT)
    indices = np.asarray(pixels).ravel()
    clusters: dict[str, tuple[int, np.ndarray]] = {}
    for index in np.unique(indices):
        members = rgb[indices == index]
        centre = lab(np.median(members, axis=0))
        name = LANGUAGE_COLOURS[int(np.argmin(np.linalg.norm(COLOUR_CENTRES - centre, axis=1)))]
        count, total = clusters.get(name, (0, np.zeros(3)))
        clusters[name] = (count + len(members), total + members.sum(axis=0))
    colours = []
    for name, (count, total) in sorted(clusters.items(), key=lambda item: item[1][0], reverse=True):
        proportion = count / len(rgb)
        if proportion < 0.08:
            continue
        hex_rgb = "#" + "".join(f"{value:02X}" for value in np.rint(total / count).astype(int))
        colours.append({"name": name, "hex": hex_rgb, "proportion": round(proportion, 2)})
    return colours[:4]
