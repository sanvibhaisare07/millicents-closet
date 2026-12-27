import unittest

import numpy as np
from PIL import Image

from cv_service.fitting.occlusion import conceal_returns, quality_gates
from cv_service.fitting.calibration import AVATAR_SIZE
from cv_service.fitting.profiles import FitError
from cv_service.fitting.edges import clean_edges
from cv_service.fitting.wearable import opening_mask, return_edge, wearable_surface
from cv_service.fitting.surfaces import front_surface


class SurfaceTests(unittest.TestCase):
    def test_only_strap_with_a_sustained_split_loses_a_ridge(self):
        cloth = np.zeros((120, 120, 4), dtype=np.uint8)
        cloth[10:50, 8:15] = cloth[10:50, 104:111] = [42, 33, 30, 255]
        cloth[16:44, 11] = [192, 188, 180, 172]
        cloth[50:99, 8:112] = [42, 33, 30, 255]
        anchors = {**self.shoulders, "neckline": self.shoulders["shoulder"] + [0, 50]}
        front, rear = front_surface(Image.fromarray(cloth), "camisole", anchors)
        self.assertEqual(rear.getpixel((9, 25)), 255)
        self.assertEqual(front.getpixel((13, 25))[3], 255)
        np.testing.assert_array_equal(np.asarray(front)[:, 100:], cloth[:, 100:])
        np.testing.assert_array_equal(np.asarray(front)[50:], cloth[50:])

    def test_collar_label_needs_continuous_flanking_fabric(self):
        p = np.array(self.collar(single=True))
        p[10:, :, :3] = 100
        p[20:22, 54:66, :3] = 200
        for changed in (False, True):
            if changed:
                p[23:, :, :3] = 220
            front, _ = front_surface(Image.fromarray(p), "tee", self.shoulders)
            self.assertEqual(front.getpixel((60, 20))[3], 255 if changed else 0)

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

    def test_compact_inner_tag_on_a_spread_shirt_needs_a_scooped_rim(self):
        pixels = np.zeros((220, 360, 4), dtype=np.uint8)
        shoulders = {"shoulder": np.array([[30., 25.], [330., 25.]])}
        for scoop in (False, True):
            for x in range(360):
                start = 12 + (round(10*max(0, 1-((x-180)/62)**2)) if scoop else 0)
                pixels[:start, x] = 0
                pixels[start:, x] = [35, 32, 30, 255]
            pixels[40:56, 169:191, :3] = 220
            front, rear = front_surface(Image.fromarray(pixels), "tee", shoulders)
            self.assertEqual(rear.getpixel((180, 45)), 255 if scoop else 0)
            self.assertEqual(front.getpixel((180, 90))[3], 255)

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

    def test_openings_preserve_empty_inseam_and_enclosed_hole(self):
        mask = np.zeros((90, 80), np.uint8)
        mask[5:86, 10:70] = 255
        mask[45:, 35:45] = mask[15:20, 22:28] = 0
        openings = np.asarray(opening_mask(Image.fromarray(mask)))
        np.testing.assert_array_equal(openings[5:86, 10:70], 255-mask[5:86, 10:70])
        self.assertFalse(openings[:, :10].any())

    def test_return_requires_a_converging_inner_seam_and_keeps_trim(self):
        cloth = np.zeros((120, 120, 4), np.uint8)
        cloth[:80] = [145, 130, 120, 255]
        cloth[74:80, :, :3] = 55
        args = (np.array([10, 76]), np.array([110, 76]), 12)
        self.assertIsNone(return_edge(cloth, *args, hem=True))
        cloth[74:80, :, :3] = [145, 130, 120]
        for x in range(25, 96):
            cloth[80-round(6*(1-((x-60)/35)**2)):80, x, :3] = 55
        cloth[80:103, 5:9] = 255
        patch = return_edge(cloth, *args, hem=True)
        self.assertEqual(patch[77, 60], 255)
        self.assertFalse(patch[:, :10].any())
        self.assertFalse(patch[:74].any())

    def test_edge_unmixing_preserves_alpha_thin_details_and_contrast_trim(self):
        for fabric, matte in [(22, 246), (246, 22)]:
            raw = np.zeros((12, 16, 4), np.uint8)
            raw[:, :, :3] = matte
            raw[:, 6:10] = [fabric]*3+[255]
            raw[:, 5] = [134, 134, 134, 128]
            raw[:, 10] = [240, 50, 80, 121]
            raw[:, 1] = [122, 100, 90, 180]
            photo = Image.fromarray(raw)
            refined, stats = clean_edges(photo, photo)
            result = np.array(refined)
            self.assertEqual(stats["correctedPixels"], 12)
            np.testing.assert_array_equal(result[:, :, 3], raw[:, :, 3])
            np.testing.assert_array_equal(result[:, 5, :3], fabric)
            np.testing.assert_array_equal(result[:, 6:], raw[:, 6:])
            np.testing.assert_array_equal(result[:, :5], raw[:, :5])

    def test_rear_fold_is_hidden_only_where_an_arm_or_torso_covers_it(self):
        image = Image.new("RGBA", AVATAR_SIZE, "black")
        fold = Image.new("L", AVATAR_SIZE)
        for x in (170, 230, 380):
            fold.putpixel((x, 550), 255)
        fitted, hidden = conceal_returns(image, fold)
        self.assertEqual(hidden.getpixel((170, 550)), 0)
        self.assertEqual(fitted.getpixel((230, 550))[3], 0)
        self.assertEqual(fitted.getpixel((380, 550))[3], 0)
        self.assertEqual(image.getpixel((380, 550))[3], 255)

    def test_gate_rejects_painted_hole_or_new_disconnected_cloth(self):
        image = Image.new("RGBA", (80, 120), "black")
        layer = Image.new("RGBA", AVATAR_SIZE, "black")
        blank = Image.new("L", AVATAR_SIZE)
        surface = wearable_surface(image, "skirt")
        original = image.getchannel("A")
        original.putpixel((20, 50), 0)
        with self.assertRaisesRegex(FitError, "opening"):
            quality_gates(surface, layer, {}, blank, original)
        validation = {"coverage": {"review": ["new disconnected cloth"]}}
        with self.assertRaisesRegex(FitError, "separated"):
            quality_gates(surface, layer, validation, blank, image.getchannel("A"))

    def test_angled_cuff_can_narrow_at_one_end_without_clipping_a_thread(self):
        pixels = np.zeros((60, 100, 4), np.uint8)
        pixels[:43] = [141, 130, 124, 255]
        pixels[39:43, :75, :3] = 53
        pixels[43, :75] = [75, 68, 65, 89]
        pixels[46, 46] = [76, 71, 60, 80]
        args = (np.array([0, 41]), np.array([99, 41]), 8)
        patch = return_edge(pixels, *args)
        self.assertEqual(patch[43, 46], 89)
        self.assertEqual(patch[46, 46], 0)
        self.assertIsNone(return_edge(pixels, *args, hem=True))
