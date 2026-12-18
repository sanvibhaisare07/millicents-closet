"""Evaluate local photographs against a manifest of human labels."""
import argparse
import ctypes
import json
from pathlib import Path
import statistics
import sys
from time import perf_counter

import numpy as np
from PIL import Image

from .evaluation_metrics import recognition_metrics
from .images import PhotoError, decode_photo
from .pipeline import GarmentPipeline
from .segmentation import ExtractionError


def windows_peak_mib() -> float | None:
    if sys.platform != "win32":
        return None

    class Counters(ctypes.Structure):
        _fields_ = [("size", ctypes.c_ulong), ("faults", ctypes.c_ulong)] + [
            (key, ctypes.c_size_t) for key in (
                "peak", "working", "peak_paged", "paged", "peak_nonpaged", "nonpaged", "page", "peak_page",
            )
        ]

    counters = Counters()
    counters.size = ctypes.sizeof(counters)
    kernel = ctypes.WinDLL("kernel32")
    kernel.GetCurrentProcess.restype = ctypes.c_void_p
    psapi = ctypes.WinDLL("psapi")
    psapi.GetProcessMemoryInfo.argtypes = [ctypes.c_void_p, ctypes.POINTER(Counters), ctypes.c_ulong]
    if psapi.GetProcessMemoryInfo(kernel.GetCurrentProcess(), ctypes.byref(counters), counters.size):
        return round(counters.peak / 1024**2, 1)
    return None


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("manifest", type=Path, help="JSON array of file, category, and optional subcategory labels.")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--metrics-only", action="store_true", help="Skip writing intermediate images.")
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    inputs = json.loads(args.manifest.read_text(encoding="utf-8-sig"))
    start = perf_counter()
    pipeline = GarmentPipeline()
    model_seconds = perf_counter() - start
    rows = []
    for index, entry in enumerate(inputs, 1):
        source = args.manifest.parent / entry["file"]
        start = perf_counter()
        row = {**entry}
        try:
            data = source.read_bytes()
            output = pipeline.process(data, compare_views=True)
            row["seconds"] = round(perf_counter() - start, 3)
            row.update(output.result)
            if not args.metrics_only:
                for label, content in (("processed", output.processed), ("thumbnail", output.thumbnail), ("mask", output.mask)):
                    (args.output / f"{index:02d}-{label}.png").write_bytes(content)
                with Image.open(args.output / f"{index:02d}-processed.png") as result:
                    decoded = decode_photo(data)
                    row["originalRgbPreserved"] = bool(np.array_equal(np.asarray(result)[:, :, :3], np.asarray(decoded)[:, :, :3]))
                    row["transparentFraction"] = round(float(np.mean(np.asarray(result)[:, :, 3] == 0)), 4)
        except (ExtractionError, PhotoError) as error:
            row["seconds"] = round(perf_counter() - start, 3)
            row["error"] = str(error)
        rows.append(row)

    summary = {"sampleCount": len(rows), "modelLoadSeconds": round(model_seconds, 2),
               "medianSeconds": statistics.median(row["seconds"] for row in rows) if rows else None,
               "meanSeconds": round(statistics.mean(row["seconds"] for row in rows), 3) if rows else None,
               "peakWorkingSetMiB": windows_peak_mib(), "metrics": recognition_metrics(rows),
               "splits": {name: recognition_metrics([row for row in rows if row.get("split") == name])
                          for name in sorted({row["split"] for row in rows if "split" in row})}}
    (args.output / "results.json").write_text(json.dumps({"summary": summary, "rows": rows}, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))
    for row in rows:
        prediction = row.get("prediction", {})
        print(row["file"], row["category"], "->", prediction.get("category"), prediction.get("subcategory"),
              row.get("error") or prediction.get("reviewReason") or "accepted", row["seconds"])


if __name__ == "__main__":
    main()
