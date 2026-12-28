"""Download only pinned model files. Inference never downloads anything."""
import hashlib
from pathlib import Path

import httpx

from .config import MODEL_FILES, PRODUCT_FILES, model_directory


def digest(path: Path) -> str:
    with path.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest()


def checked_models() -> Path:
    directory = model_directory()
    for name, (_, checksum) in MODEL_FILES.items():
        path = directory / name
        if not path.is_file() or digest(path) != checksum:
            raise RuntimeError(f"Missing or invalid model file {name}. Run python -m cv_service.download_models.")
    return directory


def checked_product(directory: Path) -> Path | None:
    product = directory / "fashion-siglip"
    if not any((product/name).exists() for name in PRODUCT_FILES):
        return None
    for name, (_, expected) in PRODUCT_FILES.items():
        path = product/name
        if not path.is_file() or digest(path) != expected:
            raise RuntimeError(f"Invalid fashion model {name}. Run python -m cv_service.download_models.")
    return product


def install(directory, files):
    directory.mkdir(parents=True, exist_ok=True)
    with httpx.Client(follow_redirects=True, timeout=90.0) as client:
        for name, (url, checksum) in files.items():
            path = directory / name
            if path.exists() and digest(path) == checksum:
                print(f"Verified {name}")
                continue
            partial = path.with_suffix(path.suffix + ".part")
            print(f"Downloading {name}", flush=True)
            try:
                with client.stream("GET", url) as response, partial.open("wb") as output:
                    response.raise_for_status()
                    for chunk in response.iter_bytes(chunk_size=1024 * 1024):
                        output.write(chunk)
                if digest(partial) != checksum:
                    raise RuntimeError(f"Checksum mismatch for {name}.")
                partial.replace(path)
            finally:
                partial.unlink(missing_ok=True)


def main() -> None:
    directory = model_directory()
    install(directory, MODEL_FILES)
    install(directory/"fashion-siglip", PRODUCT_FILES)
    print("Model weights verified.")


if __name__ == "__main__":
    main()
