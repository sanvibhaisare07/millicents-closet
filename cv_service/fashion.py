"""Local zero-shot product recognition independent of mask and fitting decisions."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps
from tokenizers import Tokenizer

from .classification import CATEGORY_REVIEW, FOREGROUND_REVIEW, MULTIPLE_REVIEW, GarmentClassifier, unit
from .labels import ATTRIBUTE_CONTEXT, CATEGORIES, CATEGORY_PROMPTS, OBSERVED, SUBCATEGORY_PROMPTS, UNKNOWN
from .runtime import cpu_session


APPEARANCE_FIELDS = ("neckline", "sleeveType", "sleeveLength", "strapType", "garmentLength",
                     "silhouette", "fit", "pattern", "outerwearClosure")


def product_features(scores, prediction, structural_subtype=None):
    """Optional appearance evidence. Never supply these values as mesh parameters."""
    if prediction.get("containsWearer") or prediction.get("reviewReason"):
        return {}
    category = prediction["category"]
    if category != prediction["product"]["category"]:
        return {}
    features = {}
    for key in APPEARANCE_FIELDS:
        if key in ("neckline", "sleeveType", "sleeveLength", "strapType") and category == "Bottoms":
            continue
        if key == "outerwearClosure" and category != "Outerwear":
            continue
        if key == "strapType" and category == "Outerwear":
            continue
        choices = list(scores.get(key, {}).items())
        if len(choices) < 2:
            continue
        (value, top), (_, second) = sorted(choices, key=lambda x: x[1], reverse=True)[:2]
        if value == UNKNOWN or top < .04 or top - second < .012:
            continue
        if key == "garmentLength" and ((category in ("Tops", "Outerwear") and value not in ("Cropped", "Hip Length"))
                                       or (category == "Bottoms" and value == "Hip Length")):
            continue
        # Product framing strongly biases the encoder toward "cropped".
        # Only expose that suggestion with independent construction support.
        if key == "garmentLength" and value == "Cropped" and "crop" not in (structural_subtype or "").lower():
            continue
        features[key] = {"value": value, "margin": round(top - second, 6)}
    length = features.get("sleeveLength", {}).get("value")
    sleeve = features.get("sleeveType", {}).get("value")
    if length and sleeve and (length == "Sleeveless") != (sleeve == "Sleeveless"):
        del features["sleeveLength"], features["sleeveType"]
    return features


class ProductEncoder:
    """Score one product photo. Model-specific transforms, shared label inventory."""

    def __init__(self, directory: Path, *, siglip=False):
        self.siglip = siglip
        prefix = "" if siglip else "clip-"
        self.vision = cpu_session(directory / (prefix + "vision.onnx"))
        self.text = cpu_session(directory / (prefix + "text.onnx"))
        self.tokenizer = Tokenizer.from_file(str(directory / (prefix + "tokenizer.json")))
        if not siglip:
            self.tokenizer.enable_truncation(max_length=77)
            self.tokenizer.enable_padding(pad_id=49407, pad_token="<|endoftext|>", length=77)

        prompts = {name: [f"a photo of {p}" for p in group] for name, group in CATEGORY_PROMPTS.items()}
        for family in CATEGORIES.values():
            for label in family:
                prompts[label] = [label.lower(), f"a photo of {SUBCATEGORY_PROMPTS[label]}",
                                  f"a model wearing {SUBCATEGORY_PROMPTS[label]}"]
        vectors = GarmentClassifier.encode_text(self, [s for group in prompts.values() for s in group])
        self.vectors = {}
        offset = 0
        for key, group in prompts.items():
            self.vectors[key] = unit(vectors[offset:offset+len(group)].mean(axis=0))
            offset += len(group)
        # Keep the extra prompts separate from the quantized label batches.
        contexts = {
            "worn": ["a person modeling clothes, visible body and skin", "clothes being worn by a model"],
            "alone": ["a garment by itself without a person", "a flat lay of clothing", "clothes hanging on a hanger"],
            "intimate": ["underwear or lingerie", "a strapless bra", "a model showing undergarments"],
            "single": ["a full photograph of a single garment", "a model wearing one fashion product for sale",
                       "a single item of clothing hanging by itself"],
            "pile": ["a pile of crumpled laundry on the floor", "several garments in a messy pile"],
            "rack": ["a clothing store rail with many different clothes on hangers",
                     "multiple jackets hanging in a closet"],
        }
        for key, group in contexts.items():
            self.vectors[key] = unit(GarmentClassifier.encode_text(self, group).mean(axis=0))
        self.feature_vectors = {}
        if siglip:
            for key in APPEARANCE_FIELDS:
                values = (*OBSERVED[key], UNKNOWN)
                phrases = [f"a fashion product with {v.lower()}" for v in OBSERVED[key]]
                phrases.append(f"a garment with unclear {ATTRIBUTE_CONTEXT[key]}")
                self.feature_vectors[key] = dict(zip(values, GarmentClassifier.encode_text(self, phrases), strict=True))
        # Prompt bank is fixed. Don't retain a second text session between jobs.
        del self.text, self.tokenizer

    def scores(self, image: Image.Image) -> dict:
        if self.siglip:
            item = ImageOps.contain(image, (216, 216), Image.Resampling.BICUBIC)
            canvas = Image.new("RGB", (224, 224), (238,) * 3)
            canvas.paste(item.convert("RGB"), ((224-item.width)//2, (224-item.height)//2),
                         item.getchannel("A") if item.mode == "RGBA" else None)
            pixels = np.asarray(canvas, dtype=np.float32) / 127.5 - 1
            tensor = np.ascontiguousarray(pixels.transpose(2, 0, 1)[None])
            vector = unit(self.vision.run(["image_embeds"], {"pixel_values": tensor})[0])[0]
        else:
            vector = GarmentClassifier.embed(self, image)
        scores = {label: float(vector @ target) for label, target in self.vectors.items()}
        for key, choices in self.feature_vectors.items():
            scores[key] = {name: float(vector @ v) for name, v in choices.items()}
        return scores


def hierarchy(scores):
    """Subtype competition within each category also contributes to the broad rank."""
    details = {k: sorted(v, key=scores.get, reverse=True) for k, v in CATEGORIES.items()}
    broad = {k: .35*scores[k] + .65*scores[v[0]] for k, v in details.items()}
    order = sorted(broad, key=broad.get, reverse=True)
    best, second = order[:2]
    first, runner = details[best][:2]
    return best, first, broad[best] - broad[second], scores[first] - scores[runner]


def refine_product(prediction, scores):
    """Resolve product identity only. Never release a blocked foreground for fitting."""
    category, label, gap, detail_gap = hierarchy(scores)
    prediction["product"] = {"category": category, "subcategory": label,
                             "categoryGap": round(gap, 6), "subtypeGap": round(detail_gap, 6)}
    reason = prediction["reviewReason"]
    if not prediction["category"] or reason not in (None, CATEGORY_REVIEW, FOREGROUND_REVIEW):
        return
    # A rack or pile can resemble a product even at high category
    # confidence. Preserve the proposed label but require a single piece.
    if max(scores["rack"], scores["pile"]) - scores["single"] >= .02:
        prediction["reviewReason"] = MULTIPLE_REVIEW
        return
    # Additional evidence of a model in previously uncertain catalogue
    # shots can only strengthen isolation requirements.
    if reason and (reason == FOREGROUND_REVIEW or scores["worn"] - scores["alone"] >= .01):
        prediction["containsWearer"] = True
    worn = prediction.get("containsWearer", False)
    agrees = category == prediction["category"]
    if worn and scores[label] - scores["intimate"] < .05:
        return
    if not agrees and (not reason or gap < .02):
        return
    if gap < .01:
        return
    if reason:
        prediction.update(category=category, categorySource="combined", reviewReason=None,
                          subcategory=None)
        prediction.pop("subtypeSource", None)
    # A complete, structurally supported cutout takes priority over the
    # product rank. In particular, short regular tees can resemble crops.
    if detail_gap >= .005 and (worn or not prediction["subcategory"]):
        prediction.update(subcategory=label, subtypeSource="combined")
