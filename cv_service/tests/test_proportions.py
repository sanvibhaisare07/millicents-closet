import unittest

import numpy as np
from PIL import Image, ImageDraw, ImageOps

from cv_service.fitting.engine import fit_garment
from cv_service.fitting.coverage import inspect_coverage
from cv_service.fitting.profiles import FitError
from cv_service.fitting.landmarks import extract
from cv_service.fitting.proportions import length_ranges, measure
from cv_service.fitting.sleeves import extract_sleeves
from cv_service.images import png_bytes


def fitted(mask, profile, hints=None):
    photo = Image.new("RGBA", mask.size, "#705139")
    photo.putalpha(mask)
    return fit_garment(png_bytes(photo), png_bytes(mask), profile, hints=hints)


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
    def test_paired_corset_straps_and_pointed_hem_keep_their_shape(self):
        mask = tank(175)
        ImageDraw.Draw(mask).polygon([(51, 175), (148, 175), (100, 190)], 255)
        result = fitted(mask, "strapless", {"subcategory": "Corset"})
        self.assertEqual(result.metadata["resolvedProfile"], "tank")
        self.assertIn("shoulder", result.metadata["targetLandmarks"])
        self.assertLess(result.metadata["validation"]["maxAnisotropy"], 4.2)
        self.assertFalse(result.metadata["validation"]["quality"]["review"])

    def test_diagonal_hem_keeps_the_bust_axis_and_slope_in_both_directions(self):
        mask = Image.new("L", (250, 310))
        ImageDraw.Draw(mask).polygon([(35, 20), (195, 20), (185, 115), (230, 274),
                                      (203, 275), (27, 173), (45, 110)], 255)
        for source in (mask, ImageOps.mirror(mask)):
            result = fitted(source, "strapless")
            self.assertEqual(result.metadata["structure"]["hemShape"], "asymmetric")
            coverage = result.metadata["validation"]["coverage"]
            self.assertLess(abs(coverage["hemError"]), 3)
            self.assertFalse(coverage["review"])
            # An inverted slope must still fail the comparison.
            flipped = ImageOps.mirror(result.image)
            review = inspect_coverage(result.wearable.image, flipped, result.mesh)["review"]
            self.assertIn("hem tilt", review)

    def test_six_rendered_shirts_keep_their_hems_in_the_requested_bands(self):
        for end, (name, (start, stop)) in zip((100, 117, 134, 160, 200, 265), length_ranges().items(), strict=True):
            with self.subTest(length=name):
                result = fitted(shirt(end), "tee")
                validation = result.metadata["validation"]
                self.assertEqual(result.metadata["structure"]["targetRange"], name)
                coverage = validation["coverage"]
                self.assertTrue(start <= coverage["centerHemY"] <= stop)
                self.assertEqual(coverage["armContact"], [True, True])
                self.assertEqual(coverage["shoulderContact"], [True, True])
                self.assertGreater(coverage["bands"]["bust"]["fraction"], .95)
                self.assertIn("rightSleeve", validation["regionalScale"])

    def test_coverage_is_length_and_family_specific(self):
        for end, waist in ((124, False), (173, True)):
            result = fitted(tank(end), "tank")
            validation = result.metadata["validation"]
            summary = validation["coverage"]
            self.assertIsNone(summary["armContact"])
            self.assertEqual(summary["bands"]["waist"]["expected"], waist)
            self.assertLess(abs(summary["hemError"]), 6)
            self.assertIn("vertical", validation["regionalScale"]["torso"])

    def test_lost_bust_and_new_openings_are_detected(self):
        result = fitted(tank(), "tank")
        image = result.image.copy()
        draw = ImageDraw.Draw(image)
        draw.rectangle((354, 532, 400, 563), fill=0)
        draw.rectangle((235, 550, 251, 605), fill="white")
        checks = inspect_coverage(result.image, image, result.mesh)
        self.assertIn("new opening", checks["review"])
        self.assertIn("new disconnected cloth", checks["review"])
        draw.rectangle((200, 467, 550, 500), fill=0)
        with self.assertRaisesRegex(FitError, "bust"):
            inspect_coverage(result.image, image, result.mesh)

    def test_tank_hems_move_below_a_stable_neckline(self):
        results = [fitted(tank(end), "tank") for end in (124, 173, 257)]
        for key in ("shoulder", "neckline", "bust"):
            for result in results[1:]:
                np.testing.assert_allclose(results[0].mesh.target_landmarks[key],
                                           result.mesh.target_landmarks[key], atol=6)
        self.assertLess(results[0].image.getbbox()[3], 630)
        self.assertGreater(results[1].image.getbbox()[3], 690)
        self.assertGreater(results[2].image.getbbox()[3], 896)

    def test_length_correction_does_not_move_sleeves_or_shoulder(self):
        regular = fitted(shirt(160), "tee")
        waist = fitted(shirt(160), "tee", {"garmentLength": "Waist length", "manualLength": True})
        for key in ("shoulder", "sleeve", "neckline"):
            np.testing.assert_allclose(regular.mesh.target_landmarks[key], waist.mesh.target_landmarks[key], atol=1)
        self.assertGreater(regular.image.getbbox()[3] - waist.image.getbbox()[3], 36)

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

    def test_metadata_separates_size_from_length_and_records_cuff_seams(self):
        loose = fitted(shirt(160), "tee", {"fit": "Oversized", "pattern": "Striped",
                       "garmentLength": "Regular", "manualLength": True})
        tight = fitted(shirt(160), "tee", {"fit": "Fitted", "garmentLength": "Regular", "manualLength": True})
        for result in (loose, tight):
            self.assertEqual(result.metadata["structure"]["targetRange"], "regular")
            self.assertIn("cuffLeft", result.metadata["detailPixels"])
            self.assertIn("hemCenter", result.metadata["detailPixels"])
        self.assertEqual(loose.metadata["structure"]["pattern"], "Striped")
        self.assertGreater(np.ptp(loose.mesh.target_landmarks["waist"][:, 0]),
                           np.ptp(tight.mesh.target_landmarks["waist"][:, 0]))
