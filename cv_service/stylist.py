"""Local text-only zero-shot classifier. Neither images nor wardrobe IDs are inputs."""
from hashlib import sha256
from time import perf_counter

import numpy as np
from tokenizers import Tokenizer

from .classification import GarmentClassifier
from .config import MODEL_FILES, PRODUCT_FILES, model_directory
from .runtime import cpu_session

# Contrast the requested style with both neighbouring styles and unrelated inputs.
GOALS = {
    "ease": ("effortlessly elegant and relaxed", "easy chic effortless sophistication"),
    "luxury": ("understated luxury, expensive without flashy logos", "quiet luxury and discreet refinement"),
    "grown": ("cute but sophisticated", "playful feminine yet mature, not childish"),
    "subtle": ("feminine but not girly", "subtle pared back femininity"),
    "model": ("off duty fashion model street style", "model on a day off running errands"),
    "clean": ("clean girl aesthetic", "fresh simple minimal everyday style"),
    "heritage": ("old money preppy classic tailoring", "heritage country club chic"),
    "scholar": ("moody dark academia", "gothic university library scholarly fashion"),
    "soft": ("soft girl pastel style", "dreamy soft feminine sweetness"),
    "nostalgia": ("romantic vintage nostalgia", "romance in a bygone era"),
    "focus": ("minimalist with a statement piece", "simple with a single bold focal point"),
    "tidy": ("comfortable but polished", "casual put together and neat"),
    "moodboard": ("Pinterest inspired style", "a curated fashion mood board"),
    "accent": ("neutral outfit with a pop of colour", "one vivid color accent on neutrals"),
    "other": ("what should I wear today for work or school", "replace a garment, no shorts, keep my jeans"),
}


class StylistEncoder:
    def __init__(self, model):
        fashion = model == "fashion"
        if model not in {"clip", "fashion"}:
            raise ValueError("Unknown local encoder")
        self.model = model
        folder = model_directory() / ("fashion-siglip" if fashion else "")
        files = PRODUCT_FILES if fashion else MODEL_FILES
        prefix = "" if fashion else "clip-"
        paths = []
        for name in ("text.onnx", "tokenizer.json"):
            key = prefix + name
            path = folder / key
            with path.open("rb") as stream:
                digest = sha256()
                for part in iter(lambda: stream.read(1048576), b""):
                    digest.update(part)
            if digest.hexdigest() != files[key][1]:
                raise ValueError("Text model checksum mismatch")
            paths.append(path)
        self.text = cpu_session(paths[0])
        self.tokenizer = Tokenizer.from_file(str(paths[1]))
        if not fashion:
            self.tokenizer.enable_truncation(max_length=77)
            self.tokenizer.enable_padding(pad_id=49407, pad_token="<|endoftext|>", length=77)
        prompts = [p for examples in GOALS.values() for p in examples]
        self.labels = tuple(GOALS)
        self.bank = GarmentClassifier.encode_text(self, prompts).reshape(len(GOALS), 2, -1)

    def predict(self, text):
        start = perf_counter()
        vector = GarmentClassifier.encode_text(self, [text])[0]
        scores = (self.bank @ vector).max(axis=1)
        first, second = np.argsort(-scores)[:2]
        return {"model": self.model, "goal": self.labels[first], "similarity": round(float(scores[first]), 5),
                "margin": round(float(scores[first] - scores[second]), 5),
                "elapsedMs": round((perf_counter() - start) * 1000, 2)}
