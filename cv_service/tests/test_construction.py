import unittest
import numpy as np

from cv_service.fitting.calibration import contours, direction, extent, body_landmarks

from cv_service.fitting.construction import EASE, REGIONS, describe, ease_profile


class ConstructionTests(unittest.TestCase):
    def test_contour_directions_and_scale(self):
        for region, rows in contours().items():
            self.assertTrue(np.all((rows >= 0) & (rows <= 1)))
            self.assertTrue(np.all(rows[:, 2] > rows[:, 1]))
            self.assertTrue(np.all(np.diff(rows[:, 0]) > 0))
            self.assertAlmostEqual(np.linalg.norm(direction(region, 800)), 1)
        self.assertLess(direction("armLeft", 770)[0], 0)
        self.assertGreater(direction("armRight", 770)[0], 0)
        np.testing.assert_allclose(extent("torso", body_landmarks()["waistCenter"][1]), [289, 468])

    def test_regional_presets(self):
        for name in EASE:
            profile = ease_profile(name.replace("-", " ") + " fit")
            self.assertEqual(profile["style"], name)
            self.assertEqual(set(profile["ease"]), set(REGIONS))
        flare = ease_profile("Flared")["ease"]
        self.assertGreater(flare["lowerLeg"], flare["knee"])

    def test_length_and_material_do_not_follow_width(self):
        def plan(style):
            return describe({"targetHemY": 600}, {"fit": style}, {}, False)
        self.assertEqual(plan("fitted")["lengthProfile"], plan("oversized")["lengthProfile"])
        self.assertEqual(plan("structured")["stretch"], "unknown")
        self.assertEqual(plan("regular")["stiffness"], "unknown")
