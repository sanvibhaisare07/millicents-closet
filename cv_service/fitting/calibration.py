"""Read the calibration shared with Studio and inspect its original canvas."""
import argparse
from functools import lru_cache
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
AVATAR = json.loads((ROOT / "lib/fitting/avatar.json").read_text(encoding="utf-8"))
AVATAR_SIZE = (AVATAR["width"], AVATAR["height"])


def body_landmarks() -> dict[str, tuple[float, float]]:
    width, height = AVATAR_SIZE
    return {name: (x * width, y * height) for name, (x, y) in AVATAR["landmarks"].items()}


def contours():
    """Normalized [y, left, right] stations. Pixels exist only on the reference canvas."""
    result = {}
    for key, name in (("neckShoulderPixels", "support"), ("sleevelessTorsoOutlinePixels", "torso"),
                      ("armContoursPixels", "arm"), ("legContoursPixels", "leg")):
        rows = np.array(AVATAR[key], dtype=float)
        rows /= [AVATAR_SIZE[1]] + [AVATAR_SIZE[0]]*(rows.shape[1]-1)
        if rows.shape[1] == 3:
            result[name] = rows
        else:
            result[name+"Left"], result[name+"Right"] = rows[:, :3], rows[:, [0, 3, 4]]
    return result


@lru_cache(maxsize=None)
def stations(region):
    rows = contours()[region] * [AVATAR_SIZE[1], AVATAR_SIZE[0], AVATAR_SIZE[0]]
    rows.setflags(write=False)
    return rows


def extent(region, y):
    levels, left, right = stations(region).T
    return np.array([np.interp(y, levels, side) for side in (left, right)])


def direction(region, y, radius=12):
    rows = stations(region)
    start, end = np.clip(y, rows[0, 0], rows[-1, 0]) + np.array([-radius, radius])
    start, end = max(start, rows[0, 0]), min(end, rows[-1, 0])
    axis = np.array([(extent(region, end)-extent(region, start)).mean(), end-start])
    return axis / np.linalg.norm(axis)


def torso_extent(y):
    return extent("torso", y)


def length_anchors() -> dict[str, float]:
    body = body_landmarks()
    names = {
        "neck": "neckBase", "shoulder": "shoulderLeft", "bust": "bustCenter",
        "underbust": "underbust", "upper abdomen": "upperAbdomen", "waist": "waistCenter",
        "navel": "navel", "upper hip": "upperHipLeft", "hip": "hipLeft",
        "full hip": "fullHipLeft", "lower hip": "lowerHipLeft", "upper thigh": "thighOuterLeft",
    }
    return {label: round(body[key][1], 2) for label, key in names.items()}


def length_overlay(image: Image.Image) -> Image.Image:
    canvas = image.copy().convert("RGBA")
    draw = ImageDraw.Draw(canvas)
    last = 0
    for label, y in length_anchors().items():
        colour = "#932f59" if label in ("underbust", "waist", "upper hip", "full hip") else "#26656b"
        last = max(round(y), last + 21)
        for x in range(114, 640, 14):
            draw.line((x, y, x + 7, y), fill=colour, width=2)
        draw.text((8, last - 9), label, font_size=16, fill=colour, stroke_width=2, stroke_fill="white")
        draw.text((651, last - 9), str(round(y)), font_size=16, fill=colour, stroke_width=2, stroke_fill="white")
    return canvas


@lru_cache(maxsize=1)
def _base() -> Image.Image:
    data = (ROOT / AVATAR["assetPath"]).read_bytes()
    if sha256(data).hexdigest() != AVATAR["assetSha256"]:
        raise ValueError("The avatar changed. Measure and version its calibration again.")
    with Image.open(BytesIO(data)) as photo:
        base = photo.convert("RGBA")
        if base.size != AVATAR_SIZE:
            raise ValueError("The configured canvas does not match the avatar.")
        if photo.mode == "RGB" and AVATAR.get("backdrop") == "black":
            # Key only the silhouette boundary. Preserve dark interior detail
            # such as hair, boot stitching and lashes at full opacity.
            value = np.asarray(photo).max(axis=2)
            # Require a patch of backdrop before feathering its border.
            # Individual dark pixels also occur inside the eyes and jewellery.
            solid = Image.fromarray((value > 6).astype(np.uint8) * 255)
            # Preserve narrow gaps between the legs and boots. Only close
            # small dark patches in the head and hair region.
            neck = round(body_landmarks()["neckBase"][1])
            head = solid.crop((0, 0, photo.width, neck))
            solid.paste(head.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5)))
            edge = np.asarray(solid.filter(ImageFilter.MinFilter(3))) == 0
            peak = np.asarray(Image.fromarray(value).filter(ImageFilter.MaxFilter(3)))
            ratio = value / np.maximum(peak, 24)
            feather = np.clip((ratio - .36) / .48, 0, 1)
            alpha = np.where(edge, feather * 255, 255).astype(np.uint8)
            base.putalpha(Image.fromarray(alpha))
        return base


def avatar_photo() -> Image.Image:
    return _base().copy()


def garment_visibility() -> Image.Image:
    """Limit protection to this pose's head and hands, excluding the thighs and rear hair."""
    regions = Image.new("L", AVATAR_SIZE)
    draw = ImageDraw.Draw(regions)
    for outline in AVATAR["foregroundBodyOutlinesPixels"]:
        draw.polygon([tuple(point) for point in outline], fill=255)
    return ImageChops.invert(ImageChops.multiply(regions, _base().getchannel("A")))


def calibration_preview() -> Image.Image:
    image = Image.new("RGBA", AVATAR_SIZE, "#eee6de")
    base = avatar_photo()
    bounds = base.getchannel("A").point(lambda value: 255 if value >= AVATAR["visibleAlphaThreshold"] else 0).getbbox()
    if base.size != AVATAR_SIZE or bounds != tuple(AVATAR["visibleBounds"].values()):
        raise ValueError("The configured canvas or visible bounds do not match the avatar.")
    image.alpha_composite(base)
    draw = ImageDraw.Draw(image)
    draw.rectangle(bounds, outline="#78556a", width=2)
    for column in range(1, 5):
        draw.line([(row[column], row[0]) for row in AVATAR["legContoursPixels"]], fill="#367879", width=2)
    landmarks = sorted(body_landmarks().items(), key=lambda item: item[1][1])
    for left in (True, False):
        label_y = 0
        for name, (x, y) in landmarks:
            if (x < AVATAR["bootCenterX"]) != left:
                continue
            label_y = max(y, label_y + 19)
            colour = "#f4b84a" if name in AVATAR["occludedLandmarks"] else "#fff4e6"
            draw.line((x, y, 150 if left else 615, label_y), fill="#73586e", width=2)
            draw.ellipse((x - 4, y - 4, x + 4, y + 4), fill=colour, outline="#503345", width=2)
            draw.text((11 if left else 620, label_y - 8), name, fill="#503345", font_size=15)
    return image


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="Write an annotated calibration PNG for development.")
    parser.add_argument("--length-lines", action="store_true", help="Show the anatomical length reference lines.")
    parser.add_argument("--occlusion-directory", type=Path, help="Also write the Studio base and garment masks.")
    args = parser.parse_args()
    canvas = calibration_preview()
    (length_overlay(avatar_photo()) if args.length_lines else canvas).save(args.output)
    if args.occlusion_directory:
        mask = Image.new("LA", AVATAR_SIZE, (255, 255))
        for name, alpha in (("base-visibility.png", _base().getchannel("A")),
                            ("garment-visibility.png", garment_visibility())):
            mask.putalpha(alpha)
            mask.save(args.occlusion_directory / name)
