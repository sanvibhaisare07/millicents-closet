"""Compare local snapshots and retain every outstanding case, including missing IDs."""
import argparse
import json
from pathlib import Path

from .fitting.regression import compare, score_labels


def audit(previous, current, observations):
    before = {r["id"]: r for r in previous}
    after = {r["id"]: r for r in current}
    if len(before) != len(previous) or len(after) != len(current):
        raise ValueError("Snapshot has duplicate IDs")

    def state(row):
        if row is None:
            return None
        prediction = row.get("prediction") or {}
        return {"outcome": row["outcome"], "stage": row.get("stage"),
                "reason": row.get("reason") or prediction.get("reviewReason"),
                "category": row.get("category"), "subtype": row.get("subcategory"),
                "wearer": bool(prediction.get("containsWearer"))}

    report = compare(current, previous)
    report.update(priorStops={}, wearerChanges=[], additional=sorted(after.keys() - before.keys()))
    for key, row in before.items():
        old, new = state(row), state(after.get(key))
        if new and old["wearer"] != new["wearer"]:
            report["wearerChanges"].append(key)
        if row["outcome"] != "Automated validation passed":
            report["priorStops"][key] = {"before": old, "after": new, "note": observations.get(key)}
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("baseline", type=Path)
    parser.add_argument("current", type=Path)
    parser.add_argument("--data", type=Path, default=Path(".millicent-data"))
    parser.add_argument("--observations", type=Path)
    args = parser.parse_args()

    def read(path):
        return json.loads(path.read_text(encoding="utf-8-sig"))

    previous, current = (read(p/"results.json") for p in (args.baseline, args.current))
    report = audit(previous, current, read(args.observations) if args.observations else {})
    report["before"] = score_labels(args.data, previous)
    report["after"] = score_labels(args.data, current)
    (args.current/"recognition-audit.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print({k: len(v) for k, v in report.items() if k not in ("before", "after")})
    if report["missing"] or report["regressions"] or report["wearerChanges"]:
        parser.exit(1, "Inspect the changed fitting or wearer outcomes in recognition-audit.json.\n")


if __name__ == "__main__":
    main()
