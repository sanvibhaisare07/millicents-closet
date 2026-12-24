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
from ..segmentation import shoulder_structure
from .surfaces import front_surface
from .coverage import inspect_coverage
from .calibration import AVATAR, AVATAR_SIZE, ROOT
from .landmarks import extract
from .lower import PANTS, SKIRTS, lower_mesh, refine_inseam
from .mesh import Mesh, build_mesh, fitting_image, project_node
from .profiles import FitError, SLEEVED_PROFILES
from .proportions import measure
from .bodice import BODICES, OUTER, bodice_mesh, underlayer_outline
from .sleeve_mesh import build_sleeved_mesh
from .sleeves import extract_sleeves

ALGORITHM = json.loads((ROOT / "lib/fitting/engine.json").read_text(encoding="utf-8"))
STRAP_PROFILES = {"Spaghetti Straps": "camisole", "Wide Shoulder Straps": "tank", "Strapless": "strapless"}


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
                raise FitError("The processed image has an unsupported size or frame count.", "segmentation")
            if mode == "RGBA" and "A" not in image.getbands() and "transparency" not in image.info:
                raise FitError("The processed garment has no transparency channel. Reprocess the photo in Wardrobe.", "segmentation")
            return image.convert(mode)
    except (OSError, UnidentifiedImageError, Image.DecompressionBombError) as error:
        raise FitError("The cutout or mask could not be read. Reprocess the photo in Wardrobe.", "segmentation") from error


def garment_mesh(alpha: Image.Image, profile: str, correction: dict | None, hints=None) -> tuple[str, Mesh]:
    def contour(shape, family):
        return build_mesh(shape, family, measure(alpha, family, shape.landmarks, hints=hints))

    def articulated(shape, family="tee"):
        rows = dict(shape.rows)
        if shape.neckline is not None:
            rows["neckline"] = shape.neckline
        plan = measure(alpha, family, rows, sleeves=shape.sleeves, hints=hints)
        return build_sleeved_mesh(shape, plan, off_shoulder=family == "off-shoulder")

    if profile in BODICES | PANTS | SKIRTS | {"bottom"}:
        if correction is not None:
            raise FitError("This profile requires automatic garment landmarks.")
        if profile in BODICES:
            return profile, bodice_mesh(alpha, profile, hints)
        return profile, lower_mesh(alpha, profile, hints=hints)
    if correction is not None:
        if profile in {"auto", "off-shoulder"}:
            raise FitError("This profile requires automatic garment landmarks.")
        return profile, contour(extract(alpha, profile, correction), profile)

    if profile in SLEEVED_PROFILES:
        off_shoulder = profile == "off-shoulder"
        sleeves = extract_sleeves(alpha, off_shoulder=off_shoulder)
        return profile, articulated(sleeves, profile)

    if profile == "auto":
        try:
            sleeves = extract_sleeves(alpha)
        except FitError:
            resolved = STRAP_PROFILES.get(shoulder_structure(alpha))
            if not resolved:
                raise FitError("The garment outline does not show two sleeves, clear straps, or an intact strapless neckline.") from None
            return resolved, contour(extract(alpha, resolved), resolved)
        return "tee", articulated(sleeves)

    try:
        shape = extract(alpha, profile)
    except FitError as original_error:
        if profile != "tank":
            raise
        try:
            sleeves = extract_sleeves(alpha)
        except FitError:
            raise original_error from None
        return "tee", articulated(sleeves)
    return profile, contour(shape, profile)


def fit_garment(processed: bytes, segmentation: bytes, profile: str, correction: dict | None = None,
                hints: dict | None = None) -> FittedGarment:
    start = perf_counter()
    if profile not in ALGORITHM["versions"]:
        raise FitError("This garment type does not have a fitting profile.", "structure")
    cutout = read_png(processed, "RGBA")
    alpha = read_png(segmentation, "L")
    if cutout.size != alpha.size or cutout.getchannel("A").tobytes() != alpha.tobytes():
        raise FitError("The processed image and mask do not match. Reprocess the garment photo first.", "segmentation")
    coverage = (np.asarray(alpha) >= 128).mean()
    if not .015 < coverage < .995:
        raise FitError("The mask does not isolate a garment from its background. Reprocess the photo in Wardrobe.", "segmentation")
    if profile in PANTS | {"bottom"}:
        cutout = refine_inseam(cutout)
        alpha = cutout.getchannel("A")
    resolved, mesh = garment_mesh(alpha, profile, correction, hints)
    front, rear = front_surface(cutout, resolved, mesh.source_landmarks)
    if resolved == "tee" and rear.getbbox() and "neckline" in mesh.source_landmarks:
        # Replace the rear edge used for initial detection with the visible seam.
        seam = mesh.source_landmarks["neckline"].copy()
        for point in seam:
            column = np.flatnonzero(np.asarray(rear)[:, round(point[0])])
            if len(column):
                point[1] = column[-1] + 1
        mesh.source_landmarks["neckline"] = seam
        mesh.target_landmarks["neckline"] = np.array([
            project_node(point, mesh.source, mesh.target, mesh.triangles) for point in seam])
        if mesh.proportions:
            m = mesh.proportions.measurements
            m["necklineToHem"] = float(m["hemY"] - seam[:, 1].mean())
    try:
        fitted, validation = fitting_image(front, mesh)
        if mesh.proportions:
            validation["coverage"] = inspect_coverage(front, fitted, mesh)
    except FitError as error:
        raise FitError(str(error), "transformation") from error
    metadata = {
        "profile": profile,
        **({"resolvedProfile": resolved} if resolved != profile else {}),
        "avatarVersion": AVATAR["version"],
        "algorithmVersion": ALGORITHM["versions"][profile],
        "sourceSize": list(cutout.size),
        "sourceLandmarks": {key: (value / cutout.size).round(6).tolist() for key, value in mesh.source_landmarks.items()},
        "targetLandmarks": {key: (value / AVATAR_SIZE).round(6).tolist() for key, value in mesh.target_landmarks.items()},
        "landmarkMethod": "manual" if correction is not None else "silhouette",
        **({"sleeveRegions": 2} if mesh.region_lengths else {}),
        "validation": {**validation, "foregroundCoverage": round(float(coverage), 4)},
        "elapsedMs": round((perf_counter() - start) * 1000),
        "processedAt": datetime.now(timezone.utc).isoformat(),
    }
    if mesh.proportions:
        method = "strap-ridges" if resolved == "camisole" else rear.info.get("method", "paired-binding")
        metadata["surface"] = {"method": method if rear.getbbox() else "source-alpha",
                               "rearBounds": rear.getbbox(), "rearPixels": int((np.asarray(rear) >= 128).sum())}
        metadata["structure"] = mesh.proportions.structure
        metadata["measurements"] = mesh.proportions.measurements
    if mesh.lower:
        metadata.update(mesh.lower)
    if profile == "asymmetric":
        neck = mesh.target_landmarks["neckline"]
        midpoint = neck[:, 0].mean()
        center = AVATAR["landmarks"]["waistCenter"][0]*AVATAR_SIZE[0]
        metadata["structure"] = {"family": "asymmetric", "category": "Tops",
                                 "subcategory": (hints or {}).get("subcategory"),
                                 "attachment": "neck" if abs(midpoint-center) < 36 else
                                 "left" if midpoint < center else "right",
                                 "targetHemY": float(mesh.target_landmarks["hem"][:, 1].mean())}
    if profile in OUTER:
        outline = underlayer_outline(fitted, mesh)
        if outline:
            metadata["underlayerOutline"] = outline
    return FittedGarment(fitted, mesh, metadata)
