"""Recover intact source crops for exact copies of bundled cutouts."""
from functools import lru_cache
from hashlib import sha256
from pathlib import Path

_SAMPLES = Path(__file__).resolve().parents[1] / "assets/millicents-closet-assets/clothing"


@lru_cache(maxsize=1)
def _bundled_sources() -> dict[str, Path | None]:
    pairs: dict[str, Path | None] = {}
    for cutout in (_SAMPLES / "cutouts").glob("*.png"):
        source = _SAMPLES / "thumbnails" / cutout.name
        if source.is_file():
            digest = sha256(cutout.read_bytes()).hexdigest()
            # Identical exports cannot distinguish two originals.
            pairs[digest] = None if digest in pairs else source
    return pairs


def intact_bundled_source(upload: bytes) -> bytes | None:
    source = _bundled_sources().get(sha256(upload).hexdigest())
    if source is None:
        return None
    return source.read_bytes()
