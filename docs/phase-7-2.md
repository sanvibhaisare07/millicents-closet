# Phase 7.2 | Advanced garment recognition

Starting point `540216f`. The object of this phase is to improve what the wardrobe can identify from a photograph while preserving the existing avatar, independent layers and fitting safeguards.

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

The warm white training-split miss resembled cream in the median swatch. The updated foreground analysis checks for sustained brighter low-chroma folds in that same cluster, with a minimum share of all foreground mass. Isolated glare and separate white stripes are insufficient. Duplicate shade names are recombined. Yellow-green hue now has greater weight relative to lightness in moderate shadow. All 16 development colours matched. Tests cover the six dark and green references at 80%, 100% and 110% brightness plus separate highlights and blocking. Existing dark thresholds survived those controls unchanged. Very dark exposures still destroy useful chroma. Synthetic swatches cannot demonstrate real-photo accuracy.

### 7.2D · Measure category and detail reliability on separate evaluation splits

A separate offline report groups accepted predictions by agreement with the product encoder. Margins below 0.01, from 0.01 to below 0.03, and at least 0.03 form three groups. Other decisions include differing or more specific construction labels. Development accuracy in each group is smoothed with one success and one error. For each evaluation split the expected calibration error is the count-weighted absolute gap between these estimated and observed accuracies. Reviews are counted as misses in accuracy but excluded from calibration. Unknown details do not get a subtype probability. Small groups make these estimates unstable.

### 7.2E · Route crowded racks and laundry piles to single-item review

The [scene probes](evaluation/phase-7-2-scenes.json) are seven additional public Pexels photographs with manually checked usability labels. These became development cases for a separate scene check and are excluded from the catalogue metrics. The original policy reviewed only two of six unsuitable scenes. Comparing rack and pile evidence against a single product raised that to five of six. The [white hanging shirt](https://www.pexels.com/photo/white-shirt-on-hanger-on-branch-22441295/) still returned Tops, Shirt and White. The [crumpled laundry](https://www.pexels.com/photo/crumpled-clothes-lying-on-the-floor-8453664/) and [crowded rack](https://www.pexels.com/photo/jackets-on-hangers-11585383/) now go to review. A [cropped shirt held by hand](https://www.pexels.com/photo/minimalist-white-shirt-hanging-on-hanger-28576622/) was still accepted with an incorrect grey swatch. A single cropped collar is hard to distinguish from a clean product shot using global embeddings. The extra contrast uses the existing image embedding. It triggered on none of the 254 archived inputs or 66 catalogue photos when rescored.

### 7.2F · Keep product length estimates separate from automatic dress fitting

The first comparison showed six previously working dress previews with changed pixels. In particular a midi dress was called maxi. The server and evaluator now use the same routing helper to keep automatic dress fitting when a product-only label supplied the scale. A manual category or subtype still takes precedence. Recognition scores keep the original guesses including errors. All six changed cases were independently rendered again and matched their Phase 7.1 preview hashes. The renderer and cache version did not change.

### 7.2G · Fill missing appearance evidence independently of fitting inputs

The original attribute thresholds left most appearance fields empty. The worker now ranks each field against alternatives and an unknown option using the product embedding. A winning similarity of at least 0.04 and a gap of at least 0.012 are required. The field is withheld for a wearer, category disagreement, inapplicable category or review. Contradictory sleeve estimates are discarded. Development checks showed that product framing biased the length prompts toward Cropped, including ordinary tees. That suggestion requires independent evidence from the earlier recognition stage.

The product evidence lives in the prediction and fills missing fields in the existing intelligence view. Manual edits, geometry and earlier measurements have priority. This information never enters the mesh hints. The final product pass verified identical category and detail ranks and gaps across all successful inputs. Of 327 photographs including scene checks, one had no segmentation result. The app accepted all 326 assembled payloads. 184 had at least one additional estimate before applying overrides. Coverage included 118 sleeve lengths, 105 patterns, 93 sleeve constructions, 78 necklines, 45 strap configurations, 36 silhouettes, 15 fits, 14 outerwear closures and nine garment lengths. These are counts of candidates, not measures of correctness. On its own the final encoder measured 0.23 s median per image, 443 MiB peak process memory and 13.2 s cold load under concurrent work.
