"""Produce a soft mask and a cutout using original garment pixels."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

from .runtime import cpu_session


class ExtractionError(ValueError):
    pass


def has_separate_foregrounds(mask: Image.Image) -> bool:
    """Flag two sizeable disconnected foregrounds, using only the smaller support map."""
    small = mask.copy()
    small.thumbnail((80, 80), Image.Resampling.BILINEAR)
    visible = set(zip(*np.nonzero(np.asarray(small) >= 180)))
    minimum = max(35, len(visible) * 0.18)
    sizable = 0
    while visible:
        stack = [visible.pop()]
        count = 0
        while stack:
            y, x = stack.pop()
            count += 1
            for point in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if point in visible:
                    visible.remove(point)
                    stack.append(point)
        sizable += count >= minimum
        if sizable >= 2:
            return True
    return False


class Segmenter:
    def __init__(self, model: Path):
        self.session = cpu_session(model)
        self.input = self.session.get_inputs()[0].name
        self.output = self.session.get_outputs()[0].name

    def extract(self, photo: Image.Image) -> tuple[Image.Image, Image.Image, str]:
        alpha = np.asarray(photo.getchannel("A"))
        if np.mean(alpha < 16) > 0.01:
            matte = alpha.copy()
            source = "existing alpha"
        else:
            matte = self.predict(photo.convert("RGB"))
            source = "U²-Net-p"

        coverage = np.mean(matte > 127)
        if not 0.015 <= coverage <= 0.995:
            raise ExtractionError("A distinct foreground could not be separated. Try a photo with a clearer background.")

        matte_image = Image.fromarray(matte)
        cutout = photo.copy()
        cutout.putalpha(matte_image)
        return cutout, matte_image, source

    def predict(self, photo: Image.Image) -> np.ndarray:
        resized = ImageOps.contain(photo, (320, 320), Image.Resampling.BILINEAR)
        left, top = (320 - resized.width) // 2, (320 - resized.height) // 2
        frame = Image.new("RGB", (320, 320), (240, 240, 240))
        frame.paste(resized, (left, top))
        pixels = np.asarray(frame, dtype=np.float32) / 255
        pixels = (pixels - np.array([0.485, 0.456, 0.406], dtype=np.float32)) / np.array(
            [0.229, 0.224, 0.225], dtype=np.float32,
        )
        tensor = np.ascontiguousarray(pixels.transpose(2, 0, 1)[None])
        mask = self.session.run([self.output], {self.input: tensor})[0][0, 0]
        mask = mask[top:top + resized.height, left:left + resized.width]
        low, high = float(mask.min()), float(mask.max())
        if not np.isfinite([low, high]).all() or high - low < 0.1:
            raise ExtractionError("The model did not find a usable foreground mask.")
        scaled = (mask - low) / (high - low)
        # Keep soft transitions while suppressing the weak background response.
        matte = np.round(np.clip((scaled - 0.10) / 0.84, 0, 1) * 255).astype(np.uint8)
        return np.asarray(Image.fromarray(matte).resize(photo.size, Image.Resampling.LANCZOS))
