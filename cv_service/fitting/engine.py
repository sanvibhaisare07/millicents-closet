"""Fit processed garment pixels independently of recognition or Studio layout."""
from dataclasses import dataclass
from datetime import datetime, timezone
from io import BytesIO
import json
from time import perf_counter

import numpy as np
from PIL import Image, UnidentifiedImageError

from ..config import OUTPUT_EDGE
from ..images import png_bytes
from .calibration import AVATAR, AVATAR_SIZE, ROOT
from .landmarks import extract
from .mesh import Mesh, build_mesh, fitting_image
from .profiles import FitError, PROFILES

ALGORITHM = json.loads((ROOT / "lib/fitting/engine.json").read_text(encoding="utf-8"))


@dataclass
class FittedGarment:
    image: Image.Image
    mesh: Mesh
    metadata: dict

    @property
    def png(self) -> bytes:
        return png_bytes(self.image)


def read_png(data: bytes, mode: str) -> Image.Image:
    try:
        with Image.open(BytesIO(data), formats=["PNG"]) as image:
            if max(image.size) > OUTPUT_EDGE or getattr(image, "n_frames", 1) != 1:
                raise FitError("The processed image has an unsupported size or frame count.")
            if mode == "RGBA" and "A" not in image.getbands() and "transparency" not in image.info:
                raise FitError("The processed garment has no transparency channel.")
            return image.convert(mode)
    except (OSError, UnidentifiedImageError, Image.DecompressionBombError) as error:
        raise FitError("The processed garment or mask could not be read as a PNG.") from error


def fit_garment(processed: bytes, segmentation: bytes, profile: str, correction: dict | None = None) -> FittedGarment:
    start = perf_counter()
    if profile not in PROFILES:
        raise FitError("This garment type does not have a fitting profile.")
    cutout = read_png(processed, "RGBA")
    alpha = read_png(segmentation, "L")
    if cutout.size != alpha.size or cutout.getchannel("A").tobytes() != alpha.tobytes():
        raise FitError("The processed image and mask do not match. Reprocess the garment photo first.")
    coverage = (np.asarray(alpha) >= 128).mean()
    if not .015 < coverage < .995:
        raise FitError("The mask does not isolate a garment from its background.")
    shape = extract(alpha, profile, correction)
    mesh = build_mesh(shape, profile)
    fitted, validation = fitting_image(cutout, mesh)
    metadata = {
        "profile": profile,
        "avatarVersion": AVATAR["version"],
        "algorithmVersion": ALGORITHM["tankVersion" if profile == "tank" else "version"],
        "sourceSize": list(cutout.size),
        "sourceLandmarks": {key: (value / cutout.size).round(6).tolist() for key, value in mesh.source_landmarks.items()},
        "targetLandmarks": {key: (value / AVATAR_SIZE).round(6).tolist() for key, value in mesh.target_landmarks.items()},
        "landmarkMethod": "manual" if correction is not None else "silhouette",
        "validation": {**validation, "foregroundCoverage": round(float(coverage), 4)},
        "elapsedMs": round((perf_counter() - start) * 1000),
        "processedAt": datetime.now(timezone.utc).isoformat(),
    }
    return FittedGarment(fitted, mesh, metadata)
