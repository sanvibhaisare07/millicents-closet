# Phase 7.3 | Colour and pattern compatibility

Starting point `7ca77cf`. This library evaluates an existing selection. It does not generate outfits, alter Studio, save new fields or change image processing. The legacy recommendation prototype uses different clothing records and a primary hue heuristic. It remains untouched.

## Implementation checkpoints

### 7.3A · Share measured colour references and adapt wardrobe evidence without mutation

The pure TypeScript library accepts named references, hex and RGB, with optional measured D65 Lab triples. Lab samples consistent with the RGB value are retained. CIE76 distance is Euclidean in Lab. HSL hue is circular, saturation and lightness use 0–1. L* below 35 is dark and at least 70 is light. Chroma below 8 is neutral. Near-neutrals include chroma below 20 and reference neutrals. A weak or uncertain warm/cool projection stays null. Temperature is descriptive only. The worker imports the same 36 shade values in the same order.

The adapter reads schema 7.1. Corrections override measured names and supplied pattern values. A corrected name uses its reference colour when its original measurement no longer applies. All allocations are new. The palette retains meaningful secondary colours, drops measured shares under 2% and normalises the rest. Unmeasured named colours use a provisional 65% primary with the rest split across supporting shades. Coverage below 20% after the primary is an accent. Pattern names are normalised. Missing patterns stay unknown. Numerical appearance scores from the worker are rank evidence, never probabilities.
