"""Freeze a private fitting run without modifying the wardrobe or its cache."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import sqlite3
import subprocess
from time import perf_counter

from ..images import PhotoError
from ..pipeline import GarmentPipeline
from ..segmentation import ExtractionError
from .diagnose import avatar_preview
from .engine import ALGORITHM, fit_garment
from .calibration import AVATAR, ROOT
from .regression import discover, contact_sheet, assessment, score_labels
from .profiles import FitError
from .proportions import fitting_hints


def wardrobe(data):
    with sqlite3.connect((data / "wardrobe.sqlite").resolve().as_uri() + "?mode=ro", uri=True) as db:
        db.row_factory = sqlite3.Row
        for record in db.execute("SELECT * FROM Garment ORDER BY createdAt"):
            row = dict(record)
            for key in ("attributes", "prediction", "modelInfo", "palette"):
                row[key] = json.loads(row[key] or "null")
            yield row


def profiles(rows):
    # Exercise the same TypeScript routing function used by the queue.
    script = """
      import { fittingProfile, fittingSubtype } from './lib/fitting/contract.ts';
      import { readFileSync } from 'node:fs';
      const rows = JSON.parse(readFileSync(0, 'utf8'));
      console.log(JSON.stringify(rows.map(row => {
        const attrs = row.attributes ?? {};
        const subtype = fittingSubtype(row.category, row.subcategory, row.categoryManual, row.prediction);
        return [fittingProfile(row.category, subtype, {
          neckline: row.neckline ?? attrs.neckline?.value,
          sleeveLength: row.sleeveLength ?? attrs.sleeveLength?.value,
          sleeveType: row.sleeveType ?? attrs.sleeveType?.value, strapType: attrs.strapType?.value
        }), subtype];
      })));
    """
    return json.loads(subprocess.check_output(
        ["node", "--experimental-strip-types", "--input-type=module", "-e", script],
        cwd=ROOT, input=json.dumps(rows).encode()))


def evaluate(data, output, photos, baseline=None, reviews=None, reuse=False):
    output.mkdir(parents=True, exist_ok=False)
    rows = []
    for row in wardrobe(data) if (data/"wardrobe.sqlite").is_file() else ():
        directory = output / row["id"]
        directory.mkdir()
        for key, group, filename in (("originalKey", "originals", "original"), ("processedKey", "derived", "processed.png"),
                                     ("maskKey", "derived", "mask.png")):
            if row[key] and (data / group / row[key]).is_file():
                (directory / filename).write_bytes((data / group / row[key]).read_bytes())
        row["origin"] = "wardrobe"
        rows.append(row)
    if photos:
        pipeline, assets = None, {}
        previous = {r["id"]: r for r in json.loads((baseline/"results.json").read_text(encoding="utf-8"))} if reuse else {}
        for path in photos:
            original = path.read_bytes()
            identifier = sha256(original).hexdigest()
            directory = output / identifier
            if identifier in assets:
                assets[identifier]["aliases"].append(str(path))
                continue
            directory.mkdir()
            (directory / "original").write_bytes(original)
            row = {"id": identifier, "file": str(path), "aliases": [], "origin": "development"}
            assets[identifier] = row
            rows.append(row)
            prior = previous.get(identifier)
            if prior and prior.get("processingStatus") in ("completed", "needs_review"):
                for key in ("name", "prediction", "palette", "attributes", "models", "category", "subcategory", "processingStatus"):
                    row[key] = prior.get(key)
                for file in ("processed.png", "mask.png"):
                    (directory/file).write_bytes((baseline/identifier/file).read_bytes())
                row["reusedProcessing"] = True
                continue
            start = perf_counter()
            try:
                if pipeline is None:
                    pipeline = GarmentPipeline()
                item = pipeline.process(original)
                row.update(item.result)
                prediction = row["prediction"]
                row.update(category=prediction["category"], subcategory=prediction["subcategory"],
                           processingStatus="needs_review" if prediction["reviewReason"] else "completed")
                (directory / "processed.png").write_bytes(item.processed)
                (directory / "mask.png").write_bytes(item.mask)
            except (PhotoError, ExtractionError) as error:
                row.update(processingStatus="failed", error=str(error),
                           stage="segmentation" if isinstance(error, ExtractionError) else "processing")
            row["processingMs"] = round((perf_counter() - start) * 1000)
            print(path.name, row.get("category"), row.get("subcategory"), flush=True)

    for row, (profile, subtype) in zip(rows, profiles(rows), strict=True):
        directory = output / row["id"]
        prediction = row.get("prediction") or {}
        row["profile"] = profile
        row["engineVersion"] = ALGORITHM["versions"].get(profile)
        row["avatarVersion"] = AVATAR["version"]
        row["segmentation"] = (row.get("models") or row.get("modelInfo") or {}).get("segmentation")
        start = perf_counter()
        try:
            verify = (not prediction.get("reviewReason") and row.get("category") == "Tops"
                      and row.get("subcategory") == "Tank Top"
                      and (row.get("modelInfo") or {}).get("recognition") == "millicent-5.2"
                      and bool(prediction.get("containsWearer")))
            if row["processingStatus"] == "completed" and prediction.get("containsWearer") and not verify:
                raise FitError("The cutout may include a person. Use a garment-only photo.", "surface")
            if row["processingStatus"] != "completed":
                raise FitError(row.get("error") or row.get("processingError") or prediction.get("reviewReason")
                               or "Review required", row.get("stage") or (
                                   "recognition" if row["processingStatus"] == "needs_review" else "processing"))
            if not profile:
                raise FitError("No matching profile", "structure")
            result = fit_garment((directory / "processed.png").read_bytes(), (directory / "mask.png").read_bytes(),
                                 profile, hints={**fitting_hints(row), "subcategory": subtype, "verifyCollar": verify})
            result.wearable.image.save(directory / "wearable.png")
            result.image.save(directory / "fitted.png")
            avatar_preview(result.image).save(directory / "preview.png")
            row.update(status="ready", wardrobeFit=row.get("fit"), fit=result.metadata)
        except (FitError, FileNotFoundError) as error:
            row.update(status="failed", stage=getattr(error, "stage", getattr(error, "kind", "asset")), reason=str(error))
        row.update(assessment(row, directory, reviews or {}))
        row["evaluationMs"] = round((perf_counter() - start) * 1000)
        (directory / "result.json").write_text(json.dumps(row, indent=2), encoding="utf-8")
    (output / "results.json").write_text(json.dumps(rows, indent=2), encoding="utf-8")
    (output/"recognition.json").write_text(json.dumps(score_labels(data, rows), indent=2), encoding="utf-8")
    report = contact_sheet(output, rows, baseline)
    print(sum(row["status"] == "ready" for row in rows), "ready out of", len(rows))
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--data", type=Path, default=Path(".millicent-data"))
    parser.add_argument("--photos", nargs="*", type=Path, default=[])
    parser.add_argument("--discover", action="store_true", help="Include local development photos and historical failures")
    parser.add_argument("--baseline", type=Path)
    parser.add_argument("--reuse-processing", action="store_true", help="Isolate fitting changes on a previous snapshot")
    parser.add_argument("--fail-on-regression", action="store_true")
    parser.add_argument("--reviews", type=Path, help="JSON keyed by case ID, containing previewHash and optional defects or verified")
    args = parser.parse_args()
    if (args.reuse_processing or args.fail_on_regression) and not args.baseline:
        parser.error("Comparisons and processing reuse require --baseline")
    files = discover(args.data, args.photos, args.discover)
    reviews = json.loads(args.reviews.read_text(encoding="utf-8")) if args.reviews else {}
    report = evaluate(args.data, args.output, files, args.baseline, reviews, args.reuse_processing)
    if args.fail_on_regression and (report["regressions"] or report["missing"]):
        parser.exit(1, "Regression or missing case. Inspect comparison.json.\n")
