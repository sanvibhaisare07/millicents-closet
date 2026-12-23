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
from .engine import fit_garment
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
      import { fittingProfile } from './lib/fitting/contract.ts';
      import { readFileSync } from 'node:fs';
      const rows = JSON.parse(readFileSync(0, 'utf8'));
      console.log(JSON.stringify(rows.map(row => {
        const attrs = row.attributes ?? {};
        return fittingProfile(row.category, row.subcategory, {
          neckline: row.neckline ?? attrs.neckline?.value,
          sleeveLength: row.sleeveLength ?? attrs.sleeveLength?.value,
          sleeveType: attrs.sleeveType?.value, strapType: attrs.strapType?.value
        });
      })));
    """
    return json.loads(subprocess.check_output(
        ["node", "--experimental-strip-types", "--input-type=module", "-e", script],
        input=json.dumps(rows).encode()))


def evaluate(data, output, photos):
    output.mkdir(parents=True, exist_ok=False)
    rows = []
    for row in wardrobe(data):
        directory = output / row["id"]
        directory.mkdir()
        for key, group, filename in (("originalKey", "originals", "original"), ("processedKey", "derived", "processed.png"),
                                     ("maskKey", "derived", "mask.png")):
            if row[key] and (data / group / row[key]).is_file():
                (directory / filename).write_bytes((data / group / row[key]).read_bytes())
        rows.append(row)
    if photos:
        pipeline = GarmentPipeline()
        for path in photos:
            original = path.read_bytes()
            identifier = sha256(original).hexdigest()
            directory = output / identifier
            if directory.exists():
                continue
            directory.mkdir()
            (directory / "original").write_bytes(original)
            row = {"id": identifier, "file": str(path)}
            rows.append(row)
            start = perf_counter()
            try:
                item = pipeline.process(original)
                row.update(item.result)
                prediction = row["prediction"]
                row.update(category=prediction["category"], subcategory=prediction["subcategory"],
                           processingStatus="needs_review" if prediction["reviewReason"] else "completed")
                (directory / "processed.png").write_bytes(item.processed)
                (directory / "mask.png").write_bytes(item.mask)
            except (PhotoError, ExtractionError) as error:
                row.update(processingStatus="failed", error=str(error))
            row["processingMs"] = round((perf_counter() - start) * 1000)
            print(path.name, row.get("category"), row.get("subcategory"), flush=True)

    for row, profile in zip(rows, profiles(rows), strict=True):
        directory = output / row["id"]
        prediction = row.get("prediction") or {}
        row["profile"] = profile
        start = perf_counter()
        try:
            if row["processingStatus"] != "completed" or prediction.get("containsWearer"):
                raise FitError(row.get("error") or prediction.get("reviewReason") or "Review required", "processing")
            if not profile:
                raise FitError("No matching profile", "structure")
            result = fit_garment((directory / "processed.png").read_bytes(), (directory / "mask.png").read_bytes(),
                                 profile, hints=fitting_hints(row))
            result.image.save(directory / "fitted.png")
            avatar_preview(result.image).save(directory / "preview.png")
            row.update(status="ready", wardrobeFit=row.get("fit"), fit=result.metadata)
        except (FitError, FileNotFoundError) as error:
            row.update(status="failed", stage=getattr(error, "kind", "asset"), reason=str(error))
        row["evaluationMs"] = round((perf_counter() - start) * 1000)
        (directory / "result.json").write_text(json.dumps(row, indent=2), encoding="utf-8")
    (output / "results.json").write_text(json.dumps(rows, indent=2), encoding="utf-8")
    print(sum(row["status"] == "ready" for row in rows), "ready out of", len(rows))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--data", type=Path, default=Path(".millicent-data"))
    parser.add_argument("--photos", nargs="*", type=Path, default=[])
    args = parser.parse_args()
    files = [photo for path in args.photos for photo in (sorted(path.rglob("*.png")) if path.is_dir() else [path])]
    evaluate(args.data, args.output, files)
