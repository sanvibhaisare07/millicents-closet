"""Local zero-shot product recognition independent of mask and fitting decisions."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps
from tokenizers import Tokenizer

from .classification import GarmentClassifier, unit
from .labels import CATEGORIES, CATEGORY_PROMPTS, SUBCATEGORY_PROMPTS
from .runtime import cpu_session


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
        # Prompt bank is fixed. Don't retain a second text session between jobs.
        del self.text, self.tokenizer

    def scores(self, image: Image.Image) -> dict[str, float]:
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
        return {label: float(vector @ target) for label, target in self.vectors.items()}


def hierarchy(scores):
    """Subtype competition within each category also contributes to the broad rank."""
    details = {k: sorted(v, key=scores.get, reverse=True) for k, v in CATEGORIES.items()}
    broad = {k: .35*scores[k] + .65*scores[v[0]] for k, v in details.items()}
    order = sorted(broad, key=broad.get, reverse=True)
    best, second = order[:2]
    first, runner = details[best][:2]
    return best, first, broad[best] - broad[second], scores[first] - scores[runner]
