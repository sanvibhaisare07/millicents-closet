import unittest

import numpy as np
from PIL import Image, ImageDraw

from cv_service.fitting.waistband import band_surface
from cv_service.fitting.lower import lower_mesh, refine_inseam
from cv_service.fitting.occlusion import band_height
from cv_service.fitting.engine import fit_garment
from cv_service.images import png_bytes


def trousers():
    mask = Image.new("L", (260, 470))
    ImageDraw.Draw(mask).polygon([(55, 15), (202, 15), (224, 145), (216, 450), (160, 450),
                                  (132, 147), (97, 450), (28, 450), (32, 141)], fill=255)
    return mask


class LowerTests(unittest.TestCase):
    def test_rear_band_requires_bilateral_edge_and_preserves_holes(self):
        photo = Image.new("RGBA", (240, 210))
        for x in range(20, 221):
            depth = 1-((x-120)/100)**2
            ImageDraw.Draw(photo).line((x, 10+round(6*depth), x, 195), (40, 40, 40, 255))
        self.assertIsNone(band_surface(photo)[1].getbbox())
        for x in range(20, 221):
            photo.putpixel((x, 10+round(16*(1-((x-120)/101)**2))), (170, 170, 170, 255))
        photo.putpixel((120, 102), (0, 0, 0, 0))
        front, rear = band_surface(photo)
        self.assertIsNotNone(rear.getbbox())
        self.assertEqual(front.getpixel((120, 20))[3], 0)
        self.assertEqual(photo.getpixel((120, 20))[3], 255)
        self.assertEqual(front.getpixel((120, 102))[3], 0)
        self.assertEqual(front.getpixel((120, 26)), photo.getpixel((120, 26)))

    def test_waist_seam_requires_horizontal_support(self):
        photo = Image.new("L", (240, 150), 60)
        draw = ImageDraw.Draw(photo)
        columns = np.arange(30, 211)
        edge = np.full(len(columns), 25)
        draw.rectangle((116, 42, 123, 51), 160)
        self.assertIsNone(band_height(photo, columns, edge))
        draw.rectangle((30, 55, 210, 57), 120)
        self.assertAlmostEqual(band_height(photo, columns, edge), 30, delta=2)

    def test_angled_skirt_preserves_slit_and_has_no_leg_requirement(self):
        mask = Image.new("L", (300, 480))
        ImageDraw.Draw(mask).polygon([(65, 12), (226, 12), (264, 452), (154, 440),
                                      (136, 272), (114, 423), (32, 378)], fill=255)
        photo = Image.new("RGBA", mask.size, "#655526")
        photo.putalpha(mask)
        fit = fit_garment(png_bytes(photo), png_bytes(mask), "midi", hints={"subcategory": "Slit Skirt"})
        self.assertTrue(fit.metadata["structure"]["asymmetricHem"])
        self.assertIsNotNone(fit.metadata["structure"]["slitX"])
        self.assertNotIn("crotch", fit.mesh.target_landmarks)
        alpha = fit.image.getchannel("A")
        self.assertIn(0, [alpha.getpixel((x, 1380)) for x in range(293, 434)])

    def test_shorts_keep_separate_length_rules(self):
        mask = Image.new("L", (250, 210))
        ImageDraw.Draw(mask).polygon([(50, 14), (193, 14), (218, 176), (134, 176),
                                      (120, 116), (106, 176), (22, 176)], fill=255)
        ends = [lower_mesh(mask, "shorts", hints={"subcategory": name}).lower["structure"]["targetHemY"]
                for name in ("Very Short Shorts", "Denim Shorts", "Mid-Thigh Shorts", "Bermuda Shorts")]
        self.assertTrue(ends[0] < ends[1] < ends[2] < ends[3] < 1288)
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

    def test_relaxed_taper_preserves_knee_volume_and_cuff(self):
        simple, mom = [lower_mesh(trousers(), "pants", hints={"subcategory": style})
                       for style in ("Tapered Trousers", "Mom Jeans")]
        self.assertGreater(mom.target_landmarks["knee"][1, 0], simple.target_landmarks["knee"][1, 0])
        np.testing.assert_allclose(mom.target_landmarks["hem"], simple.target_landmarks["hem"])

    def test_measured_band_and_hip_stations(self):
        mesh = lower_mesh(trousers(), "pants", binding=20)
        marks = mesh.target_landmarks
        depths = [marks[key][0, 1] for key in ("waistband", "bandBase", "upperHip", "hip", "crotch")]
        self.assertTrue(np.all(np.diff(depths) > 0))
        self.assertGreater(mesh.target[3, 1], mesh.target[1, 1])
        self.assertLess(np.ptp(mesh.target[:7, 1]), 10)
        self.assertEqual(len(set(map(tuple, np.hstack([mesh.source, mesh.target])))), len(mesh.source))

    def test_material_changes_hip_ease_without_moving_waist(self):
        jeans, leggings = [lower_mesh(trousers(), "pants", hints={"fabric": fabric})
                           for fabric in ("denim", "stretch knit")]
        self.assertGreater(np.ptp(jeans.target_landmarks["hip"][:, 0]),
                           np.ptp(leggings.target_landmarks["hip"][:, 0]))
        np.testing.assert_allclose(jeans.target_landmarks["waistband"], leggings.target_landmarks["waistband"])

    def test_lower_validation_is_distinct_from_visual_approval(self):
        mask = trousers()
        image = Image.new("RGBA", mask.size, "black")
        image.putalpha(mask)
        fit = fit_garment(png_bytes(image), png_bytes(mask), "pants")
        validation = fit.metadata["validation"]
        self.assertTrue(validation["processed"])
        self.assertTrue(validation["geometricallyValidated"])
        self.assertFalse(validation["visuallyVerified"])
        self.assertLessEqual(validation["coverage"]["support"]["sideSpikePx"], 10)

    def test_explicit_rise_overrides_the_inferred_cut(self):
        result = lower_mesh(trousers(), "pants", hints={"subcategory": "Low-rise jeans", "waistRise": "High"})
        self.assertEqual(result.lower["structure"]["waistRise"], "high")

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
