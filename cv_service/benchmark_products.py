"""Offline comparison on supported development examples, before policy and abstention."""
import argparse
import json
from pathlib import Path
from statistics import median
from time import perf_counter

from .bundled_sources import intact_bundled_source
from .evaluate import windows_peak_mib
from .fashion import ProductEncoder, hierarchy
from .images import decode_photo


def benchmark(directory, manifest, output, siglip=False):
    start = perf_counter()
    model = ProductEncoder(directory, siglip=siglip)
    loaded = perf_counter()-start
    rows = []
    for item in json.loads(manifest.read_text(encoding="utf-8-sig")):
        if item.get("split") != "development" or item.get("expectedDecision") == "review":
            continue
        raw = (manifest.parent/item["file"]).read_bytes()
        photo = decode_photo(intact_bundled_source(raw) or raw)
        start = perf_counter()
        scores = model.scores(photo)
        seconds = perf_counter()-start
        category, subtype, gap, detail_gap = hierarchy(scores)
        rows.append(dict(file=item["file"], expected=item["category"], detail=item.get("subcategory"),
                         category=category, subtype=subtype, seconds=seconds, scores=scores,
                         gap=gap, detailGap=detail_gap))
    supported = [r for r in rows if r["expected"]]
    exact = [r for r in supported if r["detail"]]
    if not exact:
        raise ValueError("No labelled development examples")
    summary = dict(broad=[sum(r["category"] == r["expected"] for r in supported), len(supported)],
                   subtype=[sum(r["category"] == r["expected"] and r["subtype"] == r["detail"]
                                for r in exact), len(exact)],
                   medianMs=round(1000*median(r["seconds"] for r in rows)),
                   loadSeconds=round(loaded, 2), peakMiB=windows_peak_mib())
    output.write_text(json.dumps(dict(summary=summary, rows=rows), indent=2), encoding="utf-8")
    print(directory.name, summary)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("manifest", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--siglip", action="store_true")
    benchmark(**vars(parser.parse_args()))
