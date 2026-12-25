import unittest

from cv_service.fitting.construction import EASE, REGIONS, describe, ease_profile


class ConstructionTests(unittest.TestCase):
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
