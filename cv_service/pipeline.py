"""Coordinate original-pixel extraction, recognition, and generated names."""
from dataclasses import dataclass

import numpy as np
from PIL import Image

from .bundled_sources import intact_bundled_source
from .classification import CATEGORY_REVIEW, FOREGROUND_REVIEW, UNSUPPORTED_REVIEW, GarmentClassifier
from .structure import confirm_construction, features
from .colour import dominant_palette
from .config import CLIP_REVISION, THUMBNAIL_EDGE
from .download_models import checked_models, checked_product
from .fashion import ProductEncoder, product_features, refine_product
from .config import PRODUCT_REVISION
from .images import PhotoError, decode_photo, png_bytes
from .fitting.hanging import outline
from .fitting.landmarks import extract
from .fitting.profiles import FitError
from .fitting.sleeves import extract_sleeves
from .pattern import stripe_evidence
from .segmentation import Segmenter, has_separate_foregrounds, shoulder_structure


def foldover_band(mask):
    """A broad, scooped yoke projects on both sides above a narrower body."""
    solid = np.asarray(mask) >= 128
    y, x = np.nonzero(solid)
    if not len(x):
        return False
    patch = solid[y.min():y.max()+1, x.min():x.max()+1]
    h, w = patch.shape
    if min(h, w) < 60 or not .52 < h/w < 1.25:
        return False
    rim = patch.argmax(axis=0)
    middle = np.median(rim[round(.4*w):round(.6*w)])
    arms = [np.min(side[:round(.13*w)]) for side in (rim, rim[::-1])]
    if min(middle-arms) < .15*h or middle > .37*h:
        return False
    for side in (patch, patch[:, ::-1]):
        wing = side[:, :round(.09*w)].mean(axis=1)
        if np.mean(wing[round(.25*h):round(.47*h)]) < .56 or np.mean(wing[round(.64*h):]) > .1:
            return False
    return patch[round(.4*h):round(.9*h), round(.2*w):round(.8*w)].mean() > .95


def confirm_top_structure(prediction: dict, mask: Image.Image) -> None:
    if prediction.get("containsWearer") or prediction["reviewReason"] not in (None, CATEGORY_REVIEW):
        return
    scores = prediction["scores"]
    if prediction["category"] == "Bottoms" and prediction["subcategory"] == "Skirt":
        # Require competing evidence for a top plus two narrow hanging
        # cuffs below a separate, much higher central hem.
        if scores[1].get("label") == "Tops" and scores[0]["similarity"]-scores[1]["similarity"] < .04:
            box = outline(mask, off=True)
            if box and shoulder_structure(mask) == "Strapless" and box[4] < .87*box[3]:
                l, t, w, h, _ = box
                ends = np.asarray(mask)[t+round(.89*h), l:l+w] >= 128
                if .18 < ends.mean() < .5 and not ends[w//4:3*w//4].any():
                    prediction.update(category="Tops", subcategory="Off-Shoulder Top", reviewReason=None)
        return
    if prediction["category"] != "Tops":
        return
    solid = np.asarray(mask) >= 128
    if min(solid[:, 0].mean(), solid[:, -1].mean(), solid[-1].mean()) > .50:
        prediction.update(subcategory=None, reviewReason="Show the full neckline, both sides and hem in one photo.")
        return
    if prediction["subcategory"] not in (None, "T-shirt", "Tank Top", "Blouse", "Crop Top", "Sweater",
                                         "Sweatshirt", "Strapless Top"):
        return
    if scores[0]["similarity"] < .24 or scores[0]["similarity"] - scores[1]["similarity"] < .003:
        return
    if foldover_band(mask):
        prediction.update(reviewReason=None, subcategory="Off-Shoulder Top")
        return
    if outline(mask):
        prediction.update(reviewReason=None, subcategory=prediction["subcategory"] or "Long-Sleeved Top")
        return
    band = shoulder_structure(mask) == "Strapless"
    if band or prediction["subcategory"] == "Strapless Top":
        # A wide crew neck can be nearly solid across its top rows.
        # Require both a tee prediction and actual paired sleeve openings.
        if len(scores) > 4 and scores[4].get("label") == "T-shirt":
            try:
                shape = extract_sleeves(mask)
            except FitError:
                pass
            else:
                if all(sleeve.short for sleeve in shape.sleeves):
                    prediction.update(reviewReason=None, subcategory="T-shirt")
                    return
        if prediction["subcategory"] == "Strapless Top":
            return
    try:
        if band:
            extract(mask, "strapless")
            prediction.update(reviewReason=None, subcategory="Strapless Top")
            return
        shape = extract_sleeves(mask)
    except FitError:
        return
    if all(not sleeve.short for sleeve in shape.sleeves):
        if prediction["subcategory"] in (None, "Tank Top", "Crop Top", "T-shirt"):
            prediction["subcategory"] = "Long-Sleeved Top"
        prediction["reviewReason"] = None
        return
    if not all(sleeve.short for sleeve in shape.sleeves):
        return
    prediction["reviewReason"] = None
    if prediction["subcategory"] in (None, "Tank Top", "Crop Top"):
        prediction["subcategory"] = "T-shirt"


def garment_name(prediction: dict, palette: list[dict], attributes: dict) -> str:
    category_names = {"Tops": "Top", "Bottoms": "Bottoms", "Dresses": "Dress or One-piece", "Outerwear": "Outerwear"}
    if prediction["reviewReason"]:
        return "Garment to review"
    base = prediction["subcategory"] or category_names[prediction["category"]]
    if base == "Top" and attributes.get("sleeveLength", {}).get("value") == "Sleeveless":
        base = "Sleeveless Top"
    colour = palette[0]["name"] if palette and palette[0]["proportion"] >= 0.35 else None
    pattern = attributes.get("pattern", {}).get("value")
    if colour and pattern in {"Striped", "Checked", "Argyle"} and len(palette) > 1 and palette[1]["proportion"] >= .17:
        secondary = palette[1]["name"]
        if secondary != colour:
            colour = f"{colour} and {secondary}"
    if attributes.get("trim", {}).get("value") == "Lace Trim":
        base = f"Lace-Trim {base}"
    return " ".join(value for value in (colour, pattern if pattern != "Solid" else None, base) if value)


@dataclass
class ProcessedGarment:
    result: dict
    processed: bytes
    thumbnail: bytes
    mask: bytes


class GarmentPipeline:
    def __init__(self):
        models = checked_models()
        self.segmenter = Segmenter(models / "u2netp.onnx")
        self.classifier = GarmentClassifier(models)
        directory = checked_product(models)
        self.product = ProductEncoder(directory, siglip=True) if directory else None

    def process(self, data: bytes, *, compare_views: bool = False) -> ProcessedGarment:
        intact = intact_bundled_source(data)
        photo = decode_photo(intact if intact is not None else data)
        cutout, mask, source = self.segmenter.extract(photo)
        if intact is not None:
            source += " from matched bundled source"
        subject = cutout.crop(mask.getbbox())
        thumbnail = subject.copy()
        thumbnail.thumbnail((THUMBNAIL_EDGE, THUMBNAIL_EDGE), Image.Resampling.LANCZOS)
        return ProcessedGarment(
            result=self.analyze(photo, cutout, mask, source, compare_views=compare_views),
            processed=png_bytes(cutout), thumbnail=png_bytes(thumbnail), mask=png_bytes(mask),
        )

    def reanalyze(self, data: bytes, processed: bytes, segmentation: bytes, source: str) -> dict:
        intact = intact_bundled_source(data)
        photo = decode_photo(intact if intact is not None else data)
        cutout = decode_photo(processed)
        mask = decode_photo(segmentation).convert("L")
        if cutout.size != mask.size or cutout.getchannel("A").tobytes() != mask.tobytes() or not mask.getbbox():
            raise PhotoError("The stored cutout and mask do not match. Reprocess the original photo.")
        return self.analyze(photo, cutout, mask, source)

    def analyze(self, photo: Image.Image, cutout: Image.Image, mask: Image.Image, source: str,
                *, compare_views: bool = False) -> dict:
        comparison = {} if compare_views else None
        prediction, attributes = self.classifier.classify(
            photo, cutout, has_separate_foregrounds(mask), comparison, shoulders=shoulder_structure(mask),
        )
        contains_wearer = prediction.get("containsWearer", False)
        before = prediction.copy()
        confirm_top_structure(prediction, mask)
        confirm_construction(prediction, mask)
        if (prediction["category"], prediction["reviewReason"]) != (before["category"], before["reviewReason"]):
            prediction["categorySource"] = "combined"
        if prediction["subcategory"] != before["subcategory"]:
            prediction["subtypeSource"] = "combined"
        product = getattr(self, "product", None)
        if product is not None:
            structural_subtype = prediction.get("subcategory") if not prediction["reviewReason"] else None
            scores = product.scores(photo)
            refine_product(prediction, scores)
            prediction["product"]["features"] = product_features(scores, prediction, structural_subtype)
            contains_wearer = prediction.get("containsWearer", False)
            if contains_wearer or prediction["reviewReason"]:
                attributes = {}
        reason = prediction["reviewReason"]
        if reason:
            prediction["reviewCode"] = {
                CATEGORY_REVIEW: "category", FOREGROUND_REVIEW: "foreground", UNSUPPORTED_REVIEW: "unsupported",
            }.get(reason, "crop" if reason.startswith("Show the full") else "multiple")
        if not prediction["reviewReason"] and not contains_wearer:
            if prediction["category"] in {"Tops", "Dresses"}:
                cues = features(mask, {"category": prediction["category"]})
                for field, key in (("shoulder", "shoulderConstruction"), ("torso", "torsoConstruction"),
                                   ("neckline", "observedNeckline"), ("sleeve", "observedSleeve")):
                    if field in cues:
                        attributes[key] = {"value": cues[field], "kind": "observable", "source": "geometry"}
            stripes = stripe_evidence(cutout)
            if stripes and attributes.get("pattern", {}).get("value") in (None, "Solid", "Striped"):
                attributes["pattern"] = {"value": "Striped", "kind": "observable", "source": "image"}
        palette = []
        if not contains_wearer and prediction["reviewReason"] in (None, CATEGORY_REVIEW):
            palette = dominant_palette(cutout, include_lab=True, check_background=not source.startswith("existing alpha"))
        return {
            "name": garment_name(prediction, palette, attributes),
            "prediction": prediction,
            "palette": palette,
            "attributes": attributes,
            **({"viewComparison": comparison} if comparison is not None else {}),
            "models": {
                "segmentation": source,
                "classification": "Xenova/clip-vit-base-patch32@" + CLIP_REVISION,
                "attributePolicy": "clip-multiview-v5",
                "colour": "foreground-weighted-lab-v6",
                "recognition": "millicent-7.2" if product else "millicent-7.1",
                **({"product": "Marqo/marqo-fashionSigLIP@" + PRODUCT_REVISION} if product else {}),
            },
        }
