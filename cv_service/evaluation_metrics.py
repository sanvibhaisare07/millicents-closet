"""Score labelled recognition results, counting uncertain and rejected cases explicitly."""
from .labels import CATEGORIES


def recognition_metrics(rows: list[dict], *, include_splits=True) -> dict:
    """Count abstentions as misses. A CLIP rank is not a calibrated probability."""
    by_type = {}
    category_totals = {k: {"broad": [0, 0], "subtype": [0, 0], "colour": [0, 0],
                           "review": 0, "unknownSubtype": 0} for k in CATEGORIES}
    unknown = unknown_subtype = accepted = 0
    matrix = {expected: dict.fromkeys((*CATEGORIES, "Review"), 0)
              for expected in (*CATEGORIES, "Unsupported", "Ambiguous")}
    supported = exact = colour = pattern = unsupported = ambiguous = 0
    correct_broad = correct_subtype = correct_colour = correct_pattern = 0
    review_count = wrong_confident = rejected_unsupported = rejected_ambiguous = 0
    for row in rows:
        expected = row["category"]
        prediction = row.get("prediction") or {}
        decision = row.get("expectedDecision")
        rejected = bool(row.get("error") or prediction.get("reviewReason") or not prediction.get("category"))
        actual = "Review" if rejected else prediction["category"]
        review_count += rejected
        unknown += not prediction.get("category")
        if not rejected:
            accepted += 1
            unknown_subtype += not prediction.get("subcategory")
        if decision == "review":
            ambiguous += 1
            rejected_ambiguous += rejected
            matrix["Ambiguous"][actual] += 1
        elif expected is None:
            unsupported += 1
            rejected_unsupported += rejected
            wrong_confident += not rejected
            matrix["Unsupported"][actual] += 1
        else:
            matrix[expected][actual] += 1
            bucket = category_totals[expected]
            bucket["broad"][1] += 1
            bucket["broad"][0] += actual == expected
            bucket["review"] += rejected
            bucket["unknownSubtype"] += not rejected and not prediction.get("subcategory")
            supported += 1
            correct_broad += actual == expected
            wrong_confident += not rejected and actual != expected
            if row.get("subcategory"):
                detail = "Review" if rejected else prediction.get("subcategory") or "Unknown"
                counts = by_type.setdefault(row["subcategory"], {})
                counts[detail] = counts.get(detail, 0) + 1
                bucket["subtype"][1] += 1
                bucket["subtype"][0] += actual == expected and detail == row["subcategory"]
                exact += 1
                correct_subtype += actual == expected and prediction.get("subcategory") == row["subcategory"]
            if row.get("colour"):
                colour += 1
                palette = row.get("palette") or [{}]
                bucket["colour"][1] += 1
                bucket["colour"][0] += palette[0].get("name") == row["colour"]
                correct_colour += palette[0].get("name") == row["colour"]
            if row.get("pattern"):
                pattern += 1
                correct_pattern += row.get("attributes", {}).get("pattern", {}).get("value") == row["pattern"]
    splits = {}
    if include_splits:
        for name in sorted({r["split"] for r in rows if r.get("split")}):
            splits[name] = recognition_metrics([r for r in rows if r.get("split") == name], include_splits=False)
    return {
        "unknownCategory": [unknown, len(rows)], "unknownSubtypeAccepted": [unknown_subtype, accepted],
        "byCategory": category_totals, "subtypeMatrix": by_type, "splits": splits,
        "broad": [correct_broad, supported], "subtype": [correct_subtype, exact], "colour": [correct_colour, colour],
        "pattern": [correct_pattern, pattern], "review": [review_count, len(rows)], "wrongConfidentBroad": wrong_confident,
        "rejectedUnsupported": [rejected_unsupported, unsupported], "reviewedAmbiguous": [rejected_ambiguous, ambiguous],
        "confusionMatrix": matrix,
    }
