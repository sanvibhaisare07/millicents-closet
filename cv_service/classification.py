"""Zero-shot CLIP classification with explicit review and rejection outcomes."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps
from tokenizers import Tokenizer

from .labels import (
    ATTRIBUTE_CONTEXT, CATEGORIES, CATEGORY_PROMPTS, INFERRED, OBSERVED, REJECTION_PROMPTS,
    SUBCATEGORY_PROMPTS, UNKNOWN,
)
from .runtime import cpu_session

CATEGORY_MIN = 0.20
CATEGORY_MARGIN = 0.016
SUBCATEGORY_MARGIN = 0.010
ATTRIBUTE_MIN = 0.22
OBSERVED_MARGIN = 0.022
INFERRED_MARGIN = 0.032


def unit(rows: np.ndarray) -> np.ndarray:
    return rows / np.maximum(np.linalg.norm(rows, axis=-1, keepdims=True), 1e-12)


def decide_category(ranked: list[tuple[str, float]], rejection: tuple[str, float], scene_gap: float):
    category, similarity = ranked[0]
    negative, negative_score = rejection
    if negative == "Multiple garments" and scene_gap >= 0.006:
        return category, "A photo may contain multiple garments. Review it or upload each piece separately."
    if negative == "Unsupported object" and negative_score >= similarity - 0.008:
        return category, "This may be an unsupported object. Check the photo before assigning a category."
    if similarity < CATEGORY_MIN or similarity - ranked[1][1] < CATEGORY_MARGIN:
        return category, "The garment category is ambiguous. Review the suggested category."
    return category, None


class GarmentClassifier:
    def __init__(self, models: Path):
        self.vision = cpu_session(models / "clip-vision.onnx")
        self.text = cpu_session(models / "clip-text.onnx")
        self.tokenizer = Tokenizer.from_file(str(models / "clip-tokenizer.json"))
        self.tokenizer.enable_truncation(max_length=77)
        self.tokenizer.enable_padding(pad_id=49407, pad_token="<|endoftext|>")
        groups = {
            **{name: [f"a photo of {prompt}"] for name, prompt in CATEGORY_PROMPTS.items()},
            **{label: [f"a catalogue photograph of {description}", f"a product photo of {label.lower()}"]
               for label, description in SUBCATEGORY_PROMPTS.items()},
            **{name: list(prompts) for name, prompts in REJECTION_PROMPTS.items()},
        }
        for key, labels in (OBSERVED | INFERRED).items():
            for label in (*labels, UNKNOWN):
                groups[(key, label)] = [
                    f"a clothing photograph with unclear {ATTRIBUTE_CONTEXT[key]}" if label == UNKNOWN
                    else f"a fashion product photo showing {label.lower()}"
                ]
        flat_prompts = [prompt for prompts in groups.values() for prompt in prompts]
        flat_vectors = self.encode_text(flat_prompts)
        self.vectors = {}
        offset = 0
        for key, prompts in groups.items():
            vectors = flat_vectors[offset:offset + len(prompts)]
            self.vectors[key] = vectors if key in REJECTION_PROMPTS else unit(vectors.mean(axis=0, keepdims=True))
            offset += len(prompts)

    def encode_text(self, prompts: list[str]) -> np.ndarray:
        embeddings = []
        input_names = {node.name for node in self.text.get_inputs()}
        for first in range(0, len(prompts), 12):
            batch = self.tokenizer.encode_batch(prompts[first:first + 12])
            tensors = {
                "input_ids": np.array([value.ids for value in batch], dtype=np.int64),
                "attention_mask": np.array([value.attention_mask for value in batch], dtype=np.int64),
            }
            output = self.text.run(["text_embeds"], {key: tensors[key] for key in input_names})[0]
            embeddings.append(output)
        return unit(np.concatenate(embeddings))

    def embed(self, image: Image.Image) -> np.ndarray:
        item = ImageOps.contain(image, (216, 216), Image.Resampling.BICUBIC)
        canvas = Image.new("RGB", (224, 224), (238, 238, 238))
        canvas.paste(item.convert("RGB"), ((224 - item.width) // 2, (224 - item.height) // 2),
                     item.getchannel("A") if item.mode == "RGBA" else None)
        pixels = np.asarray(canvas, dtype=np.float32) / 255
        pixels = (pixels - np.array((0.48145466, 0.4578275, 0.40821073), dtype=np.float32)) / np.array(
            (0.26862954, 0.26130258, 0.27577711), dtype=np.float32,
        )
        tensor = np.ascontiguousarray(pixels.transpose(2, 0, 1)[None])
        return unit(self.vision.run(["image_embeds"], {"pixel_values": tensor})[0])[0]

    def rank(self, embedding: np.ndarray, labels) -> list[tuple]:
        return sorted(((label, float(np.max(self.vectors[label] @ embedding))) for label in labels),
                      key=lambda pair: pair[1], reverse=True)

    def category_rank(self, embedding: np.ndarray) -> list[tuple[str, float]]:
        broad = dict(self.rank(embedding, CATEGORIES))
        return sorted(
            ((category, (broad[category] + self.rank(embedding, labels)[0][1]) / 2)
             for category, labels in CATEGORIES.items()),
            key=lambda pair: pair[1], reverse=True,
        )

    def classify(self, photo: Image.Image, cutout: Image.Image, separate_foregrounds: bool = False) -> tuple[dict, dict]:
        subject = self.embed(cutout)
        scene = self.embed(photo)
        ranked = self.category_rank(subject)
        scene_best = self.category_rank(scene)[0][1]
        scene_rejections = dict(self.rank(scene, REJECTION_PROMPTS))
        scene_gap = scene_rejections["Multiple garments"] - scene_best
        rejection = self.rank(subject, REJECTION_PROMPTS)[0]
        if scene_gap >= 0.006:
            rejection = ("Multiple garments", scene_rejections["Multiple garments"])
        category, reason = decide_category(ranked, rejection, scene_gap)
        if separate_foregrounds and reason is None:
            reason = "More than one distinct foreground was detected. Check that the photo contains one garment."
        subtypes = self.rank(subject, CATEGORIES[category])
        subcategory, similarity = subtypes[0]
        if similarity < CATEGORY_MIN or similarity - subtypes[1][1] < SUBCATEGORY_MARGIN:
            subcategory = None
        prediction = {
            "category": category,
            "subcategory": subcategory,
            "reviewReason": reason,
            "scores": [{"label": label, "similarity": round(value, 5)}
                       for label, value in (*ranked, *subtypes[:3], rejection)],
        }
        return prediction, {} if reason else self.attributes(subject, category)

    def attributes(self, embedding: np.ndarray, category: str) -> dict:
        result = {}
        for key, labels in (OBSERVED | INFERRED).items():
            if key in {"neckline", "sleeveType", "sleeveLength"} and category == "Bottoms":
                continue
            if key in {"outerwearType", "outerwearClosure"} and category != "Outerwear":
                continue
            ranked = self.rank(embedding, [(key, label) for label in (*labels, UNKNOWN)])
            (_, label), score = ranked[0]
            inferred = key in INFERRED
            threshold = INFERRED_MARGIN if inferred else OBSERVED_MARGIN
            if label == UNKNOWN or score < ATTRIBUTE_MIN or score - ranked[1][1] < threshold:
                continue
            result[key] = {"value": label, "kind": "inferred" if inferred else "observable",
                           "similarity": round(score, 5)}
        return result
