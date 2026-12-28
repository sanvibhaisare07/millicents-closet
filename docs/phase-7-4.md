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
