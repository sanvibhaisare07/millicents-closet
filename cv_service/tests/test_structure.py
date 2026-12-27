import unittest

from PIL import Image, ImageDraw, ImageOps

from cv_service.structure import features, describe_mask
from cv_service.colour import lab, colour_name


class ConstructionTests(unittest.TestCase):
    def test_colour_hue_before_shadow(self):
        for rgb, label in [([82,33,33], "Burgundy"), ([61,41,34], "Chocolate"),
                           ([151,112,110], "Mauve"), ([20,19,18], "Black")]:
            self.assertEqual(colour_name(lab(rgb))[0], label)

    def test_attachment_independent_of_crop_and_direction(self):
        mask = Image.new("L", (100, 160))
        ImageDraw.Draw(mask).polygon([(2, 55), (82, 5), (98, 5), (99, 154), (1, 154)], 255)
        for m in (mask, ImageOps.expand(ImageOps.mirror(mask), 45)):
            self.assertEqual(features(m)["shoulder"], "one shoulder")
            self.assertEqual(describe_mask(m)["fastening"]["confidence"], "unknown")

    def test_no_inference_over_supplied_neckline(self):
        mask = Image.new("L", (100, 100), 255)
        result = describe_mask(mask, {"neckline":"Cowl", "category":"Tops"})
        self.assertEqual(result["neckline"]["value"], "Cowl")
        self.assertIsNone(result["shoulder"]["value"])
