import unittest

from PIL import Image, ImageDraw, ImageOps

from cv_service.fitting.landmarks import extract
from cv_service.fitting.proportions import measure
from cv_service.fitting.sleeves import extract_sleeves


def tank(end=173, straps=0):
    mask = Image.new("L", (200, 360))
    draw = ImageDraw.Draw(mask)
    draw.polygon([(43, 63 + straps), (101, 74 + straps), (156, 63 + straps),
                  (153, end + straps), (48, end + straps)], fill=255)
    for x in (44, 132):
        draw.rectangle((x, 28, x + 23, 76 + straps), fill=255)
    return mask


def shirt(end, sleeve=0):
    mask = Image.new("L", (260, 310))
    ImageDraw.Draw(mask).polygon([(78, 35), (108, 24), (118, 36), (143, 36), (153, 24),
                                  (184, 35), (219 + sleeve, 77), (192 + sleeve, 99),
                                  (181, 85), (180, end), (82, end), (81, 85),
                                  (68 - sleeve, 99), (41 - sleeve, 77)], fill=255)
    return mask


class ProportionTests(unittest.TestCase):
    def test_padding_does_not_change_torso_measurements(self):
        def plan(mask):
            return measure(mask, "tank", extract(mask, "tank").landmarks)
        base = plan(tank())
        padded = plan(ImageOps.expand(tank(), (30, 49, 320, 80)))
        self.assertAlmostEqual(base.target, padded.target)
        self.assertEqual(base.measurements["torsoWidth"], padded.measurements["torsoWidth"])
        self.assertLess(abs(plan(tank(straps=22)).target - base.target), 12)

    def test_the_same_sleeves_allow_each_length(self):
        def plan(end, extra=0, hints=None):
            mask = shirt(end, extra)
            shape = extract_sleeves(mask)
            return measure(mask, "tee", shape.rows, sleeves=shape.sleeves, hints=hints)
        names = [plan(end).structure["targetRange"] for end in (100, 117, 134, 160, 200, 265)]
        self.assertEqual(names, ["micro-cropped", "cropped", "waist-length", "regular", "hip-length", "longline"])
        self.assertAlmostEqual(plan(160).target, plan(160, 18).target, delta=6)
        explicit = plan(160, hints={"garmentLength": "Waist Length", "manualLength": True})
        self.assertEqual(explicit.structure["targetRange"], "waist-length")
        self.assertEqual(plan(160, hints={"garmentLength": "Cropped"}).structure["targetRange"], "regular")
