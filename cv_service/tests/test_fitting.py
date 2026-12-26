import unittest

import numpy as np
from PIL import Image, ImageDraw

from cv_service.fitting.calibration import AVATAR_SIZE, ROOT, avatar_photo, garment_visibility, length_anchors
from cv_service.fitting.diagnose import avatar_preview
from cv_service.fitting.engine import fit_garment
from cv_service.fitting.mesh import Mesh, fitting_image
from cv_service.fitting.profiles import FitError
from cv_service.fitting.sleeves import extract_sleeves
from cv_service.images import png_bytes


def top_mask(profile):
    alpha = Image.new("L", (200, 220))
    draw = ImageDraw.Draw(alpha)
    if profile == "tee":
        draw.polygon([(48, 35), (78, 24), (88, 36), (113, 36), (123, 24), (154, 35), (189, 77),
                      (162, 99), (151, 85), (150, 172), (52, 172), (51, 85), (38, 99), (11, 77)], fill=255)
    elif profile == "strapless":
        draw.polygon([(44, 50), (154, 50), (150, 181), (48, 181)], fill=255)
    else:
        draw.polygon([(43, 63), (100, 81), (156, 63), (148, 180), (51, 180)], fill=255)
        width = 6 if profile == "camisole" else 24
        draw.rectangle((44, 28, 43 + width, 74), fill=255)
        draw.rectangle((156 - width, 28, 155, 74), fill=255)
    return alpha


def source(alpha):
    pixels = Image.new("RGBA", alpha.size, "#a03144")
    ImageDraw.Draw(pixels).rectangle((65, 119, 135, 129), fill="#ebce31")
    pixels.putalpha(alpha)
    return png_bytes(pixels)


class FittingTests(unittest.TestCase):
    def test_length_references_follow_the_active_pose(self):
        levels = length_anchors()
        self.assertTrue(np.all(np.diff(list(levels.values())) > 0))
        self.assertEqual(levels["navel"], 690)
        alpha = avatar_photo().getchannel("A")
        for label in ("waist", "upper hip", "full hip"):
            self.assertEqual(alpha.getpixel((378, int(levels[label]))), 255)

    def test_dress_skirt_covers_the_hips_below_the_cuffs(self):
        mask = Image.new("L", (440, 960))
        ImageDraw.Draw(mask).polygon([(96, 20), (344, 20), (420, 439), (322, 443), (350, 920),
                                      (90, 920), (118, 443), (20, 439)], fill=255)
        fitted = fit_garment(source(mask), png_bytes(mask), "dress")
        for point in [(196, 962), (539, 962)]:
            self.assertGreater(fitted.image.getpixel(point)[3], 220)

    def test_angled_shorts_require_a_real_notch_between_cuffs(self):
        mask = Image.new("L", (340, 240))
        draw = ImageDraw.Draw(mask)
        draw.polygon([(55, 15), (285, 15), (320, 186), (185, 220),
                      (155, 220), (20, 186)], fill=255)
        with self.assertRaisesRegex(FitError, "skirt or shorts"):
            fit_garment(source(mask), png_bytes(mask), "bottom")
        draw.polygon([(170, 214), (179, 220), (161, 220)], fill=0)
        shorts = fit_garment(source(mask), png_bytes(mask), "bottom")
        self.assertIn("openings", shorts.mesh.target_landmarks)
        self.assertAlmostEqual(shorts.mesh.target_landmarks["openings"][:, 0].mean(), 378, places=3)
        self.assertLess(shorts.metadata["validation"]["alphaBounds"][3], 1050)

    def test_detached_speck_below_coat_does_not_move_the_hem(self):
        mask = Image.new("L", (260, 540))
        draw = ImageDraw.Draw(mask)
        draw.polygon([(60, 20), (200, 20), (235, 460), (25, 460)], fill=255)
        first = fit_garment(source(mask), png_bytes(mask), "coat")
        draw.point((129, 509), fill=255)
        second = fit_garment(source(mask), png_bytes(mask), "coat")
        self.assertEqual(first.metadata["targetLandmarks"], second.metadata["targetLandmarks"])

    def test_dark_lining_requires_converging_lapels(self):
        from cv_service.fitting.lapels import lapel_interior
        photo = Image.new("RGBA", (400, 550))
        draw = ImageDraw.Draw(photo)
        draw.rectangle((40, 20, 360, 505), "#646160")
        draw.rectangle((195, 20, 205, 505), "#242322")
        self.assertIsNone(lapel_interior(photo))
        draw.polygon([(174, 20), (226, 20), (226, 44), (200, 136), (174, 44)], "#292420")
        interior = lapel_interior(photo)
        self.assertEqual(interior.getpixel((200, 66)), 255)
        self.assertEqual(interior.getpixel((200, 180)), 0)
        self.assertEqual(interior.getpixel((150, 55)), 0)

    def test_open_front_and_single_shoulder_use_source_transparency(self):
        mask = Image.new("L", (260, 320))
        draw = ImageDraw.Draw(mask)
        draw.rectangle((25, 20, 230, 280), fill=255)
        with self.assertRaisesRegex(FitError, "opening"):
            fit_garment(source(mask), png_bytes(mask), "open")
        draw.rectangle((110, 50, 150, 280), fill=0)
        opened = fit_garment(source(mask), png_bytes(mask), "open")
        self.assertEqual(opened.metadata["structure"]["frontSurface"], "open")
        self.assertEqual(opened.image.getpixel((366, 540))[3], 0)
        draw.rectangle((110, 50, 150, 280), fill=255)
        draw.polygon([(75, 20), (230, 20), (230, 115)], fill=0)
        single = fit_garment(source(mask), png_bytes(mask), "asymmetric")
        self.assertEqual(single.image.getpixel((465, 373))[3], 0)
        self.assertGreater(single.image.getpixel((260, 373))[3], 230)
        self.assertEqual(single.metadata["structure"]["attachment"], "left")

    def test_halter_preserves_exposed_shoulders_and_centred_attachment(self):
        mask = Image.new("L", (260, 320))
        ImageDraw.Draw(mask).polygon([(105, 20), (154, 20), (232, 141), (228, 293),
                                      (31, 293), (27, 141)], fill=255)
        halter = fit_garment(source(mask), png_bytes(mask), "asymmetric")
        self.assertEqual(halter.metadata["structure"]["attachment"], "neck")
        for x in (245, 512):
            self.assertEqual(halter.image.getpixel((x, 350))[3], 0)

    def test_jumpsuit_requires_a_connected_waist_above_two_legs(self):
        mask = Image.new("L", (220, 600))
        draw = ImageDraw.Draw(mask)
        draw.polygon([(40, 10), (180, 10), (164, 160), (190, 270), (183, 570),
                      (127, 570), (110, 280), (94, 570), (37, 570), (30, 270), (56, 160)], fill=255)
        result = fit_garment(source(mask), png_bytes(mask), "jumpsuit")
        self.assertTrue(all(result.image.getpixel((366, y))[3] > 240 for y in range(620, 645)))
        self.assertIn("openings", result.mesh.source_landmarks)
        self.assertIn("crotchPoint", result.metadata["measurements"])
        self.assertIn("legSilhouette", result.metadata["legConstruction"])
        self.assertEqual(result.metadata["structure"]["category"], "Dresses")
        self.assertNotIn("waistEdge", result.metadata["composition"])

    def test_romper_preserves_short_legs_and_continuous_waist(self):
        mask = Image.new("L", (220, 400))
        ImageDraw.Draw(mask).polygon([(40, 10), (180, 10), (164, 160), (190, 270), (183, 354),
                                     (127, 354), (110, 280), (94, 354), (37, 354), (30, 270), (56, 160)], 255)
        result = fit_garment(source(mask), png_bytes(mask), "jumpsuit", hints={"subcategory": "Romper"})
        self.assertTrue(result.metadata["structure"]["continuousWaist"])
        self.assertLess(result.metadata["structure"]["targetHemY"], 1288)
        self.assertTrue(all(result.image.getpixel((366, y))[3] > 240 for y in range(620, 645)))

    def test_lower_mesh_requires_two_legs_only_for_trousers(self):
        mask = Image.new("L", (200, 420))
        draw = ImageDraw.Draw(mask)
        draw.polygon([(47, 12), (152, 12), (178, 400), (22, 400)], fill=255)
        with self.assertRaisesRegex(FitError, "leg openings"):
            fit_garment(source(mask), png_bytes(mask), "pants")
        skirt = fit_garment(source(mask), png_bytes(mask), "maxi")
        self.assertNotIn("crotch", skirt.mesh.target_landmarks)
        draw.polygon([(100, 120), (114, 401), (86, 401)], fill=0)
        pants = fit_garment(source(mask), png_bytes(mask), "pants")
        self.assertGreater(pants.metadata["validation"]["sourceCoverage"], .98)
        self.assertGreater(pants.mesh.target_landmarks["hem"][0, 1], 1600)
        self.assertLess(pants.mesh.target_landmarks["crotch"][0, 1], 970)
        self.assertGreater(pants.image.getpixel((320, 1320))[3], 240)
        self.assertGreater(pants.image.getpixel((420, 1320))[3], 240)

    def test_supported_profiles_export_independent_rgba_layers(self):
        for profile in ("camisole", "tank", "strapless", "tee"):
            with self.subTest(profile=profile):
                alpha = top_mask(profile)
                fitted = fit_garment(source(alpha), png_bytes(alpha), profile)
                self.assertEqual(fitted.image.size, AVATAR_SIZE)
                self.assertEqual(fitted.image.mode, "RGBA")
                self.assertEqual(fitted.image.getpixel((0, 0)), (0, 0, 0, 0))
                self.assertGreater(fitted.metadata["validation"]["triangles"], 20)
                self.assertTrue(np.any(np.all(np.asarray(fitted.image) == (235, 206, 49, 255), axis=2)))
                if profile == "strapless":
                    self.assertNotIn("shoulder", fitted.metadata["targetLandmarks"])
                if profile in {"camisole", "tank"}:
                    self.assertEqual(fitted.image.getpixel((370, 397))[3], 0)

    def test_corrections_use_source_image_coordinates_and_validate_order(self):
        alpha = top_mask("strapless")
        first = fit_garment(source(alpha), png_bytes(alpha), "strapless")
        correction = dict(first.metadata["sourceLandmarks"])
        fitted = fit_garment(source(alpha), png_bytes(alpha), "strapless", correction)
        self.assertEqual(fitted.metadata["landmarkMethod"], "manual")
        correction["hem"] = correction["waist"]
        with self.assertRaisesRegex(FitError, "overlap"):
            fit_garment(source(alpha), png_bytes(alpha), "strapless", correction)

    def test_tank_uses_torso_controls_for_armhole_and_hem(self):
        alpha = top_mask("tank")
        fitted = fit_garment(source(alpha), png_bytes(alpha), "tank")
        manual = fit_garment(source(alpha), png_bytes(alpha), "tank", {
            name: fitted.metadata["sourceLandmarks"][name]
            for name in ("shoulder", "neckline", "bust", "waist", "hem")
        })
        self.assertGreater(len(fitted.mesh.triangles), len(manual.mesh.triangles))
        for row in ("bust", "hem"):
            with self.subTest(row=row):
                left, right = fitted.mesh.target_landmarks[row][:, 0]
                manual_left, manual_right = manual.mesh.target_landmarks[row][:, 0]
                self.assertLess(right - left, manual_right - manual_left)
                np.testing.assert_allclose(fitted.mesh.target_landmarks[row][:, 1], manual.mesh.target_landmarks[row][:, 1], atol=.002)

    def test_camisole_seats_the_straps_and_raises_the_cowl_without_shortening_the_top(self):
        alpha = top_mask("camisole")
        fitted = fit_garment(source(alpha), png_bytes(alpha), "camisole")
        manual = fit_garment(source(alpha), png_bytes(alpha), "camisole", {
            name: fitted.metadata["sourceLandmarks"][name]
            for name in ("shoulder", "neckline", "bust", "waist", "hem")
        })
        self.assertLess(fitted.metadata["validation"]["alphaBounds"][1], manual.metadata["validation"]["alphaBounds"][1])
        self.assertLess(fitted.mesh.target_landmarks["neckline"][0, 1], manual.mesh.target_landmarks["neckline"][0, 1])
        self.assertEqual(fitted.metadata["validation"]["alphaBounds"][3], manual.metadata["validation"]["alphaBounds"][3])

    def test_rejects_missing_straps_bad_masks_and_out_of_scope_profiles(self):
        alpha = top_mask("strapless")
        with self.assertRaisesRegex(FitError, "shoulder straps"):
            fit_garment(source(alpha), png_bytes(alpha), "camisole")
        with self.assertRaisesRegex(FitError, "mask do not match") as invalid_mask:
            fit_garment(source(alpha), png_bytes(top_mask("tee")), "strapless")
        self.assertEqual(invalid_mask.exception.kind, "segmentation")
        with self.assertRaisesRegex(FitError, "fitting profile"):
            fit_garment(source(alpha), png_bytes(alpha), "jacket")

    def test_reflected_triangle_is_rejected(self):
        points = np.array(((1, 1), (8, 1), (1, 8)), dtype=float)
        mesh = Mesh(points, points[[0, 2, 1]], [(0, 1, 2)], {}, {}, 1)
        with self.assertRaisesRegex(FitError, "folded"):
            fitting_image(Image.new("RGBA", (10, 10), "red"), mesh)

    def test_short_sleeves_are_independent_panels_with_shared_underarms(self):
        alpha = top_mask("tee")
        result = fit_garment(source(alpha), png_bytes(alpha), "tee")
        self.assertEqual(result.metadata["sleeveRegions"], 2)
        self.assertEqual(len(result.mesh.region_lengths), 3)
        with self.subTest("source and target share the same underarm seams"):
            for vertices, landmarks in ((result.mesh.source, result.mesh.source_landmarks),
                                        (result.mesh.target, result.mesh.target_landmarks)):
                for point in landmarks["armpit"]:
                    self.assertGreaterEqual(np.count_nonzero(np.all(vertices == point, axis=1)), 2)
        self.assertGreater(result.mesh.target_landmarks["sleeve"][:, 1].mean(),
                           result.mesh.target_landmarks["armpit"][:, 1].mean())

    def test_side_ties_below_a_short_sleeved_hem_survive_without_lengthening_the_torso(self):
        alpha = top_mask("tee")
        plain = fit_garment(source(alpha), png_bytes(alpha), "tee")
        draw = ImageDraw.Draw(alpha)
        draw.line([(54, 170), (47, 180), (47, 187)], fill=255, width=3)
        draw.line([(148, 170), (155, 180), (155, 187)], fill=255, width=3)
        tied = fit_garment(source(alpha), png_bytes(alpha), "tee")
        bottom = plain.image.getbbox()[3]
        ends = np.flatnonzero(np.asarray(tied.image.getchannel("A"))[bottom + 20] > 128)
        self.assertGreater(ends[-1] - ends[0], 190)
        self.assertLess(len(ends), 30)
        self.assertAlmostEqual(plain.mesh.target_landmarks["hem"][0, 1],
                               tied.mesh.target_landmarks["hem"][0, 1])

    def test_no_sleeve_openings_means_no_sleeved_fit(self):
        with self.assertRaisesRegex(FitError, "sleeves"):
            extract_sleeves(top_mask("strapless"))

    def test_dropped_sleeves_preserve_a_longer_torso_than_a_crop(self):
        def hem(depth, length):
            mask = Image.new("L", (220, 180))
            ImageDraw.Draw(mask).polygon([(53, 20), (166, 20), (211, depth - 20), (171, depth),
                                          (165, depth - 6), (165, length), (54, length), (54, depth - 6),
                                          (48, depth), (8, depth - 20)], fill=255)
            result = fit_garment(source(mask), png_bytes(mask), "tee")
            if depth == 129:
                support = result.metadata["structure"]["chestSupportPixels"]
                self.assertAlmostEqual(np.mean(support, axis=0)[1], length_anchors()["bust"], delta=1)
                self.assertGreater(np.ptp(support, axis=0)[0], 280)
                for shoulder in [(221, 362), (535, 362)]:
                    self.assertGreater(result.image.getpixel(shoulder)[3], 235)
            return result.metadata["validation"]["alphaBounds"][3]

        self.assertGreater(hem(129, 149), hem(95, 120) + 55)

    def test_sleeve_evidence_routes_untyped_tops_and_recovers_mislabelled_tanks(self):
        alpha = top_mask("tee")
        for request_profile in ("auto", "tank"):
            with self.subTest(request_profile=request_profile):
                result = fit_garment(source(alpha), png_bytes(alpha), request_profile)
                self.assertEqual(result.metadata["resolvedProfile"], "tee")
                self.assertEqual(result.metadata["sleeveRegions"], 2)
        alpha = Image.new("L", (200, 220))
        ImageDraw.Draw(alpha).rectangle((43, 50, 155, 183), fill=255)
        result = fit_garment(source(alpha), png_bytes(alpha), "auto")
        self.assertEqual(result.metadata["resolvedProfile"], "strapless")
        self.assertNotIn("sleeveRegions", result.metadata)

    def test_long_sleeves_bend_down_past_the_elbows(self):
        alpha = Image.new("L", (385, 260))
        ImageDraw.Draw(alpha).polygon([
            (120, 40), (154, 27), (176, 43), (204, 43), (226, 27), (260, 40), (302, 66),
            (367, 185), (333, 201), (271, 104), (268, 221), (111, 221), (109, 106),
            (46, 200), (10, 181), (74, 66),
        ], fill=255)
        shape = extract_sleeves(alpha)
        self.assertFalse(any(sleeve.short for sleeve in shape.sleeves))
        result = fit_garment(source(alpha), png_bytes(alpha), "tee")
        self.assertGreater(result.metadata["validation"]["sourceCoverage"], .98)
        self.assertGreater(min(result.mesh.target_landmarks["sleeve"][:, 1]), 690)
        self.assertLess(max(result.mesh.target_landmarks["sleeve"][:, 1]), 880)

    def test_studio_silhouette_matches_the_avatar_without_losing_dark_details(self):
        alpha = avatar_photo().getchannel("A")
        with Image.open(ROOT / "assets/millicents-closet-assets/doll/base-visibility.png") as mask:
            self.assertEqual(mask.size, AVATAR_SIZE)
            self.assertEqual(mask.getchannel("A").tobytes(), alpha.tobytes())
        for point in [(5, 5), (115, 1060), (377, 962), (381, 1190), (382, 1750)]:
            self.assertEqual(alpha.getpixel(point), 0)
        for box in [(290, 146, 416, 179), (326, 1770, 357, 1900), (409, 1760, 449, 1920)]:
            self.assertEqual(alpha.crop(box).getextrema(), (255, 255))

    def test_fixed_foreground_masks_leave_rear_hair_and_upper_arms_behind_clothes(self):
        folder = ROOT / "assets/millicents-closet-assets/doll"
        with Image.open(folder / "garment-visibility.png") as shipped:
            self.assertEqual(shipped.size, AVATAR_SIZE)
            self.assertEqual(shipped.getchannel("A").tobytes(), garment_visibility().tobytes())

        layer = Image.new("RGBA", AVATAR_SIZE, "#ff00ff")
        base = avatar_photo()
        rendered = avatar_preview(layer)
        for point in [(350, 240), (151, 942), (590, 990)]:
            self.assertEqual(rendered.getpixel(point), base.getpixel(point))
        for point in [(217, 428), (270, 310), (525, 450), (379, 440), (542, 900), (536, 990)]:
            self.assertEqual(rendered.getpixel(point), layer.getpixel(point))
        self.assertEqual(layer.getpixel((151, 942)), (255, 0, 255, 255))

    def test_missing_straps_are_not_mistaken_for_a_tank(self):
        path = ROOT / "assets/millicents-closet-assets/clothing/cutouts/cream-camisole.png"
        with Image.open(path) as cutout:
            mask = png_bytes(cutout.getchannel("A"))
        for profile in ("tank", "camisole"):
            with self.subTest(profile=profile), self.assertRaisesRegex(FitError, "intact shoulder straps"):
                fit_garment(path.read_bytes(), mask, profile)
