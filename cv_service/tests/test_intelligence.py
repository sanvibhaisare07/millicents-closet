import unittest

from PIL import Image, ImageDraw

from cv_service.colour import colour_name, dominant_palette, lab
from cv_service.category_support import support
from cv_service.labels import TAXONOMY
from cv_service.pipeline import GarmentPipeline
from cv_service.classification import CATEGORY_REVIEW
from unittest.mock import Mock

from cv_service.recognition_audit import audit
from cv_service.evaluation_metrics import recognition_metrics


class IntelligenceTests(unittest.TestCase):
    def test_category_can_pass_without_subtype_and_review_is_not_a_guess(self):
        label = dict(category="Tops", subcategory="Tank Top", split="held-out")
        rows = [dict(label, prediction={"category": "Tops"}),
                dict(label, prediction={"category": "Tops", "subcategory": "Tank Top", "reviewReason": "unclear"}),
                dict(label, split="development", prediction={"category": "Dresses", "subcategory": "Slip Dress"})]
        metrics = recognition_metrics(rows)
        self.assertEqual(metrics["broad"], [1, 3])
        self.assertEqual(metrics["splits"]["held-out"]["broad"], [1, 2])
        self.assertEqual(metrics["subtype"], [0, 3])
        self.assertEqual(metrics["unknownSubtypeAccepted"], [1, 2])
        self.assertEqual(metrics["byCategory"]["Tops"]["review"], 1)
        self.assertEqual(metrics["wrongConfidentBroad"], 1)
        self.assertEqual(metrics["subtypeMatrix"]["Tank Top"], {"Unknown": 1, "Review": 1, "Slip Dress": 1})

    def test_shared_taxonomy_includes_ambiguous_roles_and_new_constructions(self):
        self.assertEqual(set(TAXONOMY), {"Tops", "Bottoms", "Dresses", "Outerwear"})
        for category, expected in {
            "Tops": {"Button-Down Shirt", "Bodysuit", "Bustier", "Halter Top"},
            "Dresses": {"Corset Dress", "Asymmetric Dress", "Tiered Dress", "Romper"},
            "Bottoms": {"Cargo Trousers", "Wide-Leg Jeans", "A-Line Skirt"},
            "Outerwear": {"Waistcoat", "Outerwear Vest", "Cardigan", "Hoodie"},
        }.items():
            self.assertTrue(expected <= {v for names in TAXONOMY[category].values() for v in names})

    def test_straps_alone_do_not_confirm_a_dress(self):
        mask = Image.new("L", (132, 255))
        draw = ImageDraw.Draw(mask)
        for x in [36,94]:
            draw.line((x,5,x,44), fill=255, width=3)
        draw.rectangle((34,42,96,220), fill=255)
        self.assertFalse(support(mask, "Dresses", "Slip Dress"))
        draw.polygon([(34,105),(96,105),(122,235),(8,235)], fill=255)
        self.assertTrue(support(mask, "Dresses", "Slip Dress"))
        self.assertFalse(support(mask, "Bottoms", "Skirt"))

    def test_flared_band_requires_a_continuous_skirt(self):
        mask = Image.new("L", (140, 190))
        draw = ImageDraw.Draw(mask)
        draw.polygon([(40,5),(100,5),(130,175),(10,175)], fill=255)
        self.assertTrue(support(mask, "Bottoms", "Skirt"))
        draw.rectangle((60,80,80,188),fill=0)
        self.assertFalse(support(mask, "Bottoms", "Skirt"))

    def test_foreground_warning_cannot_be_promoted_by_geometry(self):
        pipeline = GarmentPipeline.__new__(GarmentPipeline)
        pipeline.classifier = Mock()
        prediction = dict(category="Tops", subcategory=None, reviewReason=CATEGORY_REVIEW,
                          containsWearer=True, scores=[])
        pipeline.classifier.classify.return_value = (prediction, {})
        image = Image.new("RGBA", (80, 140), "green")
        result = pipeline.analyze(image, image, image.getchannel("A"), "existing alpha")
        self.assertTrue(result["prediction"]["containsWearer"])
        self.assertEqual(result["prediction"]["reviewReason"], CATEGORY_REVIEW)
        self.assertEqual(result["attributes"], {})
        self.assertEqual(result["palette"], [])

    def test_colour_families_and_photographed_lab_values(self):
        for sample, label in [("1B191B", "Black"), ("4F332A", "Chocolate"), ("711E40", "Burgundy"),
                              ("213250", "Navy"), ("9BA68D", "Sage"), ("6F733D", "Olive"),
                              ("F7F7F7", "White"), ("EFD6B5", "Cream"), ("C5AE96", "Beige"),
                              ("B68F6B", "Tan"), ("858585", "Grey")]:
            self.assertEqual(colour_name(lab(list(bytes.fromhex(sample))))[0], label)
        photo = Image.new("RGBA", (130, 120), (255,0,0,0))
        draw = ImageDraw.Draw(photo)
        draw.rectangle((15,10,114,109), fill="#111111")
        draw.rectangle((15,10,54,109), fill="#303030")
        draw.rectangle((95,10,114,109), fill="#9BA68D")
        palette = dominant_palette(photo, include_lab=True)
        self.assertEqual([c["name"] for c in palette], ["Black", "Sage"])
        self.assertAlmostEqual(palette[0]["proportion"], .8, delta=.02)
        for c in palette:
            self.assertEqual(c["lab"], lab(list(bytes.fromhex(c["hex"][1:]))).round(2).tolist())

    def test_strong_rank_requires_an_accepted_matching_winner(self):
        scores = [{"label": k, "similarity": v} for k, v in
                  [("Tops", .33), ("Dresses", .29), ("Bottoms", .2), ("Outerwear", .18),
                   ("Blouse", .31), ("Shirt", .27)]]
        prediction = dict(category="Tops", subcategory="Blouse", scores=scores)
        rows = [dict(category="Dresses", subcategory="Maxi Dress", prediction=p) for p in
                [prediction, dict(prediction, reviewReason="multiple"), dict(prediction, subcategory="Shirt")]]
        metrics = recognition_metrics(rows)
        self.assertEqual(metrics["wrongHighMargin"], {"broad": [2, 2], "subtype": [1, 1]})
        self.assertEqual(metrics["wrongNamedSubtype"], [2, 2])

    def test_failure_ledger_keeps_changed_and_missing_cases(self):
        stop = dict(id="a", outcome="Recognition failed", prediction={"containsWearer": True})
        ready = dict(id="a", outcome="Automated validation passed")
        report = audit([stop, dict(stop, id="b")], [ready], {"a": "visible person"})
        self.assertEqual(report["wearerChanges"], ["a"])
        self.assertEqual(report["recovered"], ["a"])
        self.assertEqual(report["priorStops"]["a"]["note"], "visible person")
        self.assertIsNone(report["priorStops"]["b"]["after"])
        self.assertEqual(report["missing"], ["b"])
        with self.assertRaises(ValueError):
            audit([stop], [ready, ready], {})
