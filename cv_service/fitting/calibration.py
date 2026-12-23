"""Read the calibration shared with Studio and inspect its original canvas."""
import argparse
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
AVATAR = json.loads((ROOT / "lib/fitting/avatar.json").read_text(encoding="utf-8"))
AVATAR_SIZE = (AVATAR["width"], AVATAR["height"])


def body_landmarks() -> dict[str, tuple[float, float]]:
    width, height = AVATAR_SIZE
    return {name: (x * width, y * height) for name, (x, y) in AVATAR["landmarks"].items()}


def avatar_photo() -> Image.Image:
    data = (ROOT / AVATAR["assetPath"]).read_bytes()
    if sha256(data).hexdigest() != AVATAR["assetSha256"]:
        raise ValueError("The avatar changed. Measure and version its calibration again.")
    with Image.open(BytesIO(data)) as photo:
        return photo.convert("RGBA")


def garment_visibility() -> Image.Image:
    """Convert white protection to garment alpha, excluding the thighs and rear hair."""
    regions = Image.new("L", AVATAR_SIZE)
    draw = ImageDraw.Draw(regions)
    for outline in AVATAR["foregroundBodyOutlinesPixels"]:
        draw.polygon([tuple(point) for point in outline], fill=255)
    visible = Image.new("L", AVATAR_SIZE, 255)
    for name in AVATAR["occlusionMasks"]:
        with Image.open((ROOT / AVATAR["assetPath"]).parent / name) as mask:
            if mask.size != AVATAR_SIZE:
                raise ValueError("The protection mask must match the full avatar canvas.")
            # Remove near-white/black WebP noise while retaining soft edges.
            matte = mask.convert("L").point(lambda value: 255 if value >= 247 else 0 if value <= 8 else value)
            protected = ImageChops.multiply(regions, matte)
            visible = ImageChops.subtract(visible, protected)
    return visible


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
    parser.add_argument("--occlusion-directory", type=Path, help="Also write the Studio garment visibility mask.")
    args = parser.parse_args()
    calibration_preview().save(args.output)
    if args.occlusion_directory:
        mask = Image.new("LA", AVATAR_SIZE, (255, 255))
        mask.putalpha(garment_visibility())
        mask.save(args.occlusion_directory / "garment-visibility.png")
