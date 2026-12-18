"""Create local source, mask, landmarks, mesh, and preview diagnostics for one fitting."""
import argparse
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps

from .calibration import avatar_photo, calibration_preview
from .engine import fit_garment
from .profiles import FitError, PROFILES


def annotated(image, landmarks, mesh_nodes, triangles):
    canvas = Image.new("RGBA", image.size, "#ddd3ca")
    canvas.alpha_composite(image.convert("RGBA"))
    draw = ImageDraw.Draw(canvas)
    for triangle in triangles:
        points = [tuple(mesh_nodes[index]) for index in (*triangle, triangle[0])]
        draw.line(points, fill="#a86880", width=1)
    for label, points in landmarks.items():
        for x, y in points:
            draw.ellipse((x - 3, y - 3, x + 3, y + 3), outline="#2c1835", fill="#ffedb0", width=1)
        x, y = points[0]
        draw.text((max(0, x - 10), y - 13), label, fill="#2c1835", stroke_width=1, stroke_fill="#f4ead8")
    return canvas


def run(profile: str, original: Path | None, processed: Path, mask: Path, landmarks: Path | None, output: Path):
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
    try:
        result = fit_garment(processed.read_bytes(), mask.read_bytes(), profile, correction)
    except FitError as error:
        (output / "result.json").write_text(json.dumps({"status": "failed", "message": str(error)}, indent=2), encoding="utf-8")
        raise
    (output / "result.json").write_text(json.dumps({"status": "ready", **result.metadata}, indent=2), encoding="utf-8")
    required = PROFILES[profile].required
    (output / "correction.json").write_text(json.dumps({name: result.metadata["sourceLandmarks"][name]
                                                         for name in required}, indent=2), encoding="utf-8")
    mesh = result.mesh
    with Image.open(processed) as cutout:
        annotated(cutout, mesh.source_landmarks, mesh.source, mesh.triangles).save(output / "source-mesh.png")
    base = avatar_photo()
    annotated(base, mesh.target_landmarks, mesh.target, mesh.triangles).save(output / "target-mesh.png")
    result.image.save(output / "fitted.png")
    base.alpha_composite(result.image)
    base.save(output / "preview.png")
    print(f"Fitted {profile} in {result.metadata['elapsedMs']} ms.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("profile", choices=PROFILES)
    parser.add_argument("processed", type=Path)
    parser.add_argument("mask", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--original", type=Path)
    parser.add_argument("--landmarks", type=Path, help="Optional correction JSON with two normalized points per required row.")
    args = parser.parse_args()
    try:
        run(args.profile, args.original, args.processed, args.mask, args.landmarks, args.output)
    except FitError as error:
        parser.exit(1, str(error) + "\n")
