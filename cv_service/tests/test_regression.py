import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from PIL import Image

from cv_service.fitting.evaluate import evaluate
from cv_service.fitting.profiles import FitError, fitting_stage
from cv_service.fitting.regression import assessment, compare, discover, FAILURES
from cv_service.images import PhotoError, png_bytes
from cv_service.pipeline import ProcessedGarment
from cv_service.segmentation import ExtractionError
from cv_service.tests.test_fitting import top_mask, source


class RegressionTests(unittest.TestCase):
    def test_distinct_diagnostics_do_not_change_queue_contract(self):
        for stage in ("surface", "occlusion", "composition"):
            with self.assertRaises(FitError) as caught:
                with fitting_stage(stage):
                    raise FitError("failed", "transformation")
            self.assertEqual(caught.exception.kind, "transformation")
            self.assertEqual(caught.exception.stage, stage)
            self.assertNotEqual(FAILURES[stage], FAILURES["transformation"])

    def test_compare_highlights_lost_coverage_and_changes(self):
        good = {"id": "a", "outcome": "Automated validation passed", "previewHash": "old"}
        bad = {"id": "a", "outcome": "Geometry failed"}
        self.assertEqual(compare([bad], [good])["regressions"], ["a"])
        self.assertEqual(compare([good], [bad])["recovered"], ["a"])
        self.assertEqual(compare([], [good])["missing"], ["a"])
        self.assertEqual(compare([dict(good, previewHash="new")], [good])["changedPixels"], ["a"])

    def test_visual_signoff_is_bound_to_exact_render(self):
        with TemporaryDirectory() as tmp:
            directory = Path(tmp)
            path = directory/"preview.png"
            Image.new("RGBA", (5, 5), "red").save(path)
            row = {"id": "a", "status": "ready",
                   "fit": {"validation": {"quality": {"status": "passed", "review": []}}}}
            initial = assessment(row, directory, {})
            self.assertEqual(initial["visualStatus"], "Visual inspection pending")
            review = {"a": {"previewHash": initial["previewHash"], "verified": True}}
            self.assertEqual(assessment(row, directory, review)["visualStatus"], "Visually verified")
            Image.new("RGBA", (5, 5), "blue").save(path)
            self.assertEqual(assessment(row, directory, review)["visualStatus"], "Visual inspection pending")

    def test_discovery_keeps_aliases_and_reports_each_failure(self):
        mask = top_mask("tank")
        def process(raw):
            if raw == b"missing":
                raise PhotoError("invalid")
            if raw == b"empty":
                raise ExtractionError("mask")
            return ProcessedGarment(
                result={"prediction": {"category": "Tops", "subcategory": "Tank Top", "containsWearer": raw == b"person",
                                       "reviewReason": "Review" if raw == b"ambiguous" else None}},
                processed=source(mask), mask=png_bytes(mask), thumbnail=source(mask))
        with TemporaryDirectory() as tmp, patch("cv_service.fitting.evaluate.GarmentPipeline") as model:
            model.return_value.process.side_effect = process
            data = Path(tmp)
            folder = data/"photos"
            folder.mkdir()
            for i, item in enumerate([b"missing", b"empty", b"ambiguous", b"person", source(mask), source(mask)]):
                (folder/f"{i}.JPG").write_bytes(item)
            files = discover(data, [folder], False)
            self.assertEqual(len(files), 6)
            evaluate(data, data/"before", files)
            rows = json.loads((data/"before/results.json").read_text())
            self.assertEqual([r["outcome"] for r in rows], [
                "Processing failed", "Segmentation failed", "Recognition failed",
                "Surface extraction failed", "Automated validation passed"])
            self.assertEqual(len(rows[-1]["aliases"]), 1)
            evaluate(data, data/"after", files[-1:], data/"before", reuse=True)
            self.assertEqual(model.return_value.process.call_count, 5)
            self.assertIn("before-view.png", (data/"after/index.html").read_text())
            self.assertFalse((data/"wardrobe.sqlite").exists())
