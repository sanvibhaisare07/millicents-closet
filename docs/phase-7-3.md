# Phase 7.3 | Colour and pattern compatibility

Starting point `7ca77cf`. This library evaluates an existing selection. It does not generate outfits, alter Studio, save new fields or change image processing. The legacy recommendation prototype uses different clothing records and a primary hue heuristic. It remains untouched.

## Implementation checkpoints

### 7.3A · Share measured colour references and adapt wardrobe evidence without mutation

The pure TypeScript library accepts named references, hex and RGB, with optional measured D65 Lab triples. Lab samples consistent with the RGB value are retained. CIE76 distance is Euclidean in Lab. HSL hue is circular, saturation and lightness use 0–1. L* below 35 is dark and at least 70 is light. Chroma below 8 is neutral. Near-neutrals include chroma below 20 and reference neutrals. A weak or uncertain warm/cool projection stays null. Temperature is descriptive only. The worker imports the same 36 shade values in the same order.

The adapter reads schema 7.1. Corrections override measured names and supplied pattern values. A corrected name uses its reference colour when its original measurement no longer applies. All allocations are new. The palette retains meaningful secondary colours, drops measured shares under 2% and normalises the rest. Unmeasured named colours use a provisional 65% primary with the rest split across supporting shades. Coverage below 20% after the primary is an accent. Pattern names are normalised. Missing patterns stay unknown. Numerical appearance scores from the worker are rank evidence, never probabilities.

### 7.3B · Score visible colour and pattern relationships with evidence-based explanations

Call `evaluateCompatibility(items, weights?)` with StyleGarment records, or `evaluateWardrobe(selection, weights?)` with the existing effective intelligence objects. Outputs include a version, a 0–100 overall score, five nullable components, confidence, evidence, gaps and layer weights. A missing factor is omitted and the remaining weights are renormalised. If nothing comparable is known, 50 is a placeholder explicitly marked insufficient with zero confidence. The values express one set of aesthetic preferences.

| Component | Default weight | Evidence |
| --- | ---: | --- |
| Colour harmony | 30 | Hue distance, related colour qualities and a small three-hue bonus |
| Palette cohesion | 24 | Repetition within 14 Lab units, foundation shades, shared hue and intensity |
| Contrast balance | 16 | L* separation, deliberate repetition and dark-on-dark risk |
| Pattern compatibility | 18 | Solids, common colours, different scales, density and contrast |
| Accent balance | 12 | Visible neutral area and competition between large vivid fields |

Hue gaps up to 16° count as monochromatic, up to 50° as analogous and at least 155° as complementary. Three distinct hues each covering at least 8% can form triadic or split-complementary arrangements within 18° of their ideal gaps. Tonal, light-dark, pastel, muted, earth, jewel, denim, neutral, accent and blocking relationships can overlap. No colour count or named pairing is forbidden. A large equal-strength complementary pair can still compete.

Separates start at 46% top and 54% bottom. An outer layer takes 24% open, 56% closed and 40% when partial or unknown. Seventy percent of that area comes from the top. Dresses use the remaining area. Overalls allow an inner top. These are visibility estimates independent of mesh pixels. Pair contributions multiply coverage by visibility for both swatches. Within-layer pairs use a 0.35 multiplier. Tiny echoes cannot dominate the explanation. A single solid dress has cohesion evidence only.

Two prints can share colours or use differing scales. Density and contrast together create competition. Missing measurements use midpoints for a comparison and reduce evidence quality. Unknown patterns abstain. Confidence uses an 80/20 colour/pattern blend weighted by visibility. Direct corrections start at 1, numeric swatches at 0.82 and names at 0.70 unless supplied confidence overrides the estimate. Missing or estimated details lower confidence. These are documented evidence weights, not calibrated probabilities.

### 7.3C · Curate 190 styling cases and exercise independent Studio selections

The fixed selections in `tests/styling-cases.mjs` cover 19 groups of ten. Each group sets an editorial expectation and rationale independently of the scorer. Cohesive means 75–100, exploratory 50–84 and challenging 0–70. Incomplete cases have no target. The overlapping ranges are prompts for review. Tests check distinct inputs, bounds, consistent explanations, order invariance, small RGB shifts, correction precedence and non-mutating Studio selection changes. No assertion requires a case to land in its preferred band. All 13 styling tests and targeted lint passed.

### 7.3D · Clarify close tones and handle uncertain or relabelled swatches

Review exposed colour lists without a styling explanation, e.g. navy and grey. The engine now describes shared foundations, jewel tones, vivid blocks or the measured lightness separation. Correcting a primary to an existing secondary coalesces that shade. Weak colour evidence suppresses temperature and weak pattern evidence is flagged. The editorial target bands and aesthetic weights were unchanged. All 14 styling tests and TypeScript passed.

### 7.3E · Build a private offline review sheet for saved and curated selections

Open `.millicent-data/phase7-3/review.html` locally. The report embeds private thumbnails. Keep it out of commits and public folders. The wardrobe section contains 39 fixed combinations W001–W039 drawn from the ID-sorted local snapshot of 58 garments. It includes 87 PNG placements and 58 distinct thumbnails. W entries have no target and use effective wardrobe evidence. C001–C190 use illustrative diagrams of the curated inputs. The swatch bars and expandable evidence show the actual scoring colours and shares. The diagrams do not depict fit or accurately reproduce print proportions.

Use the collection selector to inspect cases outside the editorial band. Search includes the expanded evidence. Choose Agree, Unsure or Disagree, then export judgements before closing. The download contains only scoring version, case IDs and choices. No network or persistence is needed to view the file. The generator uses read-only requests to localhost. Its category order guard detects many wardrobe changes but replacing a garment with one of the same category can change a W case. Preserve the private HTML alongside any exported feedback.

From the repository root, run `node --experimental-strip-types tests/styling-review.mjs` with the original snapshot served at http://127.0.0.1:3000. Add `--fixtures-only` for a self-contained, portable run with no wardrobe access that writes `fixtures.html` instead. Both modes were checked. Verified card counts, distinct PNGs, collection filters, search and the export payload. Inspected the rendered sheet at desktop and 375 px widths.

## Calling the engine

```ts
import { evaluateCompatibility } from "./lib/styling/compatibility.ts";

const result = evaluateCompatibility([
  { id: "blouse", category: "Tops", subtype: "Blouse", pattern: "Floral",
    palette: [
      { name: "Cream", proportion: .61 },
      { name: "Sage", proportion: .25 },
      { name: "Burgundy", proportion: .14 },
    ], scale: .4, density: .45, contrast: .6 },
  { id: "skirt", category: "Bottoms", subtype: "Skirt", pattern: "Solid", palette: ["Burgundy"] },
], { patternCompatibility: 18 });
```

This returns 86 overall, 71 confidence and 92 for pattern compatibility. The explanation identifies the skirt repeating the burgundy accent in the blouse. Each weight is a nonnegative relative number. At least one must be positive. A zero excludes a component from the overall score. Extra scoring systems can consume the same selection separately and combine their results downstream. There is no rendering, recognition service, model call or database dependency in the scorer.

The input uses fractions for proportions, confidence, print scale, density and contrast. The result reports scores out of 100. A null component abstains. Check status before displaying the overall result. Use the per-layer missing fields to decide which evidence to collect. Distinct layer and garment IDs are required. Studio categories are Tops, Bottoms, Dresses and Outerwear. A one-piece normally replaces separates. A confirmed overalls or dungarees subtype permits a top underneath.

## Evaluation results

The table summarises subjective expectations set in the case file. The ranges overlap. All 39 deviations were above the upper bound. The cases are development examples, with no independent stylist labels or fashion accuracy estimate.

| Expected character | Cases | Observed range | Mean | Outside band |
| --- | ---: | ---: | ---: | ---: |
| Cohesive | 90 | 77–97 | 89.3 | 0 |
| Exploratory | 70 | 66–97 | 81.6 | 25 |
| Challenging | 20 | 66–80 | 73.0 | 14 |
| Incomplete | 10 | 6 partial, 4 insufficient | — | — |

| Example | Overall | Confidence | Evidence |
| --- | ---: | ---: | --- |
| W001 striped tank, denim shorts and jacket | 94 | 65 | Navy and grey recur. Pattern data on the other layers is missing. |
| C001 black and white | 84 | 71 | Clear light–dark contrast |
| C071 orange and blue | 74 | 71 | Opposite hues with limited cohesion |
| C103 cream floral and burgundy | 86 | 71 | The lower garment repeats the 14% accent. |
| C131 large stripes and dots | 79 | 71 | Pattern score 40. The shared colours raise the overall score despite competition. |
| C143 / C144 floral top, olive bottom and cream coat | 92 / 95 | 71 | Closing the coat increases the visible cream share. |
| C175 uncertain olive with cream | 96 | 52 | A plausible earth palette with weak evidence for the olive |
| C180 uncertain olive, missing bottom colour, open cream coat | 95 | 26 | Only the two known colours can be compared. |

All ten competing-motif cases (C131–C140) exceed the challenging range, as do four bold fields (C085, C087–C089). The 18% pattern weight lets coordinated colours outweigh dense competing prints. Several exploratory cases feature repeated colours, neutrals or a single piece and score highly for that reason. No weights were fitted to these targets.

The 39 private wardrobe selections are a separate integration check. Thirty-eight partial scores fall between 81 and 99. W021 lacks comparable evidence and shows a dash. Confidence tops out at 66. Only one saved item has a known pattern, so no wardrobe pair supports a pattern score. The diagrams supply controlled pattern comparisons where saved evidence is sparse.

## Regression verification

- A fresh evaluation of 58 stored and 254 development records against `.millicent-data/phase7-2/final` matched all 312 IDs, statuses, palettes, categories, subtypes, segmentation results and attributes. All 234 successful preview hashes matched. There were no missing records, regressions, recoveries or changed pixels.
- The 78 unresolved records remain 52 surface extraction, 21 recognition, 2 geometry, 2 landmark detection and 1 segmentation failure. Automated passes do not imply a human-approved fit.
- Recognition summaries were identical. Broad recognition remained 126/133 (94.7%), exact subtype 88/126 (69.8%) and colour 19/21 (90.5%). FashionSigLIP model identifiers were unchanged. Predictions matched after excluding the optional product feature field added after the archived run. The fresh run returned product features for 170 development records.
- The local backup and restart found no pending migrations. Studio returned HTTP 200, the worker reported models loaded, and all 58 fitting endpoints returned ready PNGs. A before/after comparison matched all 58 database rows including corrections and all 232 hashes for originals, cutouts, masks and thumbnails. The 12 pre-existing asset changes were left alone.
- All 125 Python tests and all 45 Node tests passed, including 14 styling tests. TypeScript, ESLint and the production build passed. The Studio tests cover replacement, one-piece selection, outerwear, and independent layers. No geometry, avatar or application UI files changed.

Run from the repository root with the local models and development assets installed. The last command uses a new output directory and reprocesses the photos.

```powershell
.venv/Scripts/python.exe -m unittest discover -s cv_service/tests
npm test
node_modules/.bin/tsc.cmd --noEmit
npm run lint -- --ignore-pattern '.millicent-data/**'
npm run build
.venv/Scripts/python.exe -m cv_service.fitting.evaluate .millicent-data/phase7-3/recheck --discover --baseline .millicent-data/phase7-2/final --photos assets/millicents-closet-assets/Millicents_Fitting_Test_Assets --fail-on-regression
```

## Files and boundaries

| Files | Responsibility |
| --- | --- |
| `lib/colour-references.json`, `cv_service/colour_names.py` | Shared reference data. Include the JSON when packaging the worker. |
| `lib/styling/colour.ts`, `lib/styling/garment.ts` | Numerical colour representation, schema adapter, effective palette and uncertainty |
| `lib/styling/harmony.ts`, `lib/styling/compatibility.ts` | Pair and wheel relationships, visibility, aggregation and explanations |
| `tests/styling-cases.mjs`, `tests/styling-review.mjs` | Fixed evaluation inputs and private review generator |
| `tests/styling.test.mjs`, `package.json` | Unit and Studio integration checks in the existing test command |
| `docs/phase-7-3.md` | Methodology, results and operating notes |

## Limitations and recommended next checkpoint

Lighting, material, cut and personal preference can change a judgement. Named references approximate the fabric. Visibility is a fixed estimate. CIE76, hue boundaries and intensity cutoffs can create jumps near thresholds. Unknown patterns and low confidence are particularly important when comparing a partial result against a well-observed look. Even a high partial score may describe very little of the selection.

Collect independent judgements on the flagged cases and a held-out selection before revising any weights. Review dense prints, close dark tones and the visibility assumptions first. This phase stops at evaluation. No new recommendation workflow or outfit generation is enabled.
