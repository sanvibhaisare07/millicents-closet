import unittest

from PIL import Image, ImageDraw

from cv_service.fitting.lower import lower_mesh, refine_inseam


def trousers():
    mask = Image.new("L", (260, 470))
    ImageDraw.Draw(mask).polygon([(55, 15), (202, 15), (224, 145), (216, 450), (160, 450),
                                  (132, 147), (97, 450), (28, 450), (32, 141)], fill=255)
    return mask


class LowerTests(unittest.TestCase):
    def test_partial_background_between_open_seams(self):
        photo = Image.new("RGBA", trousers().size, (21, 20, 24, 255))
        photo.paste((245, 240, 232, 0), mask=trousers().point(lambda x: 255-x))
        draw = ImageDraw.Draw(photo)
        draw.rectangle((129, 278, 134, 298), fill=(245, 240, 232, 197))
        draw.rectangle((129, 310, 134, 316), fill=(245, 240, 232, 255))
        result = refine_inseam(photo)
        self.assertEqual(result.getpixel((132, 290))[3], 0)
        self.assertEqual(result.getpixel((132, 312))[3], 255)
        self.assertEqual(photo.getpixel((132, 290))[3], 197)

    def test_rise_moves_waist_only(self):
        meshes = [lower_mesh(trousers(), "wide", hints={"subcategory": f"{rise}-rise Wide-leg Jeans"})
                  for rise in ("High", "Mid", "Low")]
        self.assertEqual([round(m.target_landmarks["waistband"][0, 1]) for m in meshes], [639, 699, 744])
        for name in ("crotch", "knee", "openings", "hem"):
            self.assertTrue(all((m.target_landmarks[name] == meshes[0].target_landmarks[name]).all() for m in meshes))

    def test_opening_ease_is_independent_from_rise(self):
        fitted, boot, wide = [lower_mesh(trousers(), profile, hints={"subcategory": name})
                              for profile, name in (("pants", "Leggings"), ("flare", "Bootcut Jeans"),
                                                    ("wide", "Wide-Leg Jeans"))]
        self.assertEqual(fitted.lower["structure"]["legSilhouette"], "fitted")
        self.assertLess(fitted.target_landmarks["hem"][1, 0], boot.target_landmarks["hem"][1, 0])
        self.assertLess(fitted.target_landmarks["hem"][1, 0], wide.target_landmarks["hem"][1, 0])
        self.assertGreater(fitted.lower["targetLegContours"][-1][3] - fitted.lower["targetLegContours"][-1][2], 10)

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
