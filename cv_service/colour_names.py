"""The worker and the metadata-only styling library share the same sRGB references."""
import json
from pathlib import Path

PALETTE = json.loads((Path(__file__).resolve().parents[1] / "lib/colour-references.json").read_text(encoding="utf-8"))
