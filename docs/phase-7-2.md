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
