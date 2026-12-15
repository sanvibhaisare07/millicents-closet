"""Download only pinned model files. Inference never downloads anything."""
import hashlib
from pathlib import Path

import httpx

from .config import MODEL_FILES, model_directory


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


def main() -> None:
    directory = model_directory()
    directory.mkdir(parents=True, exist_ok=True)
    with httpx.Client(follow_redirects=True, timeout=90.0) as client:
        for name, (url, checksum) in MODEL_FILES.items():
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
    print("Model weights verified.")


if __name__ == "__main__":
    main()
