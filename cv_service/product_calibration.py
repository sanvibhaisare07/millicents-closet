"""Offline reliability of accepted decisions. No calibrated estimates enter the wardrobe."""
import argparse
import json
from pathlib import Path

from .fitting.regression import labelled_rows


def bins(rows, detail):
    counts = {k: [0, 0] for k in ("other", "low", "medium", "high")}
    for row in rows:
        p = row.get("prediction") or {}
        if row.get("error") or row.get("expectedDecision") == "review" or p.get("reviewReason"):
            continue
        if not p.get("category") or detail and (not row.get("subcategory") or not p.get("subcategory")):
            continue
        correct = p["category"] == row["category"]
        product = p.get("product") or {}
        agrees = product.get("category") == p["category"]
        if detail:
            correct &= p["subcategory"] == row["subcategory"]
            agrees &= product.get("subcategory") == p["subcategory"]
        gap = product.get("subtypeGap" if detail else "categoryGap", 0)
        group = "other" if not agrees else "low" if gap < .01 else "medium" if gap < .03 else "high"
        counts[group][0] += int(correct)
        counts[group][1] += 1
    return counts


def reliability(development, evaluation, detail=False):
    fitted = bins(development, detail)
    observed = bins(evaluation, detail)
    total = sum(n for _, n in observed.values())
    # One success and one miss per bin. This avoids perfect confidence
    # from tiny groups, and assigns 0.5 to an unseen group.
    estimates = {k: (hits + 1)/(n + 2) for k, (hits, n) in fitted.items()}
    gap = sum(abs(hits - n * estimates[k]) for k, (hits, n) in observed.items())
    return dict(development=fitted, observed=observed, estimates=estimates,
                accepted=total, expectedCalibrationError=gap/total if total else None)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path)
    parser.add_argument("holdout", type=Path)
    parser.add_argument("--data", type=Path, default=Path(".millicent-data"))
    args = parser.parse_args()
    rows, missing = labelled_rows(args.data, json.loads((args.snapshot/"results.json").read_text(encoding="utf-8")))
    if missing:
        parser.error("Missing labelled records")
    dev = [r for r in rows if r["split"] == "development"]
    archived = [r for r in rows if r["split"] != "development"]
    holdout = json.loads((args.holdout/"results.json").read_text(encoding="utf-8"))["rows"]
    if not dev or not archived or not holdout or any(r["split"] == "development" for r in holdout):
        parser.error("Supply distinct nonempty development and evaluation splits")
    groups = {"archived": archived, "catalogue": holdout}
    for split in sorted({r["split"] for r in holdout}):
        groups[split] = [r for r in holdout if r["split"] == split]
    report = {k: {"broad": reliability(dev, v), "subtype": reliability(dev, v, True)}
              for k, v in groups.items()}
    (args.snapshot/"calibration.json").write_text(json.dumps(report, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
