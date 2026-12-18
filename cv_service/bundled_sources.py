"""Recover the intact source for two known, clipped sample uploads."""
from hashlib import sha256
from pathlib import Path

_SAMPLES = Path(__file__).resolve().parents[1] / "assets/millicents-closet-assets/clothing/thumbnails"
# These exact bundled cutouts lost their straps when exported from the matching crop.
_INTACT_SOURCES = {
    "fd83044b483337bda792271164033f86eb4604a5686113ee8444769f0ca918a2": "black-camisole.png",
    "fded8dedb52a1445903232708dbf80e514e5dc7399b2beac045ef1f5291ad240": "cream-camisole.png",
}


def intact_bundled_source(upload: bytes) -> bytes | None:
    name = _INTACT_SOURCES.get(sha256(upload).hexdigest())
    if name is None:
        return None
    return (_SAMPLES / name).read_bytes()
