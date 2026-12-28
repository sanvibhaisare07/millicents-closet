import unittest

from cv_service.fashion import hierarchy
from cv_service.labels import CATEGORIES


class ProductTests(unittest.TestCase):
    def test_broad_and_detail_margins_are_distinct(self):
        scores = {s: .04 for k, labels in CATEGORIES.items() for s in (k, *labels)}
        scores.update(Dresses=.2, Romper=.18, Jumpsuit=.18, Tops=.09, Blouse=.19)
        category, detail, broad, fine = hierarchy(scores)
        self.assertEqual(category, "Dresses")
        self.assertIn(detail, {"Romper", "Jumpsuit"})
        self.assertGreater(broad, 0)
        self.assertEqual(fine, 0)
