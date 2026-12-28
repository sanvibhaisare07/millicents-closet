import unittest

from cv_service.fashion import hierarchy, refine_product
from cv_service.classification import CATEGORY_REVIEW, FOREGROUND_REVIEW, UNSUPPORTED_REVIEW, MULTIPLE_REVIEW
from cv_service.download_models import checked_product
from tempfile import TemporaryDirectory
from pathlib import Path
from cv_service.labels import CATEGORIES


class ProductTests(unittest.TestCase):
    def test_broad_and_detail_margins_are_distinct(self):
        scores = {s: .04 for k, labels in CATEGORIES.items() for s in (k, *labels)}
        scores.update(Dresses=.2, Romper=.18, Jumpsuit=.18, Tops=.09, Blouse=.19)
        category, detail, broad, fine = hierarchy(scores)
        self.assertEqual(category, "Dresses")
        self.assertIn(detail, {"Romper", "Jumpsuit"})
        self.assertGreater(broad, 0)
        self.assertEqual(fine, 0)

    def setUp(self):
        self.scores = {s: .01 for k, labels in CATEGORIES.items() for s in (k, *labels)}
        self.scores.update(Tops=.12, Shirt=.16, intimate=.02, worn=.09, alone=.02)
        self.item = dict(category="Tops", subcategory=None, reviewReason=CATEGORY_REVIEW)

    def test_wearer_label_does_not_release_a_surface(self):
        refine_product(self.item, self.scores)
        self.assertTrue(self.item["containsWearer"])
        self.assertIsNone(self.item["reviewReason"])
        self.assertEqual(self.item["subcategory"], "Shirt")
        self.assertEqual(self.item["subtypeSource"], "combined")

    def test_person_override_and_non_category_reviews_are_protected(self):
        for reason in (UNSUPPORTED_REVIEW, MULTIPLE_REVIEW, "Show the full neckline"):
            item = dict(self.item, reviewReason=reason)
            refine_product(item, self.scores)
            self.assertEqual(item["reviewReason"], reason)
        self.item.update(containsWearer=True, reviewReason=FOREGROUND_REVIEW)
        refine_product(self.item, dict(self.scores, intimate=.15, worn=0))
        self.assertTrue(self.item["containsWearer"])
        self.assertEqual(self.item["reviewReason"], FOREGROUND_REVIEW)

    def test_weak_detail_can_abstain_and_construction_wins(self):
        refine_product(self.item, dict(self.scores, Blouse=.159, worn=0))
        self.assertIsNone(self.item["reviewReason"])
        self.assertIsNone(self.item["subcategory"])
        for label in ("One-Shoulder Top", "Corset", "Off-Shoulder Top", "Halter Top", "Strapless Top"):
            item = dict(self.item, subcategory=label)
            refine_product(item, self.scores)
            self.assertEqual(item["subcategory"], label)

    def test_absent_model_supports_legacy_and_partial_model_is_refused(self):
        with TemporaryDirectory() as folder:
            root = Path(folder)
            self.assertIsNone(checked_product(root))
            (root/"fashion-siglip").mkdir()
            (root/"fashion-siglip"/"vision.onnx").write_bytes(b"incomplete")
            with self.assertRaises(RuntimeError):
                checked_product(root)
