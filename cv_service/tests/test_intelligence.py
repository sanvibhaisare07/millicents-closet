import unittest

from cv_service.evaluation_metrics import recognition_metrics


class IntelligenceTests(unittest.TestCase):
    def test_category_can_pass_without_subtype_and_review_is_not_a_guess(self):
        label = dict(category="Tops", subcategory="Tank Top", split="held-out")
        rows = [dict(label, prediction={"category": "Tops"}),
                dict(label, prediction={"category": "Tops", "subcategory": "Tank Top", "reviewReason": "unclear"}),
                dict(label, split="development", prediction={"category": "Dresses", "subcategory": "Slip Dress"})]
        metrics = recognition_metrics(rows)
        self.assertEqual(metrics["broad"], [1, 3])
        self.assertEqual(metrics["splits"]["held-out"]["broad"], [1, 2])
        self.assertEqual(metrics["subtype"], [0, 3])
        self.assertEqual(metrics["unknownSubtypeAccepted"], [1, 2])
        self.assertEqual(metrics["byCategory"]["Tops"]["review"], 1)
        self.assertEqual(metrics["wrongConfidentBroad"], 1)
        self.assertEqual(metrics["subtypeMatrix"]["Tank Top"], {"Unknown": 1, "Review": 1, "Slip Dress": 1})
