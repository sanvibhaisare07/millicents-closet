import unittest

from PIL import Image, ImageDraw, ImageOps

from cv_service.structure import features, describe_mask
from cv_service.colour import lab, colour_name


class ConstructionTests(unittest.TestCase):
    def test_remote_fragment_preserves_opaque_straps_and_lace(self):
        from cv_service.segmentation import isolated_surface
        mask = Image.new("L", (120, 160))
        draw = ImageDraw.Draw(mask)
        draw.rectangle((27, 52, 88, 145), 255)
        draw.line((30, 6, 33, 60), 255)
        draw.rectangle((43, 48, 70, 50), 96)
        draw.line((118, 88, 118, 94), 255)
        clean = isolated_surface(mask)
        self.assertEqual(clean.getpixel((118, 92)), 0)
        self.assertEqual(clean.getpixel((30, 6)), 255)
        self.assertEqual(clean.getpixel((44, 49)), 96)
        self.assertEqual(mask.getpixel((118, 92)), 255)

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

    def test_strapless_panels_do_not_require_sleeves_or_square_the_hem(self):
        from cv_service.fitting.contours import upper_mesh
        from cv_service.fitting.mesh import fitting_image
        mask = Image.new("L", (140, 170))
        ImageDraw.Draw(mask).polygon([(9,12),(33,6),(70,28),(110,6),(131,12),(111,100),
                                     (121,134),(70,158),(19,134),(29,100)], 255)
        mesh = upper_mesh(mask, "structured corset")
        self.assertNotIn("shoulder", mesh.target_landmarks)
        self.assertIn("underbust", mesh.target_landmarks)
        fitted, validation = fitting_image(Image.merge("RGBA", (mask,)*4), mesh)
        self.assertEqual(validation["sourceCoverage"], 1)
        self.assertGreater(fitted.getpixel((378,706))[3], 128)
        self.assertEqual(fitted.getpixel((293,706))[3], 0)

    def test_wearer_recheck_rejects_unconfirmed_collar(self):
        from cv_service.fitting.engine import fit_garment, FitError
        from cv_service.images import png_bytes
        mask = Image.new("L", (120, 145))
        ImageDraw.Draw(mask).rectangle((14,30,100,130), 255)
        with self.assertRaisesRegex(FitError, "person"):
            fit_garment(png_bytes(Image.merge("RGBA", (mask,)*4)), png_bytes(mask),
                        "tank", hints={"verifyCollar": True})

    def test_dress_waist_and_diagonal_hem_ignore_photo_padding(self):
        from cv_service.fitting.engine import fit_garment
        from cv_service.images import png_bytes
        mask = Image.new("L", (120, 240))
        d = ImageDraw.Draw(mask)
        d.polygon([(25,36),(60,54),(95,36),(87,90),(113,184),(7,231),(33,90)], 255)
        for x in (25,94):
            d.rectangle((x,4,x+2,45), 255)
        for m in (mask, ImageOps.expand(mask, 34)):
            garment = fit_garment(png_bytes(Image.merge("RGBA", (m,)*4)), png_bytes(m), "dress",
                                  hints={"manualLength": True, "garmentLength": "Midi"})
            self.assertEqual(garment.mesh.panel_kind, "strapped dress")
            self.assertAlmostEqual(garment.mesh.target_landmarks["hem"][0,1], 1470)
            self.assertGreater(garment.image.getpixel((378,445))[3], 128)
            self.assertGreater(garment.image.getpixel((220,1360))[3], 128)
            self.assertEqual(garment.image.getpixel((530,1360))[3], 0)
            self.assertEqual(garment.metadata["validation"]["sourceCoverage"], 1)
