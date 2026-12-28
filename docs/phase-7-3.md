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
