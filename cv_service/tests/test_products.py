import unittest

from PIL import Image, ImageEnhance
from cv_service.colour import dominant_palette

from cv_service.fashion import hierarchy, product_features, refine_product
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
        self.scores.update(Tops=.12, Shirt=.16, intimate=.02, worn=.09, alone=.02, rack=0, pile=0, single=.1)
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

    def test_clutter_blocks_even_a_strong_product_label(self):
        for key in ("rack", "pile"):
            item = dict(self.item, reviewReason=None)
            refine_product(item, {**self.scores, key: .16})
            self.assertEqual(item["reviewReason"], MULTIPLE_REVIEW)
        # A garment by itself on a hanger can be a valid input.
        refine_product(self.item, dict(self.scores, rack=.105, worn=0))
        self.assertIsNone(self.item["reviewReason"])

    def test_independent_appearance_abstains_on_conflict_and_missing_evidence(self):
        p = dict(category="Bottoms", product={"category": "Bottoms"})
        scores = {"fit": {"Oversized Fit": .12, "Slim Fit": .119},
                  "neckline": {"Crew Neck": .2, "Unknown": .02},
                  "silhouette": {"Flared Silhouette": .14, "Unknown": .09},
                  "pattern": {"Unknown": .18, "Solid": .05}}
        result = product_features(scores, p)
        self.assertEqual(result, {"silhouette": {"value": "Flared Silhouette", "margin": .05}})
        for change in ({"containsWearer": True}, {"reviewReason": "uncertain"}, {"category": "Tops"}):
            self.assertEqual(product_features(scores, {**p, **change}), {})

    def test_product_framing_does_not_shorten_an_ordinary_tee(self):
        p = dict(category="Tops", subcategory="T-shirt", product={"category":"Tops", "subcategory":"Crop Top"})
        scores = {"garmentLength":{"Cropped": .18, "Hip Length": .04},
                  "sleeveType":{"Cap Sleeve": .2, "Unknown": .01},
                  "sleeveLength":{"Sleeveless": .14, "Unknown": .03}}
        self.assertEqual(product_features(scores, p), {})

    def test_absent_model_supports_legacy_and_partial_model_is_refused(self):
        with TemporaryDirectory() as folder:
            root = Path(folder)
            self.assertIsNone(checked_product(root))
            (root/"fashion-siglip").mkdir()
            (root/"fashion-siglip"/"vision.onnx").write_bytes(b"incomplete")
            with self.assertRaises(RuntimeError):
                checked_product(root)


class ForegroundColourTests(unittest.TestCase):
    def test_moderate_light_change_preserves_hue_and_dark_neutrals(self):
        for swatch, name in [("#1B191B", "Black"), ("#4F332A", "Chocolate"),
                             ("#711E40", "Burgundy"), ("#213250", "Navy"),
                             ("#9BA68D", "Sage"), ("#6F733D", "Olive")]:
            for gain in (.8, 1, 1.1):
                base = Image.new("RGBA", (50, 60), swatch)
                image = ImageEnhance.Brightness(base).enhance(gain)
                self.assertEqual(dominant_palette(image)[0]["name"], name, (swatch, gain))

    def test_warm_white_requires_sustained_highlights_in_same_fabric(self):
        for width, expected in ((4, "Cream"), (20, "White")):
            item = Image.new("RGBA", (100, 100), "#E8D7C6")
            item.paste("#F2E4D4", (0, 0, width, 100))
            self.assertEqual(dominant_palette(item)[0]["name"], expected)
        item = Image.new("RGBA", (100, 100), "#EFD6B5")
        item.paste("#FFFFFF", (0, 0, 24, 100))
        self.assertEqual([s["name"] for s in dominant_palette(item)], ["Cream", "White"])


class ReliabilityTests(unittest.TestCase):
    def test_margin_buckets_fit_only_development_and_omit_abstentions(self):
        from cv_service.product_calibration import reliability
        p = dict(category="Tops", subcategory="Shirt", reviewReason=None,
                 product=dict(category="Tops", subcategory="Shirt", categoryGap=.05, subtypeGap=.02))
        good = dict(category="Tops", subcategory="Shirt", prediction=p)
        miss = dict(good, subcategory="Sweater")
        evaluation = [miss, dict(miss, prediction=dict(p, reviewReason="multiple")),
                      dict(miss, prediction=dict(p, subcategory=None))]
        broad = reliability([good], evaluation)
        exact = reliability([good], evaluation, True)
        self.assertEqual(broad["observed"]["high"], [2, 2])
        self.assertEqual(exact["observed"]["medium"], [0, 1])
        self.assertAlmostEqual(exact["expectedCalibrationError"], 2/3)
        self.assertIsNone(reliability([good], [])["expectedCalibrationError"])
