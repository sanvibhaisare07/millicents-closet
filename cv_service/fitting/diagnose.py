"""Create local source, mask, landmarks, mesh, and preview diagnostics for one fitting."""
import argparse
from html import escape
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageOps

from .calibration import avatar_photo, calibration_preview, garment_visibility, length_anchors, length_overlay
from .engine import ALGORITHM, fit_garment
from .profiles import FitError, PROFILES
from .proportions import fitting_hints


def annotated(image, landmarks, mesh_nodes, triangles, regions=()):
    canvas = Image.new("RGBA", image.size, "#ddd3ca")
    canvas.alpha_composite(image.convert("RGBA"))
    draw = ImageDraw.Draw(canvas)
    sleeve_end = sum(regions[:2])
    for index, triangle in enumerate(triangles):
        points = [tuple(mesh_nodes[index]) for index in (*triangle, triangle[0])]
        colour = "#287281" if regions and index < regions[0] else "#8b681c" if index < sleeve_end else "#a86880"
        draw.line(points, fill=colour, width=1)
    for label, points in landmarks.items():
        for x, y in points:
            draw.ellipse((x - 3, y - 3, x + 3, y + 3), outline="#2c1835", fill="#ffedb0", width=1)
        x, y = points[0]
        draw.text((max(0, x - 10), y - 13), label, fill="#2c1835", stroke_width=1, stroke_fill="#f4ead8")
    return canvas


def avatar_preview(layer: Image.Image) -> Image.Image:
    """Match Studio's garment mask without painting the avatar a second time."""
    visible = layer.copy()
    visible.putalpha(ImageChops.multiply(layer.getchannel("A"), garment_visibility()))
    return Image.alpha_composite(avatar_photo(), visible)


def outfit_views(output, result, bottom, tucked):
    metadata = json.loads((bottom / "result.json").read_text(encoding="utf-8"))
    lower = metadata["structure"]
    upper = result.metadata["structure"]
    if lower.get("category") != "Bottoms" or metadata["avatarVersion"] != result.metadata["avatarVersion"]:
        raise ValueError("Choose a bottom inspected on the same avatar.")
    waist = lower["targetWaistY"]
    tucked = tucked and upper["targetHemY"] >= waist-12
    overlap = tucked or (lower["waistRise"] == "high" and
                         upper.get("targetRange") in ("micro-cropped", "cropped", "waist-length")
                         and upper["targetHemY"] >= waist-12)
    with Image.open(bottom / "fitted.png") as image:
        pants = image.convert("RGBA")
    shirt = result.image.copy()
    shirt.save(output / "top.png")
    pants.save(output / "bottom.png")
    if shirt.size != pants.size:
        raise ValueError("Garment layers do not share the same canvas.")
    w, h = shirt.size
    span = result.metadata.get("composition", {}).get("torsoSpan")
    edge = metadata.get("composition", {}).get("waistEdge")
    visibility = Image.new("L", shirt.size, 255)
    if overlap and edge and span:
        left, right = span
        if not tucked:
            left, right = max(left, edge[0][0]), min(right, edge[-1][0])
        arm = result.metadata["targetLandmarks"].get("armpit")
        hem = result.metadata["targetLandmarks"].get("hem")

        def side(index, x):
            boundary = result.metadata["composition"].get("sleeveBoundary")
            if tucked and boundary:
                points = np.array([row[index] for row in boundary])
                y = edge[index][1]
                if points[0, 1] <= y < points[-1, 1]:
                    contact = np.interp(y, points[:, 1], points[:, 0])
                    return [(contact, y), *map(tuple, points[points[:, 1] > y]), (x, points[-1, 1]+.003)]
            # On a dropped sleeve the cuff may fall below a high waist.
            # Start the cut at the underarm and taper toward the hem.
            bx, y = edge[index]
            if (tucked and arm and hem and arm[index][1] < y-.012 and
                    abs(bx-x) > .04 and hem[index][1] >= y-.012):
                drop = min(.024, .85*(y-arm[index][1]))
                return [(x+.45*(bx-x), y-.19*drop), (x+.26*(bx-x), y-.47*drop), (x, y-drop)]
            if tucked and arm and hem and hem[index][1] > arm[index][1] > edge[index][1]:
                return [tuple(arm[index]), (x, hem[index][1])]
            return [(x, edge[index][1])]
        seam = [*reversed(side(0, left)), *[(x, y) for x, y in edge if left < x < right],
                *side(-1, right), (right, 1), (left, 1)]
        ImageDraw.Draw(visibility).polygon([(x*w, y*h) for x, y in seam], fill=0)
    elif overlap:
        visibility = ImageOps.invert(pants.getchannel("A"))
    visibility.save(output / "outfit-visibility.png")
    ImageChops.multiply(shirt.getchannel("A"), pants.getchannel("A")).save(output / "waist-overlap.png")
    shirt.putalpha(ImageChops.multiply(shirt.getchannel("A"), visibility))
    outfit = avatar_preview(Image.alpha_composite(pants, shirt))
    outfit.save(output / "outfit.png")
    draw = ImageDraw.Draw(outfit)
    if edge:
        draw.line([(x*w, y*h) for x, y in edge], fill="#2f83a0", width=3)
    if span:
        alpha = result.image.getchannel("A")
        hem = []
        for x in range(round(w*span[0]), round(w*span[1]), 2):
            bounds = alpha.crop((x, 0, x+1, h)).point(lambda a: 255 if a >= 128 else 0).getbbox()
            if bounds:
                hem.append((x, bounds[-1]-1))
        if len(hem) > 1:
            draw.line(hem, fill="#c63c68", width=3)
    outfit.save(output / "boundaries.png")
    return {"backToFront": ["bottom", "visible top"], "waistbandInFront": overlap, "tucked": tucked,
            "hem": "rose", "waistband": "blue"}


def strain_overlay(result):
    """Axis ratio of the source-to-avatar Jacobian on each individual triangle."""
    mesh = result.mesh
    base = avatar_preview(result.image)
    overlay = Image.new("RGBA", base.size)
    draw = ImageDraw.Draw(overlay)
    for triangle in mesh.triangles:
        src = mesh.source[list(triangle)]
        dst = mesh.target[list(triangle)]
        transform = (dst[1:]-dst[0]).T @ np.linalg.inv((src[1:]-src[0]).T)
        major, minor = np.linalg.svd(transform, compute_uv=False)
        ratio = major/minor
        colour = (200, 45, 45, 165) if ratio >= 3 else (232, 160, 34, 145) if ratio >= 2 else (21, 161, 141, 100)
        draw.polygon(list(map(tuple, dst)), fill=colour, outline=(40, 33, 45, 140))
    overlay.putalpha(ImageChops.multiply(overlay.getchannel("A"), result.image.getchannel("A")))
    return Image.alpha_composite(base, overlay)


def inspection(output, result, cutout, original, bottom=None, tucked=False, baseline=None, recognition=None):
    family = result.metadata.get("resolvedProfile", result.metadata["profile"])
    surface = result.wearable
    front, rear = surface.image, surface.rear
    surface.interior.save(output / "interior.png")
    surface.openings.save(output / "openings.png")
    front.save(output / "wearable.png")
    ImageChops.subtract(front.getchannel("A"), surface.interior).save(output / "front-mask.png")
    front.getchannel("A").save(output / "refined-alpha.png")
    result.before_occlusion.save(output / "before-occlusion.png")
    result.hidden.save(output / "hidden-interior.png")
    visibility = garment_visibility()
    ImageChops.lighter(ImageOps.invert(visibility), result.hidden).save(output / "body-occlusion.png")
    visible = result.image.copy()
    visible.putalpha(ImageChops.multiply(visible.getchannel("A"), visibility))
    visible.save(output / "after-occlusion.png")
    rear.save(output / "rear-mask.png")
    layer = ImageChops.multiply(result.image.getchannel("A"), garment_visibility())
    base = avatar_photo().getchannel("A")
    ImageChops.multiply(base, layer).save(output / "body-coverage.png")
    ImageChops.multiply(base, ImageOps.invert(layer)).save(output / "visible-base.png")
    length_overlay(avatar_preview(result.image)).save(output / "length-lines.png")
    files = (["original"] if original else []) + [
        "processed", "mask", "front-mask", "rear-mask", "interior", "openings", "wearable", "refined-alpha", "source-mesh", "target-mesh",
        "before-occlusion", "hidden-interior", "body-occlusion", "after-occlusion",
        "avatar-landmarks", "length-lines", "fitted", "body-coverage", "visible-base", "preview"]
    strain_overlay(result).save(output / "stretch.png")
    files.insert(files.index("target-mesh")+1, "stretch")
    if baseline:
        with Image.open(baseline) as previous:
            previous.convert("RGBA").save(output / "previous-preview.png")
        files.insert(files.index("preview"), "previous-preview")
    supports = {name: pair for name, pair in result.metadata["targetLandmarks"].items()
                if name in ("shoulder", "neckline", "bust", "waistband", "hip", "waist")}
    details = {"anchorsPx": length_anchors(), "supportPoints": supports,
               "recognition": recognition or "No classifier scores supplied",
               "estimates": result.metadata.get("estimated"), **result.metadata}
    if bottom:
        details["overlap"] = outfit_views(output, result, bottom, tucked)
        files += ["top", "bottom", "boundaries", "waist-overlap", "outfit-visibility", "outfit"]
    contours = result.metadata.get("targetLegContours")
    if contours:
        legs = avatar_preview(result.image)
        draw = ImageDraw.Draw(legs)
        for index in range(1, 5):
            draw.line([(row[index], row[0]) for row in contours],
                      fill="#1ba595" if index < 3 else "#b45376", width=3)
        legs.save(output / "leg-seams.png")
        files.append("leg-seams")
    figures = "".join(f'<figure><figcaption>{name}</figcaption><a href="{name}.png">'
                      f'<img alt="{name}" src="{name}.png"></a></figure>' for name in files)
    page = f"""<!doctype html><meta charset="utf-8"><title>Fit inspection</title>
    <style>body{{font:16px system-ui;margin:2em}}section{{display:flex;flex-wrap:wrap}}
    figure{{margin:8px}}img{{width:270px;height:440px;object-fit:contain;background:#e6dcd2}}
    pre{{white-space:pre-wrap}}</style><h1>{escape(family)} fitting</h1>
    <p>Visible base includes the hair baked into this avatar. An isolated hair matte is unavailable.
    A black rear mask means no rear fabric was separated. Landmarks are normalized to each image.</p>
    <p>Local stretch compares the two principal scales. Green is below 2×,
    amber is 2–3× and red is at least 3×. Select any panel for full resolution.</p>
    <section>{figures}</section><pre>{escape(json.dumps(details, indent=2))}</pre>"""
    (output / "index.html").write_text(page, encoding="utf-8")


def run(profile: str, original: Path | None, processed: Path, mask: Path, landmarks: Path | None, output: Path,
        metadata: Path | None = None, bottom: Path | None = None, tucked=False, baseline: Path | None = None):
    output.mkdir(parents=True, exist_ok=True)
    if original:
        with Image.open(original) as photo:
            ImageOps.exif_transpose(photo).save(output / "original.png")
    with Image.open(processed) as cutout:
        cutout.save(output / "processed.png")
    with Image.open(mask) as segment:
        segment.save(output / "mask.png")
    calibration_preview().save(output / "avatar-landmarks.png")
    correction = json.loads(landmarks.read_text(encoding="utf-8-sig")) if landmarks else None
    record = json.loads(metadata.read_text(encoding="utf-8-sig")) if metadata else {}
    hints = fitting_hints(record) if record else None
    recognition = record.get("prediction") or (record.get("analysis") or {}).get("prediction")
    try:
        result = fit_garment(processed.read_bytes(), mask.read_bytes(), profile, correction, hints)
    except FitError as error:
        (output / "result.json").write_text(json.dumps({"status": "failed", "message": str(error)}, indent=2), encoding="utf-8")
        raise
    (output / "result.json").write_text(json.dumps({"status": "ready", **result.metadata}, indent=2), encoding="utf-8")
    mesh = result.mesh
    if not mesh.region_lengths and profile in PROFILES:
        required = PROFILES[result.metadata.get("resolvedProfile", profile)].required
        (output / "correction.json").write_text(json.dumps({name: result.metadata["sourceLandmarks"][name]
                                                             for name in required}, indent=2), encoding="utf-8")
    with Image.open(processed) as cutout:
        annotated(result.wearable.image, mesh.source_landmarks, mesh.source, mesh.triangles, mesh.region_lengths).save(output / "source-mesh.png")
        inspection(output, result, cutout.convert("RGBA"), original, bottom, tucked, baseline, recognition)
    annotated(avatar_photo(), mesh.target_landmarks, mesh.target, mesh.triangles,
              mesh.region_lengths).save(output / "target-mesh.png")
    result.image.save(output / "fitted.png")
    avatar_preview(result.image).save(output / "preview.png")
    print(f"Fitted {profile} in {result.metadata['elapsedMs']} ms.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("profile", choices=tuple(ALGORITHM["versions"]))
    parser.add_argument("processed", type=Path)
    parser.add_argument("mask", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--original", type=Path)
    parser.add_argument("--baseline", type=Path, help="Previous rendered preview for visual comparison.")
    parser.add_argument("--bottom", type=Path, help="Output folder of an inspected bottom to combine with this top.")
    parser.add_argument("--tucked", action="store_true", help="Inspect an explicit tuck with --bottom.")
    parser.add_argument("--metadata", type=Path, help="Wardrobe row or evaluator result.json for recognition and length hints.")
    parser.add_argument("--landmarks", type=Path, help="Optional correction JSON with two normalized points per required row.")
    args = parser.parse_args()
    try:
        run(args.profile, args.original, args.processed, args.mask, args.landmarks, args.output, args.metadata,
            args.bottom, args.tucked, args.baseline)
    except FitError as error:
        parser.exit(1, str(error) + "\n")
