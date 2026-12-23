import unittest

import numpy as np
from PIL import Image

from cv_service.fitting.surfaces import front_surface


class SurfaceTests(unittest.TestCase):
    shoulders = {"shoulder": np.array([[10., 10.], [110., 10.]])}

    def collar(self, *, striped=False, single=False):
        pixels = np.zeros((80, 120, 4), dtype=np.uint8)
        for x in range(120):
            u = min(1., ((x - 60) / 32) ** 2)
            back = 10 + round(7 * (1 - u))
            front = back + (10 if striped else round(10 * (1 - u)))
            pixels[back:, x] = [230, 220, 210, 255]
            pixels[back:back+3, x, :3] = 28
            if not single:
                pixels[front:front+3, x, :3] = 28
        return Image.fromarray(pixels)

    def test_two_curves_keep_front_rim_and_original(self):
        photo = self.collar()
        front, rear = front_surface(photo, "tee", self.shoulders)
        self.assertEqual(rear.getpixel((60, 26)), 255)
        self.assertEqual(front.getpixel((60, 26))[3], 0)
        self.assertEqual(front.getpixel((60, 27)), (28, 28, 28, 255))
        self.assertEqual(photo.getpixel((60, 26))[3], 255)

    def test_parallel_stripes_single_rim_and_other_families_stay_intact(self):
        for photo, family in ((self.collar(striped=True), "tee"), (self.collar(single=True), "tee"),
                              (self.collar(), "open"), (self.collar(), "tank")):
            front, rear = front_surface(photo, family, self.shoulders)
            self.assertIsNone(rear.getbbox())
            self.assertEqual(front.tobytes(), photo.tobytes())
