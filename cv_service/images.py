"""Validate and decode user-supplied photograph bytes."""
from io import BytesIO

from PIL import Image, ImageCms, ImageOps, UnidentifiedImageError

from .config import MAX_BYTES, MAX_DIMENSION, MAX_PIXELS, OUTPUT_EDGE


class PhotoError(ValueError):
    pass


def to_srgb(image: Image.Image) -> Image.Image:
    result = image.convert("RGBA")
    profile = image.info.get("icc_profile")
    if profile:
        try:
            source = ImageCms.getOpenProfile(BytesIO(profile))
            pixels = image if image.mode in {"RGB", "CMYK", "L"} else image.convert("RGB")
            if image.mode == "LA":
                pixels = image.getchannel("L")
            converted = ImageCms.profileToProfile(pixels, source, ImageCms.createProfile("sRGB"), outputMode="RGB")
            converted.putalpha(result.getchannel("A"))
            result = converted
        except (OSError, ImageCms.PyCMSError):
            # Keep the decoded pixels if the embedded profile cannot be applied.
            pass
    result.info.pop("icc_profile", None)
    return result


def decode_photo(data: bytes) -> Image.Image:
    if not data or len(data) > MAX_BYTES:
        raise PhotoError("The photo must be non-empty and at most 10 MB.")
    try:
        with Image.open(BytesIO(data), formats=["JPEG", "PNG", "WEBP"]) as image:
            width, height = image.size
            if max(width, height) > MAX_DIMENSION or width * height > MAX_PIXELS:
                raise PhotoError("The photo exceeds the dimension or pixel limit.")
            if getattr(image, "n_frames", 1) != 1:
                raise PhotoError("Choose a still photograph.")
            image.verify()
        with Image.open(BytesIO(data), formats=["JPEG", "PNG", "WEBP"]) as image:
            oriented = to_srgb(ImageOps.exif_transpose(image))
            oriented.thumbnail((OUTPUT_EDGE, OUTPUT_EDGE), Image.Resampling.LANCZOS)
            return oriented
    except (UnidentifiedImageError, OSError, SyntaxError, Image.DecompressionBombError) as error:
        raise PhotoError("The JPEG, PNG, or WebP photo could not be decoded.") from error


def png_bytes(image: Image.Image) -> bytes:
    output = BytesIO()
    image.save(output, "PNG", compress_level=4)
    return output.getvalue()
