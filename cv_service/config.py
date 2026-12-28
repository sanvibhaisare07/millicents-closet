"""Model provenance and loopback service configuration."""
import os
from pathlib import Path
from urllib.parse import urlsplit

CLIP_REVISION = "d15189d7028b43f1d3e65039190477f6af591c2a"
CLIP_BASE = f"https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/{CLIP_REVISION}"
MODEL_FILES = {
    "u2netp.onnx": (
        "https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx",
        "309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8",
    ),
    "clip-vision.onnx": (
        f"{CLIP_BASE}/onnx/vision_model_quantized.onnx",
        "583fd1110a514667812fee7d684952aaf82a99b959760c8d7dca7e0ab9839299",
    ),
    "clip-text.onnx": (
        f"{CLIP_BASE}/onnx/text_model_quantized.onnx",
        "73baab855d406190da9faa498cfedf65f15cf309f4cc7385b7b032e6d08e5c3a",
    ),
    "clip-tokenizer.json": (
        f"{CLIP_BASE}/tokenizer.json",
        "f7f3b7af117d467b58374797691a6438d3e6b9e9cef800dfd5dced7f697a90cd",
    ),
}

PRODUCT_REVISION = "c56244cc94f92419e8369fa71efdaf403b124ce8"
PRODUCT_BASE = f"https://huggingface.co/Marqo/marqo-fashionSigLIP/resolve/{PRODUCT_REVISION}"
PRODUCT_FILES = {
    "vision.onnx": (f"{PRODUCT_BASE}/onnx/vision_model_quantized.onnx",
                    "f1009cfce0eedd409f601e8351eedab72e8529641105eee6517821a9a634a2f4"),
    "text.onnx": (f"{PRODUCT_BASE}/onnx/text_model_quantized.onnx",
                  "f5a7995e029c6ee9346fa46857661c4a171d28b164fa7703b85a527d73adf170"),
    "tokenizer.json": (f"{PRODUCT_BASE}/tokenizer.json",
                       "5bc9b16db0e7adf5c9a2bd57f8f9c8e6ebdaabe75679cc956d007f78036d5b4a"),
}

MAX_BYTES = 10 * 1024 * 1024
MAX_DIMENSION = 8192
MAX_PIXELS = 24_000_000
OUTPUT_EDGE = 1600
THUMBNAIL_EDGE = 360


def model_directory() -> Path:
    default = Path(os.environ.get("MILLICENT_DATA_DIR") or ".millicent-data") / "vision-models"
    return Path(os.environ.get("MILLICENT_MODEL_DIR") or default)


def wardrobe_origin() -> str:
    url = urlsplit(os.environ.get("MILLICENT_WARDROBE_ORIGIN", "http://127.0.0.1:3000"))
    if (url.scheme != "http" or url.hostname not in {"127.0.0.1", "localhost", "::1"}
            or url.username or url.password or url.path not in {"", "/"} or url.query or url.fragment):
        raise ValueError("MILLICENT_WARDROBE_ORIGIN must be a loopback HTTP origin.")
    return url.geturl().rstrip("/")


def cpu_threads() -> int:
    return min(8, max(1, int(os.environ.get("MILLICENT_CV_THREADS", "4"))))
