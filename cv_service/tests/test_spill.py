import unittest

from PIL import Image, ImageChops, ImageDraw

from cv_service.fitting.spill import recover_tank


def pale_tank(spill):
    photo = Image.new("RGBA", (300, 420), (231, 231, 231, 0))
    draw = ImageDraw.Draw(photo)
    if spill:
        draw.rectangle((160, 160, 299, 370), (231, 231, 231, 255))
    draw.polygon([(50, 360), (50, 145), (68, 50), (110, 50), (121, 84),
                  (179, 84), (190, 50), (232, 50), (250, 145), (250, 360)], (217, 233, 224))
    draw.ellipse((99, 85, 201, 157), (192, 208, 199))
    return photo


class TankSpillTests(unittest.TestCase):
    def test_recovery_preserves_input_and_only_subtracts_alpha(self):
        original = pale_tank(True)
        stored = original.tobytes()
        front, rear = recover_tank(original)
        self.assertEqual(original.tobytes(), stored)
        self.assertFalse(ImageChops.subtract(front.getchannel("A"), original.getchannel("A")).getbbox())
        self.assertEqual(front.getpixel((295, 249))[3], 0)
        self.assertEqual(front.getpixel((151, 220))[3], 255)
        self.assertGreater(rear.getpixel((151, 124)), 200)

    def test_no_edge_spill_leaves_cutout_alone(self):
        self.assertIsNone(recover_tank(pale_tank(False)))
