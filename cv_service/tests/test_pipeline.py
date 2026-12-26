from io import BytesIO
from pathlib import Path
import unittest

import numpy as np
from PIL import Image, ImageCms, ImageDraw

from cv_service.bundled_sources import intact_bundled_source
from cv_service.classification import CATEGORY_REVIEW, FOREGROUND_REVIEW, GarmentClassifier, decide_category
from cv_service.colour import colour_name, dominant_palette, lab
from cv_service.images import PhotoError, decode_photo, png_bytes
from cv_service.pipeline import confirm_top_structure, garment_name
from cv_service.pattern import stripe_evidence
from cv_service.segmentation import Segmenter, has_separate_foregrounds, has_short_legs, isolated_trousers, possible_wearer, refine_matte, shoulder_structure


class VisionTests(unittest.TestCase):
    def test_single_head_above_shoulders_is_not_two_straps_or_a_hood(self):
        for scale in (1, 6):
            base = Image.new("L", (64, 100))
            ImageDraw.Draw(base).rectangle((12, 29, 51, 89), fill=255)
            for filled in (True, False):
                mask = base.copy()
                draw = ImageDraw.Draw(mask)
                draw.rectangle((24, 8, 39, 28), outline=255, width=2, fill=255 if filled else None)
                self.assertEqual(possible_wearer(mask.resize((64*scale, 100*scale))), filled)
            ImageDraw.Draw(base).rectangle((18, 8, 45, 29), outline=255, width=3)
            self.assertFalse(possible_wearer(base))

    def test_sleeve_evidence_only_resolves_category_ambiguity_on_isolated_tops(self):
        mask = Image.new("L", (200, 220))
        ImageDraw.Draw(mask).polygon([(50, 35), (150, 35), (189, 77), (162, 99), (151, 85),
                                      (150, 172), (52, 172), (51, 85), (38, 99), (11, 77)], fill=255)
        for wearer in (False, True):
            prediction = {"category": "Tops", "subcategory": "Tank Top", "reviewReason": None,
                          "scores": [{"similarity": .28}, {"similarity": .26}], "containsWearer": wearer}
            confirm_top_structure(prediction, mask)
            self.assertEqual(prediction["subcategory"], "Tank Top" if wearer else "T-shirt")

    def test_consistent_trouser_ends_require_clear_level_hems(self):
        mask = Image.new("L", (200, 340))
        draw = ImageDraw.Draw(mask)
        draw.polygon([(50, 12), (150, 12), (133, 320), (110, 320),
                      (100, 85), (90, 320), (67, 320)], 255)
        self.assertTrue(isolated_trousers(mask))
        self.assertFalse(isolated_trousers(mask.crop((0, 12, 200, 340))))
        draw.rectangle((47, 315, 85, 329), 255)
        self.assertFalse(isolated_trousers(mask))

    def test_clear_long_sleeves_resolve_review_without_overriding_a_wearer(self):
        mask = Image.new("L", (340, 400))
        ImageDraw.Draw(mask).polygon([(20, 360), (48, 95), (68, 54), (136, 28), (200, 28),
                                      (270, 54), (292, 95), (320, 360), (260, 360), (258, 320),
                                      (80, 320), (78, 360)], 255)
        for wearer in (True, False):
            proposal = {"category": "Tops", "subcategory": None, "containsWearer": wearer,
                        "scores": [{"similarity": .29}, {"similarity": .28}], "reviewReason": CATEGORY_REVIEW}
            confirm_top_structure(proposal, mask)
            self.assertEqual(proposal["subcategory"], None if wearer else "Long-Sleeved Top")
            self.assertEqual(proposal["reviewReason"], CATEGORY_REVIEW if wearer else None)

    def test_skirt_needs_two_cuffs_and_competing_top_evidence_to_change_category(self):
        mask = Image.new("L", (280, 360))
        draw = ImageDraw.Draw(mask)
        draw.rectangle((20, 20, 260, 260), 255)
        scores = [{"label": "Bottoms", "similarity": .31}, {"label": "Tops", "similarity": .29}]
        prediction = {"category": "Bottoms", "subcategory": "Skirt", "scores": scores, "reviewReason": None}
        confirm_top_structure(prediction, mask)
        self.assertEqual(prediction["category"], "Bottoms")
        draw.rectangle((20, 220, 59, 332), 255)
        draw.rectangle((218, 220, 260, 332), 255)
        confirm_top_structure(prediction, mask)
        self.assertEqual(prediction["subcategory"], "Off-Shoulder Top")
        self.assertEqual(prediction["category"], "Tops")

    def test_a_cropped_detail_is_not_a_strapless_top(self):
        mask = Image.new("L", (240, 340))
        ImageDraw.Draw(mask).rectangle((0, 34, 239, 339), 255)
        pred = {"category": "Tops", "subcategory": "Strapless Top", "scores": [], "reviewReason": None}
        confirm_top_structure(pred, mask)
        self.assertIsNone(pred["subcategory"])
        self.assertIn("hem", pred["reviewReason"])

    def test_dark_shades_keep_chromatic_dyes(self):
        for rgb, name in [((69, 47, 39), "Chocolate"), ((27, 37, 56), "Navy"),
                          ((36, 34, 35), "Black"), ((61, 60, 61), "Charcoal")]:
            self.assertEqual(colour_name(lab(np.array(rgb)))[0], name)

    def test_foreground_stripes_use_repetition_across_the_garment(self):
        image = Image.new("RGBA", (120, 132), (0, 0, 0, 0))
        draw = ImageDraw.Draw(image)
        for y in range(10, 110, 10):
            draw.rectangle((15, y, 104, y + 9), fill="#f0dfc7" if (y // 10) % 2 else "#412d24")
        self.assertGreater(stripe_evidence(image), .43)
        draw.rectangle((15, 10, 104, 109), fill="#412d24")
        draw.line((15, 60, 104, 60), fill="#f0dfc7", width=3)
        self.assertEqual(stripe_evidence(image), 0)

    def test_bundled_sources_require_exact_matches(self):
        folder = Path(__file__).resolve().parents[2] / "assets/millicents-closet-assets/clothing"
        for cutout in (folder / "cutouts").glob("*.png"):
            with self.subTest(name=cutout.name):
                upload = cutout.read_bytes()
                self.assertEqual(intact_bundled_source(upload), (folder / "thumbnails" / cutout.name).read_bytes())
                self.assertIsNone(intact_bundled_source(upload + b"different upload"))

    def test_validation_rejects_unreadable_and_animated_images(self):
        with self.assertRaises(PhotoError):
            decode_photo(b"malformed")
        self.assertEqual(decode_photo(png_bytes(Image.new("RGB", (44, 23)))).size, (44, 23))

    def test_palette_ignores_transparent_pixels(self):
        raw = Image.new("RGBA", (100, 100), (10, 230, 10, 0))
        ImageDraw.Draw(raw).rectangle((30, 20, 70, 80), fill=(185, 45, 47, 255))
        self.assertEqual(dominant_palette(raw), [{"name": "Red", "family": "Red", "hex": "#B92D2F", "proportion": 1.0}])
        self.assertEqual(dominant_palette(Image.new("RGBA", (100, 100))), [])

    def test_palette_preserves_significant_pattern_colours_with_observed_swatches(self):
        raw = Image.new("RGBA", (100, 100), (50, 220, 80, 150))
        draw = ImageDraw.Draw(raw)
        draw.rectangle((10, 10, 89, 89), fill="#B92D2F")
        draw.rectangle((10, 10, 39, 89), fill="#213250")
        draw.rectangle((40, 10, 43, 89), fill="#BC2E30")
        draw.rectangle((60, 60, 61, 61), fill="#FFF01A")
        colours = dominant_palette(raw)
        self.assertEqual([(item["name"], item["hex"]) for item in colours],
                         [("Red", "#B92D2F"), ("Navy", "#213250")])
        self.assertAlmostEqual(colours[1]["proportion"], .37, delta=.04)

    def test_palette_ignores_a_small_connected_mask_leak(self):
        raw = Image.new("RGBA", (100, 100), (240, 235, 230, 0))
        draw = ImageDraw.Draw(raw)
        draw.rectangle((20, 15, 79, 85), fill="#28201F")
        draw.rectangle((43, 70, 73, 99), fill=(240, 235, 230, 255))
        draw.rectangle((32, 30, 55, 52), fill=(240, 235, 230, 255))
        self.assertGreater(dominant_palette(raw)[1]["proportion"], .25)
        colours = dominant_palette(raw, check_background=True)
        self.assertEqual([item["name"] for item in colours], ["Black", "White"])
        self.assertAlmostEqual(colours[1]["proportion"], .14, delta=.02)

    def test_shade_names_distinguish_neutrals_and_saturation(self):
        cases = {"#29221C": "Black", "#4A4849": "Charcoal", "#898A8B": "Grey", "#F3F3F3": "White",
                 "#F2E8D9": "Ivory", "#EFD6B5": "Cream", "#C5AE96": "Beige", "#213250": "Navy",
                 "#627B9C": "Denim Blue", "#3064AB": "Blue"}
        for hex_value, name in cases.items():
            with self.subTest(hex_value=hex_value):
                self.assertEqual(colour_name(lab(list(bytes.fromhex(hex_value[1:]))))[0], name)

    def test_embedded_srgb_and_invalid_profiles_preserve_alpha(self):
        photo = Image.new("RGBA", (12, 12), (25, 45, 110, 100))
        valid = ImageCms.ImageCmsProfile(ImageCms.createProfile("sRGB")).tobytes()
        for profile in (valid, b"invalid profile"):
            with self.subTest(valid=profile == valid):
                output = BytesIO()
                photo.save(output, "PNG", icc_profile=profile)
                decoded = decode_photo(output.getvalue())
                self.assertEqual(decoded.tobytes(), photo.tobytes())
                self.assertNotIn("icc_profile", decoded.info)

    def test_existing_transparency_and_original_colours_are_preserved(self):
        photo = Image.new("RGBA", (100, 100), (40, 30, 10, 0))
        ImageDraw.Draw(photo).rectangle((20, 20, 80, 80), fill=(100, 80, 50, 255))
        cutout, mask, source = Segmenter.__new__(Segmenter).extract(photo)
        self.assertEqual(source, "existing alpha")
        self.assertEqual(cutout.tobytes(), photo.tobytes())
        self.assertEqual(mask.tobytes(), photo.getchannel("A").tobytes())

    def test_separate_foregrounds_are_detected_without_counting_small_fragments(self):
        mask = Image.new("L", (80, 80))
        drawing = ImageDraw.Draw(mask)
        drawing.rectangle((4, 7, 23, 60), fill=255)
        drawing.rectangle((60, 7, 62, 10), fill=255)
        self.assertFalse(has_separate_foregrounds(mask))
        drawing.rectangle((44, 13, 68, 55), fill=255)
        self.assertTrue(has_separate_foregrounds(mask))

    def test_guided_matte_keeps_a_thin_structure_and_clear_background(self):
        photo = Image.new("RGB", (31, 31), "white")
        drawing = ImageDraw.Draw(photo)
        drawing.rectangle((14, 3, 15, 27), fill="black")
        saliency = np.zeros((31, 31), dtype=np.float32)
        saliency[3:28, 13:17] = .19
        saliency[3:28, 14:16] = .49
        saliency[12, 14] = 0
        matte = refine_matte(photo, saliency)
        self.assertGreater(matte[18, 14], matte[18, 13])
        self.assertEqual(matte[12, 14], 0)
        self.assertEqual(matte[18, 10], 0)

    def test_shoulder_geometry_distinguishes_spaghetti_from_wide_straps(self):
        for width, label in [(6, "Spaghetti Straps"), (14, "Wide Shoulder Straps")]:
            mask = Image.new("L", (100, 100))
            drawing = ImageDraw.Draw(mask)
            drawing.rectangle((10, 34, 89, 91), fill=255)
            drawing.rectangle((15, 10, 14 + width, 34), fill=255)
            drawing.rectangle((85 - width, 10, 84, 34), fill=255)
            self.assertEqual(shoulder_structure(mask), label)
        bandeau = Image.new("L", (100, 100))
        ImageDraw.Draw(bandeau).rectangle((12, 9, 87, 87), fill=255)
        self.assertEqual(shoulder_structure(bandeau), "Strapless")

    def test_shoulder_geometry_handles_split_thin_straps(self):
        mask = Image.new("L", (120, 190))
        draw = ImageDraw.Draw(mask)
        draw.rectangle((10, 61, 109, 182), fill=255)
        for x in (26, 30, 89, 93):
            draw.line((x, 10, x, 61), fill=255, width=2)
        self.assertEqual(shoulder_structure(mask), "Spaghetti Straps")

    def test_decisions_distinguish_confident_uncertain_unsupported_and_multiple(self):
        ranks = [("Tops", 0.30), ("Outerwear", 0.25), ("Dresses", 0.23), ("Bottoms", 0.20)]
        self.assertEqual(decide_category(ranks, unsupported_votes=1), ("Tops", None))
        rejected = decide_category(ranks, unsupported_votes=2)
        self.assertIsNone(rejected[0])
        self.assertIn("unsupported", rejected[1])
        self.assertIn("multiple", decide_category(ranks, multiple_votes=2)[1])
        close = [("Tops", 0.28), ("Outerwear", 0.27)]
        self.assertIn("ambiguous", decide_category(close)[1])
        self.assertEqual(decide_category(close, view_margin=.012), ("Tops", None))

    def test_consistent_bottoms_can_be_catalogued_while_reporting_the_wearer(self):
        classifier = GarmentClassifier.__new__(GarmentClassifier)

        def rank(_view, labels):
            values = {"Unsupported object": .15, "Multiple garments": .17, "Person in foreground": .29,
                      "Garment alone": .22, "Visible body details": .30, "Isolated flat lay": .24}
            return [(label, values[label]) for label in labels]

        classifier.rank = rank
        for category, agrees, expected in (("Bottoms", True, None), ("Bottoms", False, FOREGROUND_REVIEW),
                                          ("Tops", True, FOREGROUND_REVIEW)):
            with self.subTest(category=category, agrees=agrees):
                views = dict.fromkeys(("original", "cutout", "paddedCrop"), None)
                ranked = [(category, .30), ("Dresses", .27)]
                view_ranks = dict.fromkeys(views, ranked)
                if not agrees:
                    view_ranks["cutout"] = [("Dresses", .28), (category, .27)]
                _, reason, info = classifier.validate(views, view_ranks, dict.fromkeys(views, ("Jeans", .30)), ranked, None, agrees)
                self.assertEqual(reason, expected)
                self.assertTrue(info["containsWearer"])

    def test_short_legs_require_a_waist_and_a_persistent_gap(self):
        for height, split, expected in ((78, True, True), (78, False, False), (154, True, False)):
            mask = Image.new("L", (120, height + 12))
            draw = ImageDraw.Draw(mask)
            draw.rectangle((12, 6, 107, height + 5), fill=255)
            if split:
                draw.rectangle((53, round(.58 * height), 66, height + 5), fill=0)
            self.assertEqual(has_short_legs(mask), expected)

    def test_generated_name_uses_only_accepted_values(self):
        prediction = {"category": "Tops", "subcategory": "Tank Top", "reviewReason": None}
        self.assertEqual(garment_name(prediction, [{"name": "Black", "proportion": 0.74}], {}), "Black Tank Top")
        prediction["reviewReason"] = "Unclear"
        self.assertEqual(garment_name(prediction, [], {}), "Garment to review")
