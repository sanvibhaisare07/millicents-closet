"""Score labelled recognition results, counting uncertain and rejected cases explicitly."""
from .labels import CATEGORIES


def recognition_metrics(rows: list[dict]) -> dict:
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
            supported += 1
            correct_broad += actual == expected
            wrong_confident += not rejected and actual != expected
            if row.get("subcategory"):
                exact += 1
                correct_subtype += actual == expected and prediction.get("subcategory") == row["subcategory"]
            if row.get("colour"):
                colour += 1
                palette = row.get("palette") or [{}]
                correct_colour += palette[0].get("name") == row["colour"]
            if row.get("pattern"):
                pattern += 1
                correct_pattern += row.get("attributes", {}).get("pattern", {}).get("value") == row["pattern"]
    return {
        "broad": [correct_broad, supported], "subtype": [correct_subtype, exact], "colour": [correct_colour, colour],
        "pattern": [correct_pattern, pattern], "review": [review_count, len(rows)], "wrongConfidentBroad": wrong_confident,
        "rejectedUnsupported": [rejected_unsupported, unsupported], "reviewedAmbiguous": [rejected_ambiguous, ambiguous],
        "confusionMatrix": matrix,
    }
