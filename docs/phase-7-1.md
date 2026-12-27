# Phase 7.1 | Garment intelligence foundation

This phase covers four wardrobe categories. It leaves outfit recommendations, the Studio layout, avatar and fitting geometry unchanged. The starting implementation is 873daa7 with documentation through ec07e66.

**Outcome**  ·  All 58 wardrobe previews remain available. Automated fitting passes rose from 226 to 229 of 312. Exact subtype recognition rose from 57 to 59 of 126, entirely from net gains on development examples. Broad recognition stayed at 98 of 133. Detailed recognition remains unsuitable for unattended styling.

## Existing system

The local Python worker extracts a foreground with existing alpha or U2NetP and a guided mask. ONNX CLIP ViT-B/32 embeds the original, isolated garment and padded crop. It ranks broad prompts separately from a small subtype vocabulary and a larger shared taxonomy. It also compares wearer, unsupported and multiple-item prompts. Geometry can refine the decision. Weighted CIELAB clusters and stripe analysis supply visual evidence. Next.js validates the response and Prisma stores it in SQLite alongside separate user fields. Studio fits immutable source layers using the existing four slots.

A review can mean an unsafe foreground, an ambiguous category or insufficient detail. A correct broad decision and an unknown subtype can coexist. A returned PNG is not evidence of visual approval. The Phase 6 implementation report records remaining visual defects.

### 7.1A · Freeze recognition metrics and separate review from missing detail

Re-scoring the Phase 6 structural snapshot reproduced every existing metric including the original confusion matrix. The 142 labelled examples include 133 supported, eight unsupported and one intentionally ambiguous input. Exact subtype and colour scores use only their labelled denominators, with abstentions counted as misses. Evaluation now records category totals, a subtype matrix, unknowns and split-specific metrics. The development subset is separate from the archived 35 held-out, 12 flat-lay and six retailer examples. Those 53 were previously evaluated in older phases. No model training is involved.

Of 62 recognition stops across all 312 records, 29 were category uncertainty, 26 wearer warnings, three unsupported objects, two multi-item warnings, one separate foreground and one crop. The other 24 stops were 20 surface checks, three landmark errors and one segmentation error. These are preserved as a baseline. Seven evaluator tests passed.

### 7.1B · Expose typed garment evidence and preserve corrections during cutout reanalysis

The shared taxonomy expands the four existing groups with bodysuits, button-down shirts, cargo trousers, corset, asymmetric and tiered dresses, outerwear hoodies and vests. Listing a subtype does not imply that every photo of it can be identified or fitted.

The API derives intelligence schema 7.1 from stored metadata, prediction, palette, attributes, manual flags and model version. No backfill or new table is required. Each non-null field carries its value, source and optional score. Sources distinguish user fields, imported or unmatched legacy values, image samples, model, geometry, combined decisions and role rules. A similarity or rank margin is not a probability. Original raw model scores remain available even after a correction.

Appearance covers primary and secondary colours, measured swatches, pattern, neckline, sleeves, straps, length, rise, silhouette, fit, material appearance, texture, closure and opening. Styling keeps optional layering roles, formality, style, occasions, seasons and warmth separate. A closed waistcoat may be a base or outer layer. An open cardigan can be a mid or outer layer. Unknowns stay null and category filters exclude irrelevant features. There is no automatic fibre composition claim.

In Garment Details, Reanalyse details and keep my edits reuses the stored mask, checks it against the cutout, retains the previous analysis and cannot opt into replacing manual fields. Full reprocessing remains separate. The server still checks wearer and unsupported warnings. Tests exercise saved user colours, reanalysis across an existing fit, inferred-only styling and null fields. 27 app tests and TypeScript passed.

### 7.1C · Corroborate close category decisions with construction and preserve wearer checks

The same three CLIP views supply independent broad and detail ranks. A close broad call can be reconsidered only with two agreeing category and subtype views plus structural evidence, such as a level waistband over a continuous widening skirt, or an opening, waist and connected dress skirt. This cannot override a wearer, unsupported object or multiple-foreground warning. Short-sleeve detail combines paired sleeve seams, torso and hem measurements with tee versus blouse and crop contrasts. Sparse texture, material appearance, closure, opening and rise prompts are separate from formality and warmth. Geometry-only attributes carry no invented similarity.

Adding labels inside a quantised text batch changed an unrelated foreground decision during development. The extension prompts now use a separate batch to preserve the original embeddings. Rechecked 89 development cases with identical wearer flags and no additional confident broad mistakes. Exact subtype rose from 28 to 30 of 73 on that subset. 36 targeted tests and TypeScript passed.

### 7.1D · Retain observed Lab swatches and group shade evidence before palette ranking

The worker weights opaque foreground samples and screens uniform border leaks. It now combines same-name clusters before the area cutoff and chooses a real pixel near the weighted median lightness to reduce shadow and highlight bias. Each new swatch stores name, family, observed sRGB hex, CIELAB (D65) and weighted proportion. The API accepts older swatches without Lab and validates new coordinates. The same-name grouping can hide differences between two dyes with the same display name. The unknown lighting of a single shot limits discrimination.

Reference checks cover black, chocolate, burgundy, navy, sage, olive, cream, white, beige, tan and grey. One cream example previously read ivory. A warm photograph labelled white still looks cream. Existing stripe, low opacity and mixed-foreground controls remain. 37 Python tests, 27 app tests and TypeScript passed.

### 7.1E · Track prior failures and high-margin errors across recognition snapshots

The private audit joins before and after records by ID, preserves the original reason and observation even on recovery, and fails on a lost case, a fitting regression or changed wearer flag. It rescores both snapshots with identical rules. The original wrongConfidentBroad count means any wrong category accepted without review, including unsupported examples. A second diagnostic counts wrong named outputs whose chosen label also leads the recorded ranking by at least twice the standard margin (0.032 category, 0.020 subtype). This does not alter decisions or establish calibrated confidence. Missing ranks and geometry overrides without a matching first rank do not qualify.

Eight focused tests passed. The [public holdout manifest](evaluation/phase-7-1-unseen.json) records source links, labels and verified content hashes for 28 previously unseen photos. No photographs, wardrobe IDs or private paths are included in the repository.

### 7.1F · Exclude stale attributes after a category correction

The effective view now excludes inferred attributes from a different category while retaining user corrections and measured colours. It suppresses strap suggestions when sleeve evidence conflicts. The worker also identifies the geometric source of a measured strap choice separately from its model similarity. These changes followed the scoring run and do not change predictions, fitting inputs, image processing or evaluation criteria. The final tests passed with 114 Python and 28 application checks, TypeScript, lint and a production build.

## Before and after

The 312 fitting records comprise 58 stored garments and 254 distinct photo inputs. Only 142 photo inputs have evaluation labels. The new catalogue recoveries are outside that labelled set. The independent 28-photo check below is separate from both denominators.

| Measure | Phase 6 | Phase 7.1 |
| --- | ---: | ---: |
| Correct category | 98/133 (73.7%) | 98/133 (73.7%) |
| Exact subtype | 57/126 (45.2%) | 59/126 (46.8%) |
| Primary colour | 17/21 (81.0%) | 18/21 (85.7%) |
| Pattern | 4/5 | 4/5 |
| Review or failed processing | 43/142 (30.3%) | 43/142 (30.3%) |
| No category proposed | 3/142 (2.1%) | 3/142 (2.1%) |
| Unknown subtype among accepted categories | 17/99 (17.2%) | 16/99 (16.2%) |
| Wrong accepted category | 1/99 | 1/99 |
| Wrong named subtype among labelled, named predictions | 23/80 | 21/80 |
| Wrong high-margin category | 0/11 | 0/11 |
| Wrong high-margin subtype | 2/13 | 3/13 |
| Unsupported rejected and ambiguous reviewed | 8/8 and 1/1 | 8/8 and 1/1 |

| Expected | Correct category in both runs | Exact subtype before → after | Colour before → after | Reviews now |
| --- | ---: | ---: | ---: | ---: |
| Tops | 62/76 | 44 → 47 of 73 | 15 → 16 of 17 | 13 |
| Bottoms | 16/23 | 8 → 7 of 22 | No labels | 7 |
| Dresses | 8/13 | 2 → 2 of 10 | 0 → 0 of 1 | 5 |
| Outerwear | 12/21 | 3 → 3 of 21 | 2 → 2 of 3 | 9 |

| Split | Category in both runs | Exact subtype before → after | Reviews in both runs |
| --- | ---: | ---: | ---: |
| Development | 54/80 | 28 → 30 of 73 | 35/89 |
| Archived held-out | 26/35 | 19 → 20 of 35 | 8/35 |
| Additional flat lays | 12/12 | 7 → 6 of 12 | 0/12 |
| Retailer | 6/6 | 3 → 3 of 6 | 0/6 |

**The archived evaluation splits outside development have no net subtype improvement.** One more correct top was offset by a trousers prediction that became Cargo Trousers. It also accounts for the extra high-margin mismatch. The other two high-margin misses were specific leather and denim jacket labels against generic Jacket labels. The original exact-match criteria count these as errors. Broad accuracy did not improve. Colour misses were White → Cream, Sky Blue → Grey and a Brown dress with no swatch. The labelled sample is too small to establish reliability for all seven difficult colour pairs. Reference swatch tests are separate from photographic accuracy.

### Category confusion matrix

Rows are expected categories and columns are accepted predictions. Both runs produced the same counts. Review includes refused inputs and processing errors.

| Expected | Tops | Bottoms | Dresses | Outerwear | Review |
| --- | ---: | ---: | ---: | ---: | ---: |
| Tops | 62 | 0 | 0 | 1 | 13 |
| Bottoms | 0 | 16 | 0 | 0 | 7 |
| Dresses | 0 | 0 | 8 | 0 | 5 |
| Outerwear | 0 | 0 | 0 | 12 | 9 |
| Unsupported | 0 | 0 | 0 | 0 | 8 |
| Ambiguous | 0 | 0 | 0 | 0 | 1 |

### Subtype confusion matrix

The sparse matrix lists all nonzero cells for each row. The most frequent errors shifted from T-shirt → Blouse (seven down to four) toward Crop Top → T-shirt (four up to six). All seven labelled crop tops missed their exact subtype.

| Expected | Phase 7.1 predictions and counts |
| --- | --- |
| Blazer | Review × 1, Unknown × 2, Coat × 1 |
| Camisole | Camisole × 4, Review × 1 |
| Cardigan | Unknown × 1 |
| Coat | Coat × 3 |
| Crop Top | T-shirt × 6, Shirt × 1 |
| Jacket | Leather Jacket × 2, Coat × 2, Review × 3, Denim Jacket × 1 |
| Jeans | Unknown × 3, Jeans × 2 |
| Jumpsuit | Review × 1, Jumpsuit × 1 |
| Leggings | Review × 2, Unknown × 1 |
| Maxi Dress | Unknown × 1 |
| Midi Dress | Unknown × 1 |
| Mini Dress | Review × 2, Unknown × 1 |
| Romper | Mini Dress × 1, Review × 1 |
| Shirt | Button-Down Shirt × 1, Review × 3 |
| Shorts | Denim Shorts × 1, Unknown × 1 |
| Shrug | Review × 3 |
| Skirt | Review × 3, Unknown × 1, Skirt × 2 |
| Slip Dress | Slip Dress × 1 |
| Strapless Top | Strapless Top × 7, Review × 1 |
| Sweater | Sweater × 1, Review × 3 |
| Sweatshirt | Review × 3, Unknown × 1 |
| T-shirt | T-shirt × 28, Unknown × 1, Blouse × 4 |
| Tank Top | Tank Top × 7, Review × 1 |
| Trousers | Trousers × 3, Review × 1, Unknown × 1, Cargo Trousers × 1 |
| Vest | Review × 2 |

## Fitting regression and failure review

Fresh processing of the 254 photo inputs plus rendering the 58 saved records produced **229/312 automated passes**, up from 226. All 226 previous passes still passed with identical preview hashes. There were no missing or additional IDs and no changes to wearer flags. The 55 flagged photo inputs remain blocked at recognition or surface extraction. The mesh, landmark, body contamination and independent composition checks were left intact.

The final local production server returned HTTP 200 for Studio. All 58 stored records exposed schema 7.1 and returned ready fitting records with downloadable PNGs. Read-only checks found identical wardrobe rows and 232 unchanged image file hashes across the check. The restart backed up all 58 rows and required no migration. No bulk reanalysis was performed. The app parser also accepted all 281 returned analyses from the 254 plus 28 photo inputs. One segmentation failure produced no analysis.

**All 86 prior stops remain in the ledger.** Of the 62 original recognition stops, 59 still stop there. Category ambiguity fell from 29 to 26. The 26 wearer warnings, three unsupported objects, two multi-item warnings, separate foreground and crop remained. All 20 surface, three landmark and one segmentation failures remain. This leaves 83 automated stops.

- The 79 historical stops include 61 worn or multi-piece sources, five out-of-scope items, two partial crops, one contact sheet and ten isolated cases. None was promoted.
- Seven isolated cases still stop at recognition. These are the small tiered garment, cardigan, asymmetric strapless cut, small lace dress, flared skirt and two ruffled top views. The remaining three lack a reliable waistband or leg split, enough denim pixels or a visible sweatshirt arm seam.
- Of the seven additional catalogue stops, the tiered camisole still narrowly favours a dress. The bodycon and long-sleeve dresses still compete with tops. The ruched camisole is clipped on the right, with the second strap unavailable for landmarking. These four remain blocked.
- The lace maxi and satin midi now pass as skirts. Their waistbands and flaring panels support the close model decisions. The button-down now passes as a top through sleeve and torso evidence but is classified as Blouse. In the previews the lace tiers are visible, the satin midi reaches near the ankles and the shirt has a squared shoulder line and filled-in collar opening. These three automated recoveries have no visual approval.

## Performance and verification

The 254 fresh inputs had median processing time 0.90 s and 95th percentile 1.75 s on the local CPU during concurrent checks. Phase 6 reused most processed inputs, so it offers no comparable recognition timing. The independent evaluation with extra diagnostic views measured 3.19 s median, 5.45 s model loading and 905.5 MiB peak process working set. It is a separate workload. New prompts require extra text encoding at startup. The standard path still uses three image embeddings and derives the API view from stored evidence.

The final checks used Python unittest discovery under `cv_service/tests`, `npm test`, `tsc --noEmit`, ESLint excluding private evaluation outputs, and `npm run build`. Node emitted its existing module-type warning during tests. No checks failed.

## What changed by file

| Area | Responsibility |
| --- | --- |
| `lib/fitting/taxonomy.json` | Reuse the existing profile mappings for 58 top, 53 bottom, 23 dress or one-piece and 23 outerwear label entries. These include aliases. Hoodie placement depends on category. |
| `cv_service/labels.py`, `classification.py`, `category_support.py` | Extend prompt groups, keep the broad and fine rankings separate and check close decisions against garment construction. |
| `cv_service/pipeline.py`, `colour.py` | Record decision sources, reason codes, observed construction and foreground swatches. |
| `lib/studio/garment-intelligence.ts`, `wardrobe-contract.ts` | Define the typed response and merge overrides with available evidence. `schemaVersion` describes the view. `analysisVersion` identifies the actual worker that produced the stored analysis, which can be older or unknown. |
| `lib/wardrobe-server/vision-result.ts`, `repository.ts`, `processing.ts` | Validate incoming data, project existing rows and protect manual names and classifications. A manually resolved category cannot clear a warning about a person, crop, multiple items or unsupported object. |
| `components/studio/GarmentDetails.tsx`, `lib/studio/wardrobe-client.ts` | Expose cutout-only reanalysis through the existing process route. A new analysis can change fitting hints or trigger review. Styling fields stay outside the fitting key. |
| `cv_service/evaluation_metrics.py`, `recognition_audit.py` | Count abstentions, category and subtype confusions, score margins, missing IDs, wearer changes and recoveries. |
| `cv_service/tests/test_intelligence.py`, `tests/wardrobe.test.mjs`, `tests/wardrobe-scenario.mjs` | Exercise measurement, colour families, structural counterexamples, evidence sources, user corrections and fitting cache reuse. |

## Independent catalogue check

The [public catalogue](https://huggingface.co/datasets/mecha2019/fashion-product-images-small/viewer) provided 28 new product photos. The frozen sample uses the first matching records from training-split catalogue rows starting at offset 5000, with quotas of five shirts, five T-shirts, five jeans, two skirts, eight dresses and three jackets. This is a catalogue split name. No photos were used for model training. The inputs were checked against the archived photos by content hash and reduced RGB thumbnails. No threshold or prompt was tuned on these predictions. New photos from a familiar catalogue family do not establish performance on a new retail source.

| Expected | Broad correct | Exact subtype | Sent to review |
| --- | ---: | ---: | ---: |
| Tops | 5/10 | 4/10 | 5 |
| Bottoms | 2/7 | 0/7 | 5 |
| Dresses | 6/8 | Unlabelled | 1 |
| Outerwear | 3/3 | 0/3 | 0 |
| Total | 16/28 (57.1%) | 4/20 (20%) | 11/28 (39.3%) |

All 28 had a proposed category. Four of 17 accepted decisions lacked a subtype. One dress was accepted as a top. The three wrong named subtypes among seven named, labelled predictions were a T-shirt called a blouse and two jackets called outerwear hoodies. The high-margin subset had zero errors in three categories and one in two subtypes. No colour labels were available. Seventeen photos triggered a wearer flag, including 11 with a category accepted for recognition. Fitting checks the foreground separately. This distinction matters when interpreting category accuracy on worn products.

## How to reproduce

Use the existing Python environment, verified local model files and a fresh output directory. The structural snapshot, wardrobe, historic source collections, private labels and review notes remain local. Processing reuse must stay off when measuring recognition.

```powershell
python -m cv_service.fitting.evaluate .millicent-data/phase7-1/after --discover --baseline .millicent-data/phase6/structural --photos assets/millicents-closet-assets/Millicents_Fitting_Test_Assets --fail-on-regression
python -m cv_service.recognition_audit .millicent-data/phase6/structural .millicent-data/phase7-1/after --observations .millicent-data/phase6/observations.json
python -m cv_service.evaluate .millicent-data/phase7-1/blind/labels.json --output .millicent-data/phase7-1/unseen --metrics-only
```

For the last command, copy the public manifest to `blind/labels.json` under the indicated local directory. Each source photo belongs next to the manifest under its listed filename. Verify each SHA-256 before scoring. A missing or changed source makes a rerun non-equivalent. Only image bytes enter recognition. The original unseen run predated the extra margin counters, which were subsequently computed over its saved rows.

The local `after/recognition-audit.json` includes the full before and after metrics, sparse subtype matrices and the per-ID `priorStops` ledger. `after/index.html` shows the corresponding images. `comparison.json` tracks rendered changes. The public scores in this report are aggregates.

## Next checkpoint

The current model is useful for provisional categories. Its detailed predictions are too unreliable to drive automatic styling. At 224 pixels, straps, closures and seams can occupy very few model patches. The three views share one encoder and correlated errors. On worn photos, coarse segmentation can retain the person. Even a correct label cannot provide missing garment pixels.

Benchmark a separate local garment parser on worn shots and a higher-resolution fashion encoder for ambiguous isolated garments. Run candidates offline first, behind the existing worker interface, with per-field abstention and no writes to the wardrobe. The [earlier model comparison](garment-recognition-chunk-3c.md) found that FashionCLIP and FashionSigLIP scores did not transfer cleanly to the current thresholds. Calibrate each candidate on development data only, freeze the thresholds and evaluate once on fresh, source-separated product groups with both flat and worn views. Include annotated difficult colour pairs and fine subtypes. Track false wearer releases, wrong accepted labels, memory, CPU latency and the entire fitting comparison before adoption.

This approach may recover detail and cleaner masks. Occluded seams and uncertain materials will still need abstention. Local inference keeps wardrobe photos on the device and avoids per-photo charges. Costs include annotation, model storage, CPU time, memory and licence review. Measure those before selecting weights. A hosted alternative would require explicit approval, image transfer and retention rules, and a per-image budget. No new weights, service, paid dependency or recommendation feature was introduced.
