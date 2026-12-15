"""Validate and decode user-supplied photograph bytes."""
from io import BytesIO

from PIL import Image, ImageOps, UnidentifiedImageError

from .config import MAX_BYTES, MAX_DIMENSION, MAX_PIXELS, OUTPUT_EDGE


class PhotoError(ValueError):
    pass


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
            oriented = ImageOps.exif_transpose(image).convert("RGBA")
            oriented.thumbnail((OUTPUT_EDGE, OUTPUT_EDGE), Image.Resampling.LANCZOS)
            return oriented
    except (UnidentifiedImageError, OSError, SyntaxError, Image.DecompressionBombError) as error:
        raise PhotoError("The JPEG, PNG, or WebP photo could not be decoded.") from error


def png_bytes(image: Image.Image) -> bytes:
    output = BytesIO()
    image.save(output, "PNG", compress_level=4)
    return output.getvalue()
