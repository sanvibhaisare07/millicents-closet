# Phase 7.4 | Silhouette, proportion and layering

Starting commit `62830e1`. These pure styling functions evaluate an explicit Studio selection. They never alter a garment, compose a flat image, change fitting rules or save recommendations.

## Implementation checkpoints

### 7.4A · Describe independent shape traits and validate projected landmarks

The shared selection check accepts the four Studio slots, rejecting duplicate IDs, duplicate slots and conflicting one-pieces. Only overalls and dungarees allow a top underneath. The colour calculation retains its own visibility estimates.

`shapeFromIntelligence` reads effective schema 7.1 fields including corrections. Explicit inputs take precedence over fitting fallbacks. `describeShape` records cut, construction, detail, ease and volume separately. A fitted waist can coexist with a full sleeve or flared skirt. Unknown measurements remain null. Values for ease and volume use an ordinal 0–1 scale. They are descriptive estimates.

The adapter reads validated pairs of target landmarks on the current 780 × 2016 canvas. Shoulder, bust, waist, hip and hem spans are fractions of canvas width. Vertical positions are fractions of canvas height, measured from the top. Structure targets in pixels are a fallback. Mismatched versions, categories or IDs are ignored. These spans describe the projection only. Bounding boxes never determine fit. Confidence reflects field completeness times a quality prior, independent of aesthetic scoring. The first 17 styling tests and TypeScript passed.

### 7.4B · Compare garment breaks and volumes in sixteen optional styling contexts

Proportion uses the visible lower span and sleeve emphasis. Volume compares torso and lower ease, including similar narrow or roomy lines and contrasts in structure. The waist comparison prefers projected landmarks and otherwise uses labelled lengths and avatar anchors. Differences within 1.8% of canvas height suggest alignment. More than 8.5% overlap may hide a waistband. A visible gap is a styling choice. Less than 8.5% lower reveal can obscure shorts or mini skirts. Tuck suggestions are text only and avoid asymmetric, structured, bulky, cropped and peplum pieces.

Sixteen optional contexts use three descriptive cues each. A requested context starts at 58 with 14 points per matching cue, capped at 98. With no cues it abstains. An unrequested context is only suggested when there is a unique best match with at least two cues. Ties remain candidates. Automatic detection adds no points. Six shape tests and TypeScript passed.

### 7.4C · Separate layering, construction risk and preview availability

The layer plan records the base, bib where present, outerwear kind, front state and visible regions. The order is the Studio slot order from inner to outer for layering analysis. It does not set pixel draw order at overlapping waists. Estimated chest coverage is 16% or 33% open, 72% or 90% closed (short or ordinary), 56% partial, and null when unknown. A shrug or bolero defaults to open. Vests and waistcoats expose the sleeves. Stiff denim, leather and tailoring warrant extra room for bulky sleeves. Hood and collar stacking, cuffs, cropped breaks, puffer volume and coat hem coverage have separate checks.

`evaluateSilhouette` averages applicable 0–100 factors with configurable nonnegative weights. Proportion, length and volume get 20 each, neckline and sleeves 9 each, layering 10 and explicit aesthetic context 12. Inner and outer hem scores share the length weight. Missing components abstain. An insufficient result carries a 50 placeholder with zero confidence. The lowest evidenced physical clearance estimate is reported separately. It is a qualitative caution index, never a fit guarantee. Readiness requires every layer to report ready with an asset and no required input change. A separate warnings list retains supplied issues even on available layers. Eleven silhouette tests and TypeScript passed.

### 7.4D · Combine independent styling scores and surface competing print warnings

Use `evaluateStyling(items, options)` for structured inputs or `evaluateWardrobeStyling([{ intelligence, fitting, warnings }], options)` for saved items. The common result exposes both complete modules, styling factors, adjustments, context, construction warnings, readiness and confidence. Equal module weights are the default. Pattern is already in colour, and proportions and layering are already in silhouette. Neither is added again. Each insufficient module abstains from the aesthetic total but contributes zero to confidence. Further independent factors can join this weighted boundary later.

C131–C140 have pattern scores of 24–50 against overall colour scores of 71–80. All ten already trigger competition warnings. C121–C130 have pattern scores of 61–92 and none trigger that warning. There is no independent human evidence to justify reweighting. Instead, the colour result exposes the conflicting pair IDs and the combined explanation leads with that warning. Direct comparison against commit 62830e1 found all pre-existing fields identical across 190 colour cases. All 28 styling tests and TypeScript passed.

### 7.4E · Add 220 fixed proportion and layering review studies

The curated cases in `tests/silhouette-cases.mjs` hold one base constant while varying five treatments in each of four studies. The 200 controlled comparisons examine rise, volume, sleeve clearance and one-piece hems. Twenty additional cases cover construction, overalls, low confidence, absent attributes and simulated fitting states. Colours are controlled examples. S cases have no real preview assets. The supplied context is a lens for comparison, distinct from detected cues. The suite checks all 220 selections for uniqueness, immutability, bounded scores, stable explanations, order invariance and retained slots. All 15 silhouette tests passed.

### 7.4F · Offline human review

Open `.millicent-data/phase7-4/review.html` locally. The 267 cards include 220 curated S studies, 39 W selections covering all 58 saved items and eight F selections using original failed records. F001–F004 failed surface extraction, F005–F006 landmark detection and F007–F008 geometry. They are part of the existing 78 unresolved records. None was replaced or silently removed.

The generator reads effective wardrobe fields from Studio and the matched archive by ID. Original thumbnails and individual avatar previews are embedded separately. Select an image to enlarge it. W and F cases use actual images and S cases use illustrative diagrams. The physical field is estimated clearance. A dash indicates absent evidence or an inapplicable component. Expand each card for the individual measures, confidence and adjustments. Review defaults to Unreviewed on every load. Export judgements before closing. Save the private sheet alongside the exported IDs since the W indices refer to this specific wardrobe snapshot.

All 267 review statuses were initially unreviewed. Checked the rendered layout, 204 WebP placements with 124 distinct images, collection filters, the 30 construction flags, search and the export payload. The shared layout also regenerated all 229 Phase 7.3 colour cases. Generated files and private images remain outside Git.

## Using the engine

```ts
import { evaluateStyling } from "./lib/styling/evaluate.ts";

const assessment = evaluateStyling([
  { id: "blouse", category: "Tops", subtype: "Puff sleeve blouse",
    fit: "fitted", neckline: "Square", garmentLength: "waist", palette: ["Cream"], pattern: "Solid" },
  { id: "jeans", category: "Bottoms", subtype: "Wide-leg jeans",
    waistRise: "high", garmentLength: "full", palette: ["Denim Blue"], pattern: "Solid" },
  { id: "jacket", category: "Outerwear", subtype: "Fitted blazer", opening: "open",
    garmentLength: "regular", sleeveLength: "long", palette: ["Charcoal"], pattern: "Solid" },
], { context: "classic", moduleWeights: { colour: 1, silhouette: 1 } });
```

This is S103. Inspect `assessment.silhouette.layout` for order, openings and estimated coverage, `assessment.physicalFeasibility` for potential clearance, and `assessment.previewReadiness.layers` for asset state. Pass `weights` to adjust individual silhouette weights and `colourWeights` for the existing palette components. Category and unique ID are required. Optional evidence includes subtype, user-effective appearance, geometry, a fitting status including asset availability, warnings and quality from 0 to 1. No photo or user body measurement is required.

## Results and interpretation

| Case | Overall | Shape | Combined confidence | Estimated clearance | Evidence |
| --- | ---: | ---: | ---: | ---: | --- |
| S001 | 90 | 84 | 59 | — | Micro-cropped tank ends above the high waistband. |
| S051 | 93 | 89 | 67 | — | Fitted tee with baggy jeans balances volume. |
| S103 | 88 | 85 | 68 | 38 | Puff sleeves may bunch in a fitted blazer despite the coordinated silhouette. |
| S181 | 80 | 81 | 59 | 90 | A closed long coat can hide most of a bodycon mini dress. |
| S211 | — | — | 0 | — | No comparable metadata for either separate. |
| W001 | 90 | 86 | 47 | 91 | The tank overlaps the high waistband. All three assets available. |
| F001 | 90 | 86 | 37 | 91 | The blazer failed extraction. Similar styling evidence despite an unavailable preview. |

Three curated cases, one saved selection and three historical selections had insufficient shape evidence. Colour supplied a partial result in five of these seven cases. Two studies were insufficient overall. Construction cautions appeared in 28 curated, one saved and one historical selection. All 39 saved selections had every asset available. None of the eight historical selections did. The two simulated ready states in the S set are excluded from live counts.

These are technical checks and development examples. No human approval, aesthetic accuracy or actual physical fit is claimed. The reported overall score can rely on a single available module or dimension. Read component availability, quality and warnings together.

## Regression checks

- A fresh run processed 58 saved and 254 development records against `.millicent-data/phase7-3/after`. All 312 IDs, statuses, outcomes, predicted labels, attributes, palettes and segmentation identifiers matched. Both fitted PNGs and avatar previews were byte-identical for all 234 successes. No additional cases passed.
- The 78 unresolved cases comprise 52 surface extraction, 21 recognition, two geometry, two landmark and one segmentation failure. The original safeguards remain active.
- The recognition reports matched exactly. Broad category was 126/133 (94.7%), exact subtype 88/126 (69.8%) and colour 19/21 (90.5%). FashionSigLIP returned product features for 170 development records.
- Live checks compared all 58 wardrobe rows including corrections and 232 SHA-256 digests of originals, thumbnails, masks and processed images before and after. Studio and all 58 ready PNG previews responded successfully. The worker took longer than the initial restart check. A subsequent health check confirmed the models loaded and the worker was enabled.
- All 125 Python tests and 60 Node tests (45 existing plus 15 new) passed, including independent Studio layer selection and the 7.3 colour tests. TypeScript, ESLint, production build and Git whitespace checks passed. No new migrations or application UI changes.

### Reproduction

Run from the repository root with the local development archive and installed models. Use a fresh output directory for repeat evaluations to retain the original private evidence. The review generator expects the recorded run at `.millicent-data/phase7-4/after` and the matching local wardrobe at http://127.0.0.1:3000. Its `--fixtures-only` mode needs neither service nor archive and writes `fixtures.html`.

```powershell
.venv/Scripts/python.exe -m unittest discover -s cv_service/tests
npm test
node_modules/.bin/tsc.cmd --noEmit
npm run lint -- --ignore-pattern '.millicent-data/**'
npm run build
.venv/Scripts/python.exe -m cv_service.fitting.evaluate .millicent-data/phase7-4/recheck --discover --baseline .millicent-data/phase7-3/after --photos assets/millicents-closet-assets/Millicents_Fitting_Test_Assets --fail-on-regression
node --experimental-strip-types tests/silhouette-review.mjs
node --experimental-strip-types tests/silhouette-review.mjs --fixtures-only
```

## Modified files

| Paths | Purpose |
| --- | --- |
| `lib/styling/shape.ts`, `lib/styling/selection.ts` | Evidence, landmarks and shared slot validation |
| `lib/styling/proportion.ts`, `lib/styling/layering.ts` | Context, garment balance, geometry relationships, clearance and readiness |
| `lib/styling/silhouette.ts`, `lib/styling/evaluate.ts`, `lib/styling/compatibility.ts` | Score assembly, combined interface and explicit competing print evidence |
| `tests/silhouette-cases.mjs`, `tests/silhouette.test.mjs`, `package.json` | Controlled studies and application test command |
| `tests/review-page.mjs`, `tests/styling-review.mjs`, `tests/silhouette-review.mjs` | Common offline review controls and the two sheet generators |
| `docs/phase-7-4.md` | Methodology and verification |

## Limitations and recommended next checkpoint

Shape and construction rules depend on available wording, projected seams and coarse garment classes. Fabric thickness, stretch, fastening tension and movement are often unknown. Visible regions are approximate, and the colour module keeps its existing area model. A context can be ambiguous or absent. The diagrams illustrate test conditions only. The archive is a snapshot and should be refreshed if source garments or corrections change.

Collect independent judgements on warning cases, especially puff sleeves, closed coats and deliberate oversized looks. Compare those judgements with held-out garments before changing thresholds or weights. Phase 7.4 stops here.
