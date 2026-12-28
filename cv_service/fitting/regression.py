"""Private development evidence for the existing evaluator. No remote dependencies."""
from collections import Counter
from hashlib import sha256
from html import escape
from pathlib import Path
import json

from PIL import Image, ImageOps

from ..evaluation_metrics import recognition_metrics
from .calibration import ROOT

FAILURES = {
    "processing": "Processing failed", "asset": "Processing failed",
    "recognition": "Recognition failed", "segmentation": "Segmentation failed",
    "surface": "Surface extraction failed", "landmarks": "Landmark detection failed",
    "transformation": "Geometry failed", "occlusion": "Occlusion failed",
    "composition": "Outfit composition failed", "structure": "Unsupported",
}


def discover(data, extras=(), include_defaults=True):
    """Walk source collections, never visit previous fitted output directories."""
    assets = ROOT / "assets/millicents-closet-assets"
    paths = list(extras)
    if include_defaults:
        paths.extend([assets/name for name in ("Clothing_Test_Assets", "Pants_and_Outerwear_Test_Assets",
                                              "clothing/cutouts", "clothing/thumbnails")])
        paths.append(data/"chunk4a/photos")
        paths.extend((data/"chunk4b").glob("*.jpg"))
        archive = data/"chunk3c"
        paths.extend(p for p in archive.glob("*") if p.stem.isdecimal() or p.stem.startswith(("retail-", "external-")))
    return sorted({p for path in paths for p in (path.rglob("*") if path.is_dir() else [path])
                   if p.is_file() and p.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}})


def assessment(row, directory, reviews):
    files = {name: name for name in ("original", "processed.png", "mask.png", "wearable.png", "fitted.png", "preview.png")
             if (directory/name).is_file()}
    result = {"artifacts": files, "visualStatus": "Unavailable", "knownDefects": []}
    if row["status"] != "ready":
        return {**result, "outcome": FAILURES[row["stage"]]}
    quality = row["fit"]["validation"]["quality"]
    result.update(outcome="Automated validation passed" if quality["status"] == "passed" else "Requires review",
                  visualStatus="Visual inspection pending", knownDefects=list(quality["review"]))
    digest = sha256((directory/"preview.png").read_bytes()).hexdigest()
    result["previewHash"] = digest
    # Never copy a visual approval to changed pixels, even for the same garment.
    review = reviews.get(row["id"], {})
    if review.get("previewHash") == digest:
        defects = review.get("defects", [])
        if defects:
            result["knownDefects"].extend(defects)
            result["visualStatus"] = "Visual defects found"
        elif review.get("verified") is True:
            result["visualStatus"] = "Visually verified"
    return result


def compare(rows, previous):
    """Track missing cases too. A smaller run cannot silently clear a failure."""
    current = {row["id"]: row for row in rows}
    report = {"regressions": [], "missing": [], "recovered": [], "changedPixels": []}
    passed = "Automated validation passed"
    for old in previous:
        key = old["id"]
        new = current.get(key)
        if not new:
            report["missing"].append(key)
            continue
        if old.get("outcome") == passed and new["outcome"] != passed:
            report["regressions"].append(key)
        elif old.get("outcome") != passed and new["outcome"] == passed:
            report["recovered"].append(key)
        if old.get("previewHash") and new.get("previewHash") and old["previewHash"] != new["previewHash"]:
            report["changedPixels"].append(key)
    return report


def contact_sheet(output, rows, baseline=None):
    counts = Counter(row["outcome"] for row in rows)
    report = None
    if baseline:
        report = compare(rows, json.loads((baseline/"results.json").read_text(encoding="utf-8")))
        (output/"comparison.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    cards = []
    for row in sorted(rows, key=lambda r: (r["outcome"] == "Automated validation passed", r["outcome"])):
        key = row["id"]
        directory = output/key
        fields = [("Original", directory/"original"), ("Cutout", directory/"processed.png")]
        if baseline:
            fields.append(("Before", baseline/key/"preview.png"))
        fields.append(("Current", directory/"preview.png"))
        figures = []
        for label, path in fields:
            caption = f"<figcaption>{label}</figcaption>"
            media = "<span>Unavailable</span>"
            if path.is_file():
                filename = label.lower()+"-view.png"
                try:
                    with Image.open(path) as source:
                        picture = ImageOps.exif_transpose(source).convert("RGBA")
                        picture.thumbnail((340, 550), Image.Resampling.LANCZOS)
                        picture.save(directory/filename)
                    media = f'<img loading="lazy" alt="{label}" src="{key}/{filename}">'
                except (OSError, Image.DecompressionBombError):
                    media = "<span>Unreadable</span>"
            figures.append("<figure>"+caption+media+"</figure>")
        title = row.get("name") or Path(row.get("file", key)).name
        reason = row.get("reason") or ", ".join(row["knownDefects"])
        cards.append(f'<article><a href="{key}/result.json">{escape(title)} · {escape(key[:10])}</a>'
                     f'<p>{row["outcome"]} · {row["visualStatus"]}</p><b>{escape(reason)}</b>'
                     f'<div>{"".join(figures)}</div></article>')
    page = """<!doctype html><meta charset="utf-8"><title>Fitting comparisons</title>
    <style>body{font:16px Georgia;margin:2rem;background:#f9f0e6;color:#422d31}
    main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,610px),1fr));gap:1rem}
    article{background:#fffaf4;padding:1rem}a{color:#794d67}div{display:flex;gap:5px}
    figure{margin:0;flex:1;min-width:0}figcaption,p{margin:.6rem 0}
    img,span{display:block;width:100%;height:300px;object-fit:contain;background:#edd9c8}</style>
    <h1>Local fitting comparisons</h1>"""
    summary = " · ".join(f"{escape(key)} {n}" for key, n in sorted(counts.items()))
    if report:
        summary += "<p>"+" · ".join(f"{key} {len(items)}" for key, items in report.items())+"</p>"
    (output/"index.html").write_text(page+summary+"<main>"+"".join(cards)+"</main>", encoding="utf-8")
    (output/"counts.json").write_text(json.dumps(counts, indent=2), encoding="utf-8")
    return report


def labelled_rows(data, rows):
    """Join development labels only after fitting. Never feed expected data into recognition."""
    by_digest = {row["id"]: row for row in rows if row.get("origin") == "development"}
    seen, scored, missing = set(), [], []
    for group in ("manifest", "supplemental", "public-extra"):
        source = data/"chunk3c"/(group+".json")
        if not source.is_file():
            continue
        for label in json.loads(source.read_text(encoding="utf-8-sig")):
            path = Path(label["file"])
            if not path.is_absolute():
                path = source.parent/path
            key = label.get("sha256")
            if not key and path.is_file():
                key = sha256(path.read_bytes()).hexdigest()
            row = by_digest.get(key)
            if row is None:
                missing.append(path.name)
                continue
            if key in seen:
                continue
            seen.add(key)
            scored.append({**label, "prediction": row.get("prediction"), "error": row.get("error"),
                           "attributes": row.get("attributes") or {}, "palette": row.get("palette")})
    return scored, missing


def score_labels(data, rows):
    scored, missing = labelled_rows(data, rows)
    return {**recognition_metrics(scored), "missingLabels": missing}
