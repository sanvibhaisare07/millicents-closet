import unittest
import numpy as np
from PIL import Image, ImageDraw
from cv_service.fitting.bodice import bodice_mesh, stand_collar
from cv_service.fitting.landmarks import Silhouette


class CollarTest(unittest.TestCase):
    def test_standing_band_is_not_the_shoulder(self):
        mask = Image.new("L", (230, 224))
        ImageDraw.Draw(mask).polygon([
            (86, 10), (144, 10), (144, 34), (171, 45), (190, 65),
            (214, 202), (190, 207), (175, 177), (55, 177), (40, 207),
            (16, 202), (40, 65), (59, 45), (86, 34),
        ], fill=255)
        self.assertTrue(stand_collar(Silhouette(mask)))
        mesh = bodice_mesh(mask, "coat")
        neck = np.ptp(mesh.target_landmarks["neckline"][:, 0])
        shoulder = np.ptp(mesh.target_landmarks["shoulder"][:, 0])
        self.assertLess(neck, shoulder * .75)
        self.assertTrue(350 < shoulder < 420)
        self.assertGreater(mesh.target_landmarks["hem"][0, 1], 770)
        # Actual lapel opening or broad shoulders must not be read as a high zipped band.
        ImageDraw.Draw(mask).rectangle((108, 9, 120, 98), fill=0)
        self.assertFalse(stand_collar(Silhouette(mask)))
        ImageDraw.Draw(mask).rectangle((30, 9, 200, 98), fill=255)
        self.assertFalse(stand_collar(Silhouette(mask)))
