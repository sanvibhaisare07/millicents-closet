"""Join frozen development results to a local reference catalogue, after fitting."""
import argparse
import csv
from hashlib import sha256
import json
from pathlib import Path

from .calibration import ROOT

CATALOGUE = ROOT/"assets/millicents-closet-assets/Millicents_Fitting_Test_Assets"


def group_cases(directory, catalogue=CATALOGUE):
    records = json.loads((directory/"results.json").read_text(encoding="utf-8"))
    by_photo = {}
    for row in records:
        source = directory/row["id"]/"original"
        if source.is_file():
            key = sha256(source.read_bytes()).hexdigest()
            by_photo.setdefault(key, []).append(row)
    result = []
    with (catalogue/"test_manifest.csv").open(encoding="utf-8-sig", newline="") as stream:
        for case in csv.DictReader(stream):
            source = catalogue/case["file"]
            digest = sha256(source.read_bytes()).hexdigest() if source.is_file() else None
            rows = by_photo.get(digest, [])
            result.append(dict(case=case["style"], reference=case["expected_category"], digest=digest,
                               wardrobe=[r["id"] for r in rows if r["origin"] == "wardrobe"],
                               runs=[{k: r.get(k) for k in ("id", "origin", "category", "subcategory", "profile",
                                                           "outcome", "reason", "knownDefects", "previewHash")}
                                     for r in rows]))
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path)
    parser.add_argument("--catalogue", type=Path, default=CATALOGUE)
    args = parser.parse_args()
    cases = group_cases(args.snapshot, args.catalogue)
    (args.snapshot/"cohort.json").write_text(json.dumps(cases, indent=2), encoding="utf-8")
    print(len(cases), "catalogue entries,", sum(bool(c["wardrobe"]) for c in cases), "also in wardrobe")
    if any(not case["runs"] for case in cases):
        parser.error("Some catalogue inputs are absent. Inspect cohort.json.")
