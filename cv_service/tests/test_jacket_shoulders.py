import unittest

import numpy as np
from PIL import Image, ImageDraw

from cv_service.fitting.bodice import bodice_mesh, paired_low_cuffs
from cv_service.fitting.calibration import body_landmarks
from cv_service.fitting.engine import fit_garment
from cv_service.fitting.landmarks import Silhouette
from cv_service.fitting.lapels import lapel_interior
from cv_service.images import png_bytes


def jacket():
    alpha = Image.new("L", (110, 153))
    ImageDraw.Draw(alpha).polygon([
        (40, 10), (70, 10), (75, 16), (91, 24), (96, 42), (101, 139),
        (89, 139), (84, 119), (26, 119), (21, 139), (9, 139), (14, 42),
        (19, 24), (35, 16),
    ], fill=255)
    return alpha


class JacketShoulders(unittest.TestCase):
    def test_low_cuffs_provide_shoulder_support_and_stop_at_wrists(self):
        alpha = jacket()
        cloth = Image.new("RGBA", alpha.size, "tan")
        cloth.putalpha(alpha)
        self.assertTrue(paired_low_cuffs(Silhouette(alpha)))
        result = fit_garment(png_bytes(cloth), png_bytes(alpha), "outer", hints={"subcategory": "Blazer"})
        self.assertIn("shoulder", result.metadata["targetLandmarks"])
        self.assertIn("underlayerOutline", result.metadata)
        landmarks = body_landmarks()
        visible = np.asarray(result.image.getchannel("A")) > 128
        for side in ("Left", "Right"):
            x, y = landmarks["shoulder" + side]
            self.assertTrue(visible[round(y)+8, round(x)])
            x, y = landmarks["wrist" + side]
            self.assertTrue(visible[round(y)-8, round(x)])
            self.assertFalse(visible[round(y)+30:, :].any())

    def test_low_cuff_detection_rejects_a_solid_hem_and_unpaired_tail(self):
        for end in (40, 95):
            alpha = jacket()
            ImageDraw.Draw(alpha).rectangle((8, 116, end, 140), fill=255 if end == 95 else 0)
            self.assertFalse(paired_low_cuffs(Silhouette(alpha)))
        self.assertNotIn("shoulder", bodice_mesh(jacket(), "vest").target_landmarks)

    def test_small_jacket_requires_paired_lapel_evidence(self):
        cloth = Image.new("RGBA", jacket().size, "tan")
        ImageDraw.Draw(cloth).line((55, 10, 55, 119), fill="black", width=2)
        cloth.putalpha(jacket())
        self.assertIsNone(lapel_interior(cloth, jacket=True))
        ImageDraw.Draw(cloth).polygon([(45, 10), (65, 10), (65, 22), (55, 51), (45, 22)], fill="white")
        self.assertIsNone(lapel_interior(cloth))
        self.assertIsNotNone(lapel_interior(cloth, jacket=True))
