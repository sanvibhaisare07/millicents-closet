"""Coordinate original-pixel extraction, recognition, and generated names."""
from dataclasses import dataclass

from PIL import Image

from .bundled_sources import intact_bundled_source
from .classification import CATEGORY_REVIEW, GarmentClassifier
from .colour import dominant_palette
from .config import CLIP_REVISION, THUMBNAIL_EDGE
from .download_models import checked_models
from .images import decode_photo, png_bytes
from .pattern import stripe_evidence
from .segmentation import Segmenter, has_separate_foregrounds, shoulder_structure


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
        subject = cutout.crop(mask.getbbox())
        comparison = {} if compare_views else None
        prediction, attributes = self.classifier.classify(
            photo, cutout, has_separate_foregrounds(mask), comparison, shoulders=shoulder_structure(mask),
        )
        if not prediction["reviewReason"]:
            stripes = stripe_evidence(cutout)
            if stripes and attributes.get("pattern", {}).get("value") in (None, "Solid", "Striped"):
                attributes["pattern"] = {"value": "Striped", "kind": "observable", "similarity": stripes}
        palette = []
        if prediction["reviewReason"] in (None, CATEGORY_REVIEW):
            palette = dominant_palette(cutout, check_background=source != "existing alpha")
        thumbnail = subject.copy()
        thumbnail.thumbnail((THUMBNAIL_EDGE, THUMBNAIL_EDGE), Image.Resampling.LANCZOS)
        return ProcessedGarment(
            result={
                "name": garment_name(prediction, palette, attributes),
                "prediction": prediction,
                "palette": palette,
                "attributes": attributes,
                **({"viewComparison": comparison} if comparison is not None else {}),
                "models": {
                    "segmentation": f"{source} from matched bundled source" if intact is not None else source,
                    "classification": "Xenova/clip-vit-base-patch32@" + CLIP_REVISION,
                    "attributePolicy": "clip-multiview-v3",
                    "colour": "foreground-weighted-lab-v3",
                },
            },
            processed=png_bytes(cutout), thumbnail=png_bytes(thumbnail), mask=png_bytes(mask),
        )
