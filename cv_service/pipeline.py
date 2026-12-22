"""Coordinate original-pixel extraction, recognition, and generated names."""
from dataclasses import dataclass

from PIL import Image

from .bundled_sources import intact_bundled_source
from .classification import CATEGORY_REVIEW, GarmentClassifier
from .colour import dominant_palette
from .config import CLIP_REVISION, THUMBNAIL_EDGE
from .download_models import checked_models
from .images import PhotoError, decode_photo, png_bytes
from .fitting.landmarks import extract
from .fitting.profiles import FitError
from .fitting.sleeves import extract_sleeves
from .pattern import stripe_evidence
from .segmentation import Segmenter, has_separate_foregrounds, shoulder_structure


def confirm_top_structure(prediction: dict, mask: Image.Image) -> None:
    if (prediction["category"] != "Tops" or prediction.get("containsWearer")
            or prediction["reviewReason"] not in (None, CATEGORY_REVIEW)
            or prediction["subcategory"] not in (None, "T-shirt", "Tank Top", "Blouse", "Crop Top")):
        return
    scores = prediction["scores"]
    if scores[0]["similarity"] < .24 or scores[0]["similarity"] - scores[1]["similarity"] < .003:
        return
    try:
        if shoulder_structure(mask) == "Strapless":
            extract(mask, "strapless")
            prediction.update(reviewReason=None, subcategory="Strapless Top")
            return
        shape = extract_sleeves(mask)
    except FitError:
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
        confirm_top_structure(prediction, mask)
        if not prediction["reviewReason"] and not contains_wearer:
            stripes = stripe_evidence(cutout)
            if stripes and attributes.get("pattern", {}).get("value") in (None, "Solid", "Striped"):
                attributes["pattern"] = {"value": "Striped", "kind": "observable", "similarity": stripes}
        palette = []
        if not contains_wearer and prediction["reviewReason"] in (None, CATEGORY_REVIEW):
            palette = dominant_palette(cutout, check_background=not source.startswith("existing alpha"))
        return {
            "name": garment_name(prediction, palette, attributes),
            "prediction": prediction,
            "palette": palette,
            "attributes": attributes,
            **({"viewComparison": comparison} if comparison is not None else {}),
            "models": {
                "segmentation": source,
                "classification": "Xenova/clip-vit-base-patch32@" + CLIP_REVISION,
                "attributePolicy": "clip-multiview-v4",
                "colour": "foreground-weighted-lab-v3",
                "recognition": "millicent-4.0",
            },
        }
