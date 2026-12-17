import unittest

import numpy as np
from PIL import Image, ImageDraw

from cv_service.classification import decide_category
from cv_service.colour import dominant_palette
from cv_service.images import PhotoError, decode_photo, png_bytes
from cv_service.pipeline import garment_name
from cv_service.segmentation import Segmenter, has_separate_foregrounds, refine_matte, shoulder_structure


class VisionTests(unittest.TestCase):
    def test_validation_rejects_unreadable_and_animated_images(self):
        with self.assertRaises(PhotoError):
            decode_photo(b"malformed")
        self.assertEqual(decode_photo(png_bytes(Image.new("RGB", (44, 23)))).size, (44, 23))

    def test_palette_ignores_transparent_pixels(self):
        raw = Image.new("RGBA", (100, 100), (10, 230, 10, 0))
        ImageDraw.Draw(raw).rectangle((30, 20, 70, 80), fill=(185, 45, 47, 255))
        self.assertEqual(dominant_palette(raw), [{"name": "Red", "hex": "#B92D2F", "proportion": 1.0}])
        self.assertEqual(dominant_palette(Image.new("RGBA", (100, 100))), [])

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

    def test_decisions_distinguish_confident_uncertain_unsupported_and_multiple(self):
        ranks = [("Tops", 0.30), ("Outerwear", 0.25), ("Dresses", 0.23), ("Bottoms", 0.20)]
        self.assertEqual(decide_category(ranks, ("Unsupported object", 0.21), -0.02), ("Tops", None))
        self.assertIn("unsupported", decide_category(ranks, ("Unsupported object", 0.34), -0.02)[1])
        self.assertIn("multiple", decide_category(ranks, ("Multiple garments", 0.29), 0.02)[1])
        self.assertIn("ambiguous", decide_category([("Tops", 0.28), ("Outerwear", 0.27)],
                                                    ("Unsupported object", 0.22), -0.01)[1])

    def test_generated_name_uses_only_accepted_values(self):
        prediction = {"category": "Tops", "subcategory": "Tank Top", "reviewReason": None}
        self.assertEqual(garment_name(prediction, [{"name": "Black", "proportion": 0.74}], {}), "Black Tank Top")
        prediction["reviewReason"] = "Unclear"
        self.assertEqual(garment_name(prediction, [], {}), "Garment to review")
