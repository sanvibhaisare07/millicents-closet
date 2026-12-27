import unittest

import numpy as np
from PIL import Image, ImageDraw

from cv_service.fitting.engine import fit_garment
from cv_service.fitting.hanging import outline
from cv_service.fitting.calibration import body_landmarks
from cv_service.images import png_bytes
from cv_service.segmentation import clear_sleeve_gaps


def pullover():
    mask = Image.new("L", (340, 400))
    ImageDraw.Draw(mask).polygon([(20, 360), (48, 95), (68, 54), (136, 28), (200, 28),
                                  (270, 54), (292, 95), (320, 360), (260, 360), (258, 320),
                                  (80, 320), (78, 360)], 255)
    return mask


class HangingTests(unittest.TestCase):
    def test_recover_both_cuffs_below_shorter_hem_without_cutting_prints(self):
        photo = Image.new("RGB", (140, 108), "#eee5da")
        draw = ImageDraw.Draw(photo)
        polygon = [(10, 100), (35, 16), (59, 6), (81, 6), (105, 16), (130, 100),
                   (110, 100), (98, 60), (98, 81), (42, 81), (42, 60), (30, 100)]
        draw.polygon(polygon, "#423434")
        draw.rectangle((60, 55, 80, 65), "#eee5da")
        mask = Image.new("L", photo.size)
        ImageDraw.Draw(mask).polygon(polygon[:6], 255)
        original = np.array(mask)
        corrected = clear_sleeve_gaps(photo, original)
        self.assertEqual(corrected[60, 70], 255)
        self.assertEqual(original[80, 39], 255)
        self.assertEqual(corrected[80, 39], 0)
        self.assertEqual(corrected[80, 101], 0)
        self.assertIsNotNone(outline(Image.fromarray(corrected)))
        pale = Image.new("RGB", photo.size, "#eee5da")
        ImageDraw.Draw(pale).polygon(polygon, "#f4efec")
        np.testing.assert_array_equal(clear_sleeve_gaps(pale, original), original)

    def test_joined_sleeves_land_on_both_wrists_and_preserve_body(self):
        mask = pullover()
        cutout = Image.new("RGBA", mask.size, "#593528")
        cutout.putalpha(mask)
        body = body_landmarks()
        for profile in ("tee", "auto"):
            result = fit_garment(png_bytes(cutout), png_bytes(mask), profile)
            self.assertEqual(result.metadata["structure"]["sleeveLayout"], "hanging")
            self.assertGreater(result.metadata["validation"]["sourceCoverage"], .97)
            for i, side in enumerate(("Left", "Right")):
                np.testing.assert_allclose(result.mesh.target_landmarks["sleeve"][i], body["wrist"+side])
                x, y = body["elbow"+side]
                self.assertGreater(result.image.getpixel((round(x), round(y)))[3], 220)

    def test_foldover_band_stays_across_the_upper_arms(self):
        mask = Image.new("L", (340, 340))
        ImageDraw.Draw(mask).polygon([(30, 30), (80, 63), (155, 84), (220, 79), (300, 32),
                                      (308, 155), (278, 151), (271, 262), (63, 262),
                                      (56, 151), (25, 154)], 255)
        cutout = Image.new("RGBA", mask.size, "#4b3f54")
        cutout.putalpha(mask)
        result = fit_garment(png_bytes(cutout), png_bytes(mask), "off-shoulder")
        coverage = result.metadata["validation"]["coverage"]
        self.assertEqual(coverage["armContact"], [True, True])
        self.assertGreater(coverage["centerNeckY"], body_landmarks()["shoulderLeft"][1])
        self.assertLess(coverage["centerNeckY"], body_landmarks()["bustCenter"][1])

    def test_cuff_contact_is_distinct_from_a_truncated_arm(self):
        mask = pullover()
        self.assertIsNotNone(outline(mask.crop((0, 0, 321, 400))))
        self.assertIsNone(outline(mask.crop((0, 0, 291, 400))))
        ImageDraw.Draw(mask).rectangle((111, 0, 229, 81), 0)
        self.assertIsNotNone(outline(mask))

    def test_rejects_incomplete_views_and_solid_blocks(self):
        self.assertIsNone(outline(pullover().crop((0, 0, 340, 300))))
        mask = Image.new("L", (340, 400))
        ImageDraw.Draw(mask).rectangle((20, 20, 320, 360), 255)
        self.assertIsNone(outline(mask))
        self.assertIsNone(outline(mask, True))
