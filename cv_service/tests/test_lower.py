import unittest

from PIL import Image, ImageDraw

from cv_service.fitting.lower import lower_mesh


def trousers():
    mask = Image.new("L", (260, 470))
    ImageDraw.Draw(mask).polygon([(55, 15), (202, 15), (224, 145), (216, 450), (160, 450),
                                  (132, 147), (97, 450), (28, 450), (32, 141)], fill=255)
    return mask


class LowerTests(unittest.TestCase):
    def test_distinct_inner_and_outer_seams_and_rise(self):
        mesh = lower_mesh(trousers(), "pants", hints={"subcategory": "Low-rise Jeans"})
        self.assertEqual(mesh.lower["structure"]["waistRise"], "low")
        data = mesh.lower["measurements"]
        self.assertGreater(data["legLength"], 290)
        self.assertGreater(data["crotchDepth"], 110)
        for region in ("thigh", "knee", "calf", "opening"):
            station = data["legs"][region]
            self.assertLess(station["left"][1], station["right"][0])
        self.assertGreater(data["openingAsymmetry"], 0.04)
