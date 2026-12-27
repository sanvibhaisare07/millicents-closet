"""Fit processed garment pixels independently of recognition or Studio layout."""
from dataclasses import dataclass, replace
from datetime import datetime, timezone
from io import BytesIO
import json
from time import perf_counter

import numpy as np
from PIL import Image, ImageChops, UnidentifiedImageError

from ..structure import describe_mask
from ..config import OUTPUT_EDGE
from ..images import png_bytes
from ..segmentation import isolated_surface, possible_wearer, shoulder_structure
from .contours import strapped_dress, upper_kind, upper_mesh
from .edges import clean_edges
from .wearable import Wearable, wearable_surface
from .occlusion import band_height, composition_guides, conceal_returns, quality_gates
from .coverage import inspect_coverage, inspect_support
from .calibration import AVATAR, AVATAR_SIZE, ROOT, body_landmarks
from .hanging import hanging_mesh, outline
from .landmarks import extract
from .lower import PANTS, SKIRTS, lower_mesh
from .mesh import Mesh, build_mesh, fitting_image
from .profiles import fitting_stage, FitError, SLEEVED_PROFILES
from .construction import describe, structural_record
from .proportions import measure
from .bodice import BODICES, DRESSES, OUTER, bodice_mesh, observed_front, underlayer_outline
from .sleeve_mesh import build_sleeved_mesh
from .sleeves import extract_sleeves

ALGORITHM = json.loads((ROOT / "lib/fitting/engine.json").read_text(encoding="utf-8"))
STRAP_PROFILES = {"Spaghetti Straps": "camisole", "Wide Shoulder Straps": "tank", "Strapless": "strapless"}


@dataclass
class FittedGarment:
    image: Image.Image
    mesh: Mesh
    metadata: dict
    wearable: Wearable
    before_occlusion: Image.Image
    hidden: Image.Image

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


def garment_mesh(alpha: Image.Image, profile: str, correction: dict | None, hints=None, binding=None) -> tuple[str, Mesh]:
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
        return profile, lower_mesh(alpha, profile, hints=hints, binding=binding)
    if correction is not None:
        if profile in {"auto", "off-shoulder"}:
            raise FitError("This profile requires automatic garment landmarks.")
        return profile, contour(extract(alpha, profile, correction), profile)

    if profile in {"tee", "auto"}:
        box = outline(alpha)
        if box and box[3] <= .93*box[2]:
            return "tee", hanging_mesh(alpha, "tee", hints or {})

    if profile in SLEEVED_PROFILES:
        off_shoulder = profile == "off-shoulder"
        try:
            sleeves = extract_sleeves(alpha, off_shoulder=off_shoulder)
        except FitError:
            if outline(alpha, off_shoulder):
                return profile, hanging_mesh(alpha, profile, hints or {})
            raise
        return profile, articulated(sleeves, profile)

    if profile == "auto":
        try:
            sleeves = extract_sleeves(alpha)
        except FitError:
            if outline(alpha):
                return "tee", hanging_mesh(alpha, "tee", hints or {})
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
            if outline(alpha):
                return "tee", hanging_mesh(alpha, "tee", hints or {})
            raise original_error from None
        return "tee", articulated(sleeves)
    return profile, contour(shape, profile)


def anatomical_details(front, mesh):
    """Observed edge and attachment coordinates, separate from editable control rows."""
    solid = np.asarray(front.getchannel("A")) >= 128
    rows = mesh.source_landmarks
    mid = round(rows["bust"][:, 0].mean())
    span = np.ptp(rows["bust"][:, 0])
    details = {}
    def mark(name, x, lower):
        ys = np.flatnonzero(solid[:, x])
        if len(ys):
            details[name] = [int(x), int(ys[-1 if lower else 0])]
    mark("neckCenter", mid, False)
    mark("hemCenter", mid, True)
    for side, direction in enumerate((-1, 1)):
        label = "Left" if side == 0 else "Right"
        mark("frontHem"+label, round(mid+direction*.36*span), True)
        if mesh.region_lengths:
            start = sum(mesh.region_lengths[:side])
            stop = start+mesh.region_lengths[side]
            panel = mesh.triangles[start:stop]
            # Each station owns a pair. A radial fan shares the
            # underarm so its last duplicate pivot is never indexed.
            first, last = int(np.min(panel)), int(np.max(panel))
            sections = mesh.source[first:last+1+(last-first+1)%2].reshape(-1, 2, 2)
            fan = np.allclose(sections[:, 1], sections[0, 1])
            details["cuff"+label] = sections[-1 if fan else -2].round(2).tolist()
            if not fan:
                details["sleeveBend"+label] = sections[len(sections)//2].round(2).tolist()
    return details


def render_checked(wearable, alpha, mesh):
    projection = Image.new("L", AVATAR_SIZE)
    raw, validation = fitting_image(wearable.image, mesh, interior=wearable.interior, projected=projection)
    with fitting_stage("occlusion"):
        fitted, hidden = conceal_returns(raw, projection, mesh.panel_kind)
    with fitting_stage("composition"):
        guides = composition_guides(fitted, mesh)
    validation["coverage"] = (inspect_coverage(wearable.image, fitted, mesh) if mesh.proportions else
                              inspect_support(fitted, mesh, guides))
    validation["quality"] = quality_gates(wearable, fitted, validation, hidden, alpha)
    validation.update(processed=True, geometricallyValidated=validation["quality"]["status"] == "passed",
                      visuallyVerified=False)
    return raw, fitted, hidden, validation, guides


def reseat_neck(mesh, actual):
    """One bounded correction for a slightly raised front. Pin the bust and all lower rows."""
    neck = str(mesh.proportions.structure.get("neckline") or "").lower()
    base = body_landmarks()["neckBase"][1]
    if "high" in neck or "turtle" in neck or not base-26 <= actual < base-15:
        return None

    def lower(points):
        moved = points.copy()
        moved[:, 1] += min(12, base-10-actual)*np.clip((base+80-points[:, 1])/90, 0, 1)
        return moved

    return replace(mesh, target=lower(mesh.target),
                   target_landmarks={name: lower(points) for name, points in mesh.target_landmarks.items()})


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
    if profile in DRESSES and correction is None:
        cutout.putalpha(isolated_surface(alpha))
    panel = upper_kind(alpha) if correction is None and profile in {
        "tee", "camisole", "auto", "strapless", "tank", "off-shoulder", "asymmetric"} else None
    surface_profile = profile
    if profile == "strapless" and correction is None and "corset" in str((hints or {}).get("subcategory")).lower():
        # Corsets may have straps. Require actual paired shoulder bands
        # and a neckline before choosing the strapped construction.
        for candidate in ("camisole", "tank"):
            try:
                extract(alpha, candidate)
            except FitError:
                continue
            surface_profile = candidate
            break
    with fitting_stage("surface"):
        # Stored masks can predate the recognition guard.
        if possible_wearer(alpha) or ((hints or {}).get("verifyCollar") and panel not in {"halter", "neck band"}):
            raise FitError("The cutout may include a person. Use a front view of the garment by itself.", "structure")
        wearable = wearable_surface(cutout, "panel" if panel else surface_profile, correction, hints)
        wearable.image, wearable.evidence["edges"] = clean_edges(wearable.image, cutout)
    front = wearable.image
    visible = ImageChops.subtract(front.getchannel("A"), wearable.interior)
    binding = None
    if profile in PANTS | SKIRTS | {"bottom"}:
        solid = np.asarray(visible) >= 128
        top = solid.argmax(axis=0)
        x = np.flatnonzero(solid.any(axis=0) & (top <= np.where(solid)[0].min()+.08*np.ptp(np.where(solid)[1])))
        if len(x) > 32:
            binding = band_height(front, x, top[x])
    dress = (strapped_dress(visible, profile, hints or {})
             if profile in DRESSES-{"jumpsuit"} and correction is None else None)
    if dress:
        resolved, mesh = profile, dress
    elif panel:
        resolved, mesh = profile, upper_mesh(visible, panel)
    else:
        resolved, mesh = garment_mesh(visible, surface_profile, correction, hints, binding)
    try:
        raw, fitted, hidden, validation, guides = render_checked(wearable, alpha, mesh)
        if correction is None and mesh.proportions and "neck exposure" in validation["quality"]["review"]:
            trial = reseat_neck(mesh, validation["coverage"]["centerNeckY"])
            if trial is not None:
                attempt = {"rule": "neck exposure", "accepted": False}
                try:
                    candidate = render_checked(wearable, alpha, trial)
                    new, old = candidate[3], validation
                    if (set(new["quality"]["review"]) < set(old["quality"]["review"]) and
                            new["maxAnisotropy"] <= old["maxAnisotropy"]*1.1):
                        mesh = trial
                        raw, fitted, hidden, validation, guides = candidate
                        attempt["accepted"] = True
                except FitError as error:
                    attempt["reason"] = str(error)
                validation["correction"] = attempt
    except FitError as error:
        error.kind = "transformation"
        raise
    metadata = {
        "constructionEvidence": describe_mask(alpha, hints),
        "composition": guides,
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
    metadata["surface"] = wearable.evidence
    if mesh.proportions:
        metadata["detailPixels"] = anatomical_details(front, mesh)
        metadata["structure"] = mesh.proportions.structure
        metadata["measurements"] = mesh.proportions.measurements
    if mesh.lower:
        metadata.update(mesh.lower)
    if mesh.panel_kind:
        metadata["panelKind"] = mesh.panel_kind
        metadata["detailPixels"] = anatomical_details(front, mesh)
        metadata["structure"] = {"family": mesh.panel_kind, "category": "Tops",
                                 "subcategory": (hints or {}).get("subcategory"),
                                 "targetHemY": int(validation["alphaBounds"][3]),
                                 "fit": (hints or {}).get("fit")}
    if profile == "asymmetric" or mesh.panel_kind == "one shoulder":
        neck = mesh.target_landmarks["neckline"]
        midpoint = neck[:, 0].mean()
        center = AVATAR["landmarks"]["waistCenter"][0]*AVATAR_SIZE[0]
        metadata["structure"] = {"family": "asymmetric", "category": "Tops",
                                 "subcategory": (hints or {}).get("subcategory"),
                                 "attachment": "neck" if abs(midpoint-center) < 36 else
                                 "left" if midpoint < center else "right",
                                 "targetHemY": float(mesh.target_landmarks["hem"][:, 1].mean())}
    if profile in DRESSES:
        marks = mesh.target_landmarks
        metadata["structure"] = {"family": profile, "category": "Dresses",
                                 "subcategory": (hints or {}).get("subcategory"),
                                 "targetHemY": int(validation["alphaBounds"][3]),
                                 "targetWaistY": round(float(marks["waist"][:, 1].mean())),
                                 "continuousWaist": True,
                                 "fit": (hints or {}).get("fit"),
                                 "legSilhouette": metadata.get("legConstruction", {}).get("legSilhouette")}
    if profile in OUTER:
        metadata["structure"] = {
            "family": profile, "category": "Outerwear", "subcategory": (hints or {}).get("subcategory"),
            "frontSurface": observed_front(visible), "targetHemY": int(validation["alphaBounds"][3]),
            "fit": (hints or {}).get("fit"),
        }
        outline = underlayer_outline(fitted, mesh)
        if outline:
            metadata["underlayerOutline"] = outline
    structure = metadata.setdefault("structure", {"family": resolved})
    metadata["estimated"] = describe(structure, hints or {}, wearable.evidence, correction is not None)
    structural_record(structure, hints or {}, metadata.get("measurements", {}),
                      metadata["sourceLandmarks"], metadata["estimated"])
    return FittedGarment(fitted, mesh, metadata, wearable, raw, hidden)
