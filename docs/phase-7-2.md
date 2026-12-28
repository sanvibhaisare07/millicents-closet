# Phase 7.2 | Advanced garment recognition

Starting point `540216f`. The object of this phase is to improve what the wardrobe can identify from a photograph while preserving the existing avatar, independent layers and fitting safeguards.

**Result**  ·  Broad recognition reached 94.7% and primary colour reached 90.5% on the original labels. Exact subtypes reached 69.8%, short of the 75% goal. The 38 new catalogue photos scored 89.5% broad and 87.1% on labelled details. All 58 saved previews are available. The comparison retained the 229 previous successes pixel for pixel and added five more.

## Implementation checkpoints

### 7.2A · Benchmark three local product encoders and freeze the expanded holdout

The original three-view CLIP pipeline can reject a usable product label when the cutout includes a wearer. Small details compete with the rest of the outfit, and the previous shared CLIP thresholds rejected many predictions from other encoders. A new offline comparison uses the same one-photo prompts with each encoder's own preprocessing. It ranks categories with both category and strongest child evidence, then ranks details within a category.

| Quantized CPU model | Raw broad | Raw exact | Median image | Load | Peak process |
| --- | ---: | ---: | ---: | ---: | ---: |
| CLIP ViT-B/32 | 70/80 | 29/73 | 41 ms | 3.04 s | 292 MiB |
| [FashionCLIP](https://huggingface.co/ff13/fashion-clip) | 72/80 | 30/73 | 42 ms | 3.14 s | 291 MiB |
| [Marqo FashionSigLIP](https://huggingface.co/Marqo/marqo-fashionSigLIP) | 78/80 | 45/73 | 252 ms | 8.43 s | 431 MiB |

These are development rankings before rejection, using the same 80 supported and 73 detailed examples. Timings include contention from other local work. The compact fashion transformer was the most accurate candidate, particularly on worn products. Its strong bias towards Crop Top on ordinary tees argues against replacing the existing structural pipeline. No standalone fixed-class model was deployed. The previously reviewed five-class parser omits important categories. The fashion-specific zero-shot model can share the existing four categories and abstain at subtype level.

The [new manifest](evaluation/phase-7-2-unseen.json) freezes 38 additional images from [public catalogue rows](https://huggingface.co/datasets/mecha2019/fashion-product-images-small/viewer) at offsets 7000–8199. These cover 11 tops, 12 bottoms, eight outerwear items and seven dresses. Content hashes and small RGB thumbnails were checked against previous photos. Source quotas and availability limit representativeness. All development decisions exclude the archived evaluation splits, earlier 28-photo set and fresh 38. No weights were trained. No private data was sent to a service.

### 7.2B · Combine verified FashionSigLIP product ranks with structural and wearer safeguards

The standard installer now verifies pinned SigLIP ONNX vision, text and tokenizer files alongside the original models. Inference never fetches files. An older installation with no product files continues to use the original encoder. Partial or altered files are refused. The local worker uses the verified cache. Product label vectors are encoded once and the second text session is released.

A second encoder reads the product photo with separate broad and subtype margins. An uncertain category needs a gap of 0.010 or 0.020 when reversing the first model. Detail needs its own 0.005 margin. Thresholds were chosen on development results. The combined decision retains established construction labels on clean cutouts, including asymmetric, halter, strapless, corset and off-shoulder shapes. There is no two-strap or two-sleeve requirement. Existing CLIP and geometry still supply optional appearance attributes. Layer roles remain rules over category, subtype and opening. A visible person blocks colour, cutout-based attributes and fitting even when the catalogue identity is reliable. The extra worn-versus-isolated contrast can add a wearer warning to old review cases. Unsupported, multiple-piece and clipped inputs retain review, as do worn cases too close to intimate apparel.

The app validates and stores both product gaps and the original ranking. A combined margin is relative evidence, never a probability. The worker recognition version changes independently of fitting. No migration, mass reanalysis, fitting version change or interface change is required.

### 7.2C · Distinguish warm white folds and preserve green hues in shadow

The warm white development miss resembled cream in the median swatch. The updated foreground analysis checks for sustained brighter low-chroma folds in that same cluster, with a minimum share of all foreground mass. Isolated glare and separate white stripes are insufficient. Duplicate shade names are recombined. Yellow-green hue now has greater weight relative to lightness in moderate shadow. All 16 development colours matched. Tests cover the six dark and green references at 80%, 100% and 110% brightness plus separate highlights and blocking. Existing dark thresholds survived those controls unchanged. Very dark exposures still destroy useful chroma. Synthetic swatches cannot demonstrate real-photo accuracy.

### 7.2D · Measure category and detail reliability on separate evaluation splits

A separate offline report groups accepted predictions by agreement with the product encoder. Margins below 0.01, from 0.01 to below 0.03, and at least 0.03 form three groups. Other decisions include differing or more specific construction labels. Development accuracy in each group is smoothed with one success and one error. For each evaluation split the expected calibration error is the count-weighted absolute gap between these estimated and observed accuracies. Reviews are counted as misses in accuracy but excluded from calibration. Unknown details do not get a subtype probability. Small groups make these estimates unstable.

### 7.2E · Route crowded racks and laundry piles to single-item review

The [scene probes](evaluation/phase-7-2-scenes.json) are seven additional public Pexels photographs with manually checked usability labels. These became development cases for a separate scene check and are excluded from the catalogue metrics. The original policy reviewed only two of six unsuitable scenes. Comparing rack and pile evidence against a single product raised that to five of six. The [white hanging shirt](https://www.pexels.com/photo/white-shirt-on-hanger-on-branch-22441295/) still returned Tops, Shirt and White. The [crumpled laundry](https://www.pexels.com/photo/crumpled-clothes-lying-on-the-floor-8453664/) and [crowded rack](https://www.pexels.com/photo/jackets-on-hangers-11585383/) now go to review. A [cropped shirt held by hand](https://www.pexels.com/photo/minimalist-white-shirt-hanging-on-hanger-28576622/) was still accepted with an incorrect grey swatch. A single cropped collar is hard to distinguish from a clean product shot using global embeddings. The extra contrast uses the existing image embedding. It triggered on none of the 254 archived inputs or 66 catalogue photos when rescored.

### 7.2F · Keep product length estimates separate from automatic dress fitting

The first comparison showed six previously working dress previews with changed pixels. In particular a midi dress was called maxi. The server and evaluator now use the same routing helper to keep automatic dress fitting when a product-only label supplied the scale. A manual category or subtype still takes precedence. Recognition scores keep the original guesses including errors. All six changed cases were independently rendered again and matched their Phase 7.1 preview hashes. The renderer and cache version did not change.

### 7.2G · Fill missing appearance evidence independently of fitting inputs

The original attribute thresholds left most appearance fields empty. The worker now ranks each field against alternatives and an unknown option using the product embedding. A winning similarity of at least 0.04 and a gap of at least 0.012 are required. The field is withheld for a wearer, category disagreement, inapplicable category or review. Contradictory sleeve estimates are discarded. Development checks showed that product framing biased the length prompts toward Cropped, including ordinary tees. That suggestion requires independent evidence from the earlier recognition stage.

The product evidence lives in the prediction and fills missing fields in the existing intelligence view. Manual edits, geometry and earlier measurements have priority. This information never enters the mesh hints. The final product pass verified identical category and detail ranks and gaps across all successful inputs. Of 327 photographs including scene checks, one had no segmentation result. The app accepted all 326 assembled payloads. 184 had at least one additional estimate before applying overrides. Coverage included 118 sleeve lengths, 105 patterns, 93 sleeve constructions, 78 necklines, 45 strap configurations, 36 silhouettes, 15 fits, 14 outerwear closures and nine garment lengths. These are counts of candidates, not measures of correctness. On its own the final encoder measured 0.23 s median per image, 443 MiB peak process memory and 13.2 s cold load under concurrent work.

## Recognition results

The archived 142 labels include 133 supported images, eight unsupported and one deliberately ambiguous scene. Supported categories, exact subtypes and colours use the original denominators. Abstentions still count as misses. Exact scoring penalizes a more specific answer such as Denim Jacket when the reference only says Jacket. The combined catalogue sample is a separate measurement on 66 photos. Its dresses have no subtype labels. No results were removed from the denominators.

| Metric | Phase 7.1 | Phase 7.2 | Goal |
| --- | ---: | ---: | ---: |
| Archived broad | 98/133 (73.7%) | 126/133 (94.7%) | 90% |
| Archived exact | 59/126 (46.8%) | 88/126 (69.8%) | 75% |
| Primary colour | 18/21 (85.7%) | 19/21 (90.5%) | 90% |
| Original catalogue broad | 16/28 (57.1%) | 26/28 (92.9%) | 85% |
| Original catalogue exact | 4/20 (20.0%) | 16/20 (80.0%) | 65% |
| Fresh catalogue broad | 19/38 (50.0%) | 34/38 (89.5%) | 85% |
| Fresh catalogue exact | 8/31 (25.8%) | 27/31 (87.1%) | 65% |
| Combined catalogue broad | 35/66 (53.0%) | 60/66 (90.9%) | 85% |
| Combined catalogue exact | 12/51 (23.5%) | 43/51 (84.3%) | 65% |

The 38 additional photos are the new holdout. The earlier 28 were seen during Phase 7.1 evaluation. The same legacy worker was run on the new 38 before the hybrid was enabled. All 66 are from the same catalogue family, which limits generalisation. The four original archive splits give a second perspective.

| Split | Broad before → after | Exact before → after | Reviews before → after |
| --- | ---: | ---: | ---: |
| Development | 54 → 75 of 80 | 30 → 51 of 73 | 35 → 14 of 89 |
| Archived held-out | 26 → 33 of 35 | 20 → 26 of 35 | 8 → 1 of 35 |
| Additional flat lays | 12 → 12 of 12 | 6 → 6 of 12 | 0 → 0 of 12 |
| Retailer | 6 → 6 of 6 | 3 → 5 of 6 | 0 → 0 of 6 |

| Expected | Archived broad before → after | Archived subtype before → after | Catalogue broad before → after | Catalogue subtype before → after |
| --- | ---: | ---: | ---: | ---: |
| Tops | 62 → 72 of 76 | 47 → 54 of 73 | 11 → 19 of 21 | 9 → 17 of 21 |
| Bottoms | 16 → 22 of 23 | 7 → 15 of 22 | 6 → 18 of 19 | 2 → 16 of 19 |
| Dresses | 8 → 12 of 13 | 2 → 8 of 10 | 9 → 12 of 15 | Unlabelled |
| Outerwear | 12 → 20 of 21 | 3 → 11 of 21 | 9 → 11 of 11 | 1 → 10 of 11 |

Colour successes were 17/17 tops, 2/3 outerwear and 0/1 dresses. No bottoms were colour-labelled. A very pale blue garment read grey. The brown dress image retained a wearer warning, so the worker withheld the swatch. Pattern remained 4/5 on the original labels. These tiny samples give little evidence about untested lighting.

### Broad confusion matrices

Each cell gives archived / combined catalogue counts. Rows are expected categories. The unsupported and ambiguous cases belong to the archive only.

| Expected | Tops | Bottoms | Dresses | Outerwear | Review |
| --- | ---: | ---: | ---: | ---: | ---: |
| Tops | 72 / 19 | 0 / 0 | 0 / 0 | 1 / 2 | 3 / 0 |
| Bottoms | 0 / 0 | 22 / 18 | 0 / 0 | 0 / 0 | 1 / 1 |
| Dresses | 0 / 1 | 0 / 0 | 12 / 12 | 0 / 0 | 1 / 2 |
| Outerwear | 0 / 0 | 0 / 0 | 0 / 0 | 20 / 11 | 1 / 0 |
| Unsupported | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 8 / 0 |
| Ambiguous | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 1 / 0 |

### Exact subtype confusion matrices

Each row lists all nonzero predictions. The largest recurring mistake was calling a crop top a T-shirt. All seven archived crop tops missed. Ordinary tees, loose tees and cropped tees can share the same outline when photographed without a scale reference. Outerwear remains difficult, with further errors between jackets, blazers, coats and sweatshirts.

| Expected | Archive | Combined catalogue |
| --- | --- | --- |
| Blazer | Blazer × 2, Unknown × 1, Coat × 1 | — |
| Camisole | Camisole × 5 | Camisole × 1 |
| Cardigan | Cardigan × 1 | — |
| Coat | Coat × 3 | — |
| Crop Top | T-shirt × 6, Shirt × 1 | — |
| Jacket | Leather Jacket × 2, Coat × 2, Review × 1, Jacket × 1, Blazer × 1, Denim Jacket × 1 | Jacket × 10, Outerwear Hoodie × 1 |
| Jeans | Jeans × 4, Leggings × 1 | Unknown × 1, Jeans × 7 |
| Jumpsuit | Unknown × 1, Jumpsuit × 1 | — |
| Leggings | Leggings × 2, Unknown × 1 | Leggings × 2 |
| Maxi Dress | Maxi Dress × 1 | — |
| Midi Dress | Maxi Dress × 1 | — |
| Mini Dress | Mini Dress × 3 | — |
| Romper | Romper × 2 | — |
| Shirt | Button-Down Shirt × 1, Shirt × 3 | Shirt × 8 |
| Shorts | Denim Shorts × 1, Shorts × 1 | Shorts × 1, Trousers × 1 |
| Shrug | Shrug × 2, Unknown × 1 | — |
| Skirt | Skirt × 5, Review × 1 | Skirt × 3, Review × 1 |
| Slip Dress | Slip Dress × 1 | — |
| Strapless Top | Strapless Top × 7, Review × 1 | — |
| Sweater | Sweater × 2, Shirt × 1, Blouse × 1 | Sweater × 2 |
| Sweatshirt | Review × 2, Sweatshirt × 1, Unknown × 1 | Coat × 1, Jacket × 1 |
| T-shirt | T-shirt × 28, Shirt × 1, Blouse × 4 | T-shirt × 6, Shirt × 1, Sweater × 1 |
| Tank Top | Tank Top × 8 | — |
| Trousers | Trousers × 3, Jeans × 2, Cargo Trousers × 1 | Trousers × 3 |
| Vest | Vest × 2 | — |

### Confidence and abstention

Reviews fell from 43 to 15 of 142 in the archive and 28 to three of 66 on the catalogue. Three archived inputs had no proposed category. Seven of 127 accepted archived decisions and two of 63 catalogue decisions lacked a subtype. Accepted category errors stayed at one in the archive and three on the catalogue. Wrong named archive subtypes increased from 21/80 to 28/116 as coverage increased. Their error rate fell from 26.3% to 24.1%. On the catalogue they fell from 10/22 to 6/49. The original CLIP high-margin diagnostic had zero category errors among 11 matching ranks and four errors among 16 subtype ranks. That diagnostic uses CLIP scores only.

| Offline calibration group | Accepted categories | Broad error gap | Named details | Subtype error gap |
| --- | ---: | ---: | ---: | ---: |
| Archived excluding development | 52 | 3.4 pp | 49 | 13.2 pp |
| Earlier catalogue | 27 | 4.4 pp | 18 | 18.0 pp |
| Fresh catalogue | 36 | 6.5 pp | 31 | 16.8 pp |
| Combined catalogue | 63 | 5.6 pp | 49 | 17.3 pp |

The table reports expected calibration error in percentage points. Among agreeing catalogue decisions with product gaps of at least 0.03, 45/45 categories and 29/30 named subtypes were correct. Only one of five named subtype decisions in the other group was correct. These differences support preserving unknown fields. The group estimates are too coarse for displaying probabilities to users.

## Fitting, preservation and limitations

The first pass processed 254 distinct source photographs from scratch and rendered those results plus the 58 saved records in a private output directory. The second pass rerendered all records using the frozen recognition data with the corrected dress routing. Both snapshots were compared by ID to the 7.1 baseline. The later scene contrast and optional attribute pass were also run on the original inputs. The extra scene test did not trigger anywhere in either main set. The independent feature bank leaves product rankings, palette and physical fitting inputs unchanged.

| Outcome | Phase 7.1 | Phase 7.2 |
| --- | ---: | ---: |
| Automated passes | 229 | 234 |
| Recognition review | 59 | 21 |
| Unsafe or unusable surface | 20 | 52 |
| Landmark failure | 3 | 2 |
| Geometry failure | 0 | 2 |
| Segmentation failure | 1 | 1 |

All 229 previously successful previews retained their pixel hashes. Five additional inputs passed. I inspected those previews. The pale blazer opens much lower than the original and the small dark dress and pink skirt are blurry. The tiered camisole now retains both straps. The black long-sleeve dress renders with its square neckline, though the base layer peeks through. These five previews still warrant visual review. The 78 remaining stops are recorded by ID in the local audit. Thirty-two cases moved from recognition review to surface checks. A label for a worn garment does not make it safe to drape the person on the avatar. No previous wearer flag was removed. Five additional cases acquired a warning. The earlier 5.2 collar-verification exception for one stored tank remains unchanged. None of the 61 previously reviewed worn or multi-piece historical scenes rendered.

The two white off-shoulder views that reached the geometry check exceeded the body region. A clipped ruched camisole still lacks a second intact strap. The other landmark issue concerns an occluded sweatshirt sleeve. A black bodycon dress remains ambiguous. None of those safeguards were relaxed.

Catalogue successes include partial-open and zipped jackets. Photograph 18524 shows a visible person but the flag was absent. A cropped product photo can still fool the surface check. Some closed jacket views have no trustworthy closure estimate. The local examples include dark and patterned corsets, thin straps, pale garments, a high-neck halter, a one-shoulder top and off-shoulder cuts. The lace bustier was labelled Camisole and a puffer was called Coat. One asymmetric dress received a generic length label. Construction and fit estimates have little independent ground truth. A preview pass establishes technical availability only.

## Performance and reproduction

The full CPU pipeline had 1.13 s median and 2.21 s 95th percentile per archived photo before rendering, including concurrent local work. The 7.1 median was 0.90 s on a separate run. The 66-photo diagnostic run adds two CLIP views and measured 3.29 s median, 14.11 s load time and 1,034 MiB peak working set. This run preceded the extra context and feature prompts. The two additional quantized ONNX files occupy about 205 MB combined plus the tokenizer. The earlier candidate trials ran in separate processes. The final feature pass reuses one SigLIP image embedding and does additional text work at startup. Timing comparisons are indicative.

The [Marqo model card](https://huggingface.co/Marqo/marqo-fashionSigLIP) lists Apache 2.0 and the [FashionCLIP export](https://huggingface.co/ff13/fashion-clip) lists MIT. Deployment uses the pinned Marqo revision `c56244cc94f92419e8369fa71efdaf403b124ce8` with SHA-256 verification. No new package, cloud inference or paid service is required.

Use the project virtual environment and fresh ignored output directories. Private wardrobe data, cached images, pinned weights, past results and historic labels stay outside Git. The source-linked manifests contain no image bytes. Resolve photos beside their manifests and verify hashes before scoring. Where the same source file has multiple aliases, the fitting evaluator counts the photo once.

```powershell
python -m cv_service.download_models
python -m cv_service.benchmark_products .millicent-data/vision-models/fashion-siglip .millicent-data/chunk3c/manifest.json .millicent-data/phase7-2/benchmark.json --siglip
python -m cv_service.fitting.evaluate .millicent-data/phase7-2/replay --discover --baseline .millicent-data/phase7-1/after --photos assets/millicents-closet-assets/Millicents_Fitting_Test_Assets --fail-on-regression
python -m cv_service.evaluate .millicent-data/phase7-2/holdout.json --output .millicent-data/phase7-2/catalogue-replay --metrics-only
python -m cv_service.product_calibration .millicent-data/phase7-2/replay .millicent-data/phase7-2/catalogue-replay
```

For the other candidates substitute the base model folder or the earlier local FashionCLIP export and omit `--siglip`. The private holdout list combines [the prior 28](evaluation/phase-7-1-unseen.json) followed by [the new 38](evaluation/phase-7-2-unseen.json) with paths relative to the combined list. Keep the split names intact. The scene cases are separate. The baseline on the added photos used 7.1 before the product encoder was enabled. No classifier reads labels or filenames as evidence.

## Next technical step

Prioritize garment-specific segmentation and partial-body detection on difficult real scenes. Collect corrected crop lengths and outerwear subtype labels with product families separated across splits. Recalibrate detail margins on that development data and use a new source for the next independent evaluation. The current catalogue sample cannot establish performance on an ordinary home wardrobe. This phase stops at recognition.

## Files and checkpoint history

| Checkpoint | Files and purpose |
| --- | --- |
| 7.2A · `969d03f` | `cv_service/benchmark_products.py`, `fashion.py`, `tests/test_products.py` and `docs/evaluation/phase-7-2-unseen.json` provide the model comparison and frozen catalogue list. |
| 7.2B · `41e9bbe` | `cv_service/config.py`, `download_models.py`, `fashion.py` and `pipeline.py` verify model files and combine predictions. `lib/studio/wardrobe-contract.ts`, `garment-intelligence.ts` and `lib/wardrobe-server/vision-result.ts` validate evidence and expose values through schema 7.1. |
| 7.2C · `13af66f` | `cv_service/colour.py` and `pipeline.py` refine measured swatches and identify the colour policy. |
| 7.2D · `92a428b` | `cv_service/fitting/regression.py` and `cv_service/product_calibration.py` share the label join and compute calibration. |
| 7.2E · `236724c` | The worker and `docs/evaluation/phase-7-2-scenes.json` add clutter checks and examples. |
| 7.2F · `25c10c9` | `lib/fitting/contract.ts`, `lib/wardrobe-server/fitting.ts` and `cv_service/fitting/evaluate.py` share routing for provisionally labelled dresses. |
| 7.2G · `5d59f78` | The worker and wardrobe contract supply independent appearance estimates. `cv_service/tests/test_products.py` and `tests/wardrobe.test.mjs` cover safe abstention, corrections, measurements and fitting isolation across checkpoints. |
| 7.2H | `AGENTS.md` records the ongoing commit workflow. This report records the tests and measurements. The local commit log supplies the report commit ID. |

Verification covered 125 Python tests, 31 application tests, TypeScript, ESLint excluding the private evaluation folder, the production build and live preview reads. Node emitted the existing warning about module type. The local startup script timed out while the worker loaded the additional model. A subsequent health check confirmed that the worker was ready and enabled. A verified backup preceded the restart. No migration ran. Studio served all 58 records and 58 ready PNG previews. Read-only checks confirmed unchanged garment rows and 232 identical stored file hashes. No bulk refresh ran. To update a specific saved garment, use **Reanalyse details and keep my edits**. No checkpoint was pushed.
