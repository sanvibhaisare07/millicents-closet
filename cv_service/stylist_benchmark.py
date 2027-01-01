"""Run one provider in a fresh process. Inputs are development examples only."""
import json
import os
import sys
from time import perf_counter

import numpy as np

from .stylist import StylistEncoder


def rss_mib():
    if os.name == "nt":
        import ctypes
        values = (ctypes.c_size_t * 12)()
        size = ctypes.sizeof(values)
        if ctypes.windll.psapi.GetProcessMemoryInfo(ctypes.c_void_p(-1), values, size):
            return round(values[2] / 1048576, 1)
    return None


DEV = {
    "luxury": ["An expensive outfit that whispers instead of shouts", "quiet luxurious clothes without logos"],
    "model": ["off duty supermodel vibes", "Street fashion on a model's day off"],
    "scholar": ["Gloomy academia-inspired outfit", "Scholarly university fashion with a gothic twist"],
    "clean": ["Clean girl minimal outfit", "A clean fresh everyday look"],
    "heritage": ["Country club preppy clothes", "old money dressing for lunch"],
    "soft": ["Sweet pastel soft girl clothes", "Dreamy and delicate pastels"],
    "accent": ["All neutrals except a vivid accent", "A colorful pop on muted clothes"],
    "focus": ["One bold item with simple basics", "Minimal with one focal piece"],
    "grown": ["cute yet grown up", "Sophisticated and a bit playful"],
    "nostalgia": ["vintage inspired romantic look", "Romantic clothing from another era"],
    "moodboard": ["An outfit for my Pinterest board", "Fashion inspo from Pinterest"],
    "ease": ["Chic yet relaxed dressing", "Look elegant without trying"],
    "tidy": ["Casual neat clothes", "Polished yet comfy for a day out"],
    "subtle": ["Feminine but quite understated", "Feminine without too much girliness"],
    "other": ["I have an interview", "No skirts for school"],
}

if __name__ == "__main__":
    initial = rss_mib()
    start = perf_counter()
    classifier = StylistEncoder(sys.argv[1])
    ready = (perf_counter() - start) * 1000
    if "--stdin" in sys.argv:
        for line in sys.stdin:
            print(json.dumps(classifier.predict(json.loads(line))), flush=True)
    else:
        samples = [(goal, classifier.predict(text)) for goal, texts in DEV.items() for text in texts]
        times = [s["elapsedMs"] for _, s in samples]
        print(json.dumps(dict(model=classifier.model, initialMiB=initial, finalMiB=rss_mib(),
                              loadMs=round(ready), p50=np.median(times), p95=np.percentile(times, 95),
                              correct=sum(label == s["goal"] for label, s in samples), count=len(samples))))
        for label, s in samples:
            print(label, s["goal"], s["similarity"], s["margin"])
