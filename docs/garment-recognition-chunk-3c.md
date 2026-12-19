# Chunk 3C garment recognition report

The live wardrobe now places the three reported items under Tops as **Black Tank Top**, **Chocolate Tank Top**, and **Ivory Striped Tank Top**. The broader test improved from 59 to 63 correct categories out of 115 supported images, and from 21 to 25 correct subtypes out of 108 labeled examples. The 95% category and 85% subtype targets remain open. On the main set, Tops and Outerwear improved, Dresses held steady, and Bottoms regressed by one.

## What caused the failures

| Case | Previous result | Updated result | Diagnosis |
| --- | --- | --- | --- |
| Plain black tank | Garment to review | Black Tank Top | One small lead for a wearer prompt on the padded crop blocked the garment despite agreement on Tops. The worker now checks wearer context and visible body cues across views. |
| Dark brown tank with lace trim | Black Tank Top | Chocolate Tank Top | The sampled foreground color was already `#452F27`. The color naming code treated dark warm pigment as black. The trim remains below the threshold for automatic naming. |
| Ivory striped tank | Garment to review | Ivory Striped Tank Top | An unsupported-object prompt ranked near the coarse prediction and overruled it on a single view. The updated policy checks agreement across views and detects repeating stripes in the foreground. Ivory and Chocolate are retained in the palette. |

## Recognition audit and design

Next.js validates the upload, persists it to the original store, and records a durable job in SQLite. A loopback Python worker claims the job and decodes the image with its orientation applied. U²-Net-p ONNX produces an alpha mask with guided refinement. The worker composites the transparent foreground against neutral RGB for classification, while the stored cutout retains its original transparency. The original, full cutout and padded crop are resized with preserved aspect ratio for the model’s 224-pixel image input. The original keeps information a mask can remove. The cropped views devote more of the input to the garment, though thin straps, lace and small details can still disappear at that size.

The worker loads the pinned quantized CLIP ViT-B/32 image and text ONNX weights and matching tokenizer after verifying the model file checksums. It encodes image views and textual labels locally with the ONNX Runtime CPU provider. The values stored in the prediction are embedding similarities. They are uncalibrated and should not be read as probabilities. If model loading or inference fails, the job reports a processing failure. [Pinned model files](https://huggingface.co/Xenova/clip-vit-base-patch32/tree/d15189d7028b43f1d3e65039190477f6af591c2a)

Broad voting and rejection use evidence from different views. Subtype and structural attributes have their own checks and may stay blank when evidence is weak. Foreground-weighted Lab color clustering preserves dark chromatic colors. Pattern recognition also checks for repeated bands inside the mask. Names combine supported metadata and fall back to a broad label when subtype or optional attributes are uncertain. The worker sends photos and validated predictions back to the app for storage. Manual overrides remain preferred in the wardrobe. No external inference service receives photos.

The preprocessing comparison measured raw top-ranked category on the same 115 supported cases. The original scored 106/115, the full neutral cutout 101/115, the padded crop 103/115, a tighter neutral foreground crop 100/115, and a darker neutral crop 104/115. These counts precede rejection. Production keeps the first three views to retain scene context while checking whether the foreground supports it.

## Data and scoring

The frozen main set has 124 images. It includes three wardrobe uploads, ten Studio reference crops, 39 supplied synthetic crops and 72 public catalogue images across the four categories, with eight unsupported cases and one ambiguous scene among the 124. The main held-out split consists of 35 supported images, unevenly distributed across categories and correlated with source. The additional held-out set contains twelve supplied flat lays with unverified provenance and six publicly listed H&M product front photos, concentrating on bottoms, dress lengths and outerwear. It has few examples per subtype. The unsupported and ambiguous cases belong to the development split, and color and pattern have explicit expected labels for only 21 and five images respectively. This mix does not estimate performance on a representative wardrobe. [Public catalogue dataset](https://huggingface.co/datasets/ashraq/fashion-product-images-small)

Broad and subtype accuracy count every eligible example in the denominator, including cases sent to review. An incorrect confident category is an accepted wrong broad label. The review bucket includes abstentions and processing errors. Expected labels and splits are read from the evaluation manifest and are excluded from model inputs.

| Metric | Baseline | Updated |
| --- | ---: | ---: |
| Main broad category | 59/115 (51.3%) | 63/115 (54.8%) |
| Main exact subtype | 21/108 (19.4%) | 25/108 (23.1%) |
| Correct labeled primary color | 15/21 | 17/21 |
| Correct labeled pattern | 3/5 | 4/5 |
| Requiring review or processing error | 65/124 (52.4%) | 60/124 (48.4%) |
| Incorrect confident broad category | 0 | 1 |
| Unsupported correctly withheld | 8/8 | 8/8 |
| Known ambiguous image correctly withheld | 1/1 | 1/1 |
| Main held-out broad category | 18/35 | 20/35 |
| Main held-out exact subtype | 7/35 | 9/35 |
| Additional held-out broad category | 17/18 | 17/18 |
| Additional held-out exact subtype | 11/18 | 11/18 |

On the additional held-out set, the six retailer photos improved from 5/6 to 6/6 at broad category and from 2/6 to 3/6 at subtype. The supplied flat lays went from 12/12 to 11/12 at broad category and from 9/12 to 8/12 at subtype. The model correctly recognized examples of camisoles, trousers, a denim jacket and coats. It still withheld some clear jeans, called a pair of denim shorts jeans, left the subtype blank for the two retailer dresses, and accepted one catalogue sweatshirt as Outerwear. Separating a garment from the wearer was the largest remaining review reason on the main set, accounting for 33 supported cases, with another 19 marked as category-ambiguous.

### Main-set confusion matrix

Each cell records baseline → updated. Rows are expected categories and columns are accepted categories or review.

| Expected | Tops | Bottoms | Dresses | Outerwear | Review |
| --- | ---: | ---: | ---: | ---: | ---: |
| Tops | 49 → 53 | 0 → 0 | 0 → 0 | 0 → 1 | 27 → 22 |
| Bottoms | 0 → 0 | 3 → 2 | 0 → 0 | 0 → 0 | 11 → 12 |
| Dresses | 0 → 0 | 0 → 0 | 4 → 4 | 0 → 0 | 7 → 7 |
| Outerwear | 0 → 0 | 0 → 0 | 0 → 0 | 3 → 4 | 11 → 10 |
| Unsupported | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 | 8 → 8 |
| Ambiguous | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 | 1 → 1 |

## Alternative model evaluation

| Model or architecture | CPU evaluation and disposition |
| --- | --- |
| Pinned Xenova CLIP ViT-B/32, quantized ONNX | The previous recognizer accepted 59/115 correct categories and 21/108 correct subtypes. The revised policy with the same weights accepted 63/115 and 25/108. The tested deployment keeps these weights for the current checkpoint. |
| FashionCLIP, quantized ONNX export | Ran the same 124 photos on Windows CPU through the previous gate. Accepted 55/115 correct categories and 17/108 correct subtypes. Its raw original-view category ranking was right on 107/115, and it admitted 8/14 bottoms correctly compared with the previous CLIP gate's 3/14. The candidate benchmark skipped color and pattern. Mean 0.96 s per image, peak 828 MiB. [MIT model and ONNX files](https://huggingface.co/ff13/fashion-clip/tree/main/onnx) |
| Marqo FashionSigLIP, quantized ONNX fashion transformer | Ran the same 124 photos on Windows CPU. The raw original-view category ranking was right on 105/115. The score range differed enough that applying the CLIP gate sent every photo to review. This measures incompatibility with the existing gate. A separately calibrated SigLIP policy was outside the measured comparison. Mean 1.25 s per image, peak 946 MiB. [Apache-2.0 model and ONNX files](https://huggingface.co/Marqo/marqo-fashionSigLIP/tree/main/onnx) |
| Supervised garment segmentation and classification | Reviewed a DeepFashion2 checkpoint with five clothing classes. Its published classes omit dresses and outerwear, so it could not cover the wardrobe as a replacement. No Windows runtime or full-set accuracy measurement was made for this checkpoint. [Checkpoint and class list](https://huggingface.co/parrvv/Clothing-classification-segmentation) |
| Qwen2.5-VL 3B Instruct GGUF | Reviewed the downloadable multimodal model and vision projector as a possible local alternative. A Windows CPU runtime would need to accommodate both files and inference buffers. It was not run, so throughput, memory and accuracy for this workload are unmeasured. [Apache-2.0 model and GGUF files](https://huggingface.co/ggml-org/Qwen2.5-VL-3B-Instruct-GGUF) |

The current pipeline remains too unreliable for unattended recognition across the full wardrobe. A garment-instance detector or segmenter trained and licensed for the deployment would address the largest measured issue by localizing the clothing separately from the wearer. Pair it with a supervised category and subtype head trained on representative handheld, flat-lay and worn images. Calibrate acceptance on a separate validation split and measure both coverage and incorrect accepted categories on a new holdout. FashionCLIP is worth retaining as an embedding baseline for bottoms.

## Local performance and verification

The benchmark ran on Windows with an AMD Ryzen 7 7730U, 16 GB RAM and the CPU-only ONNX provider. The pinned production weights and tokenizer total about 153 MiB on disk. The baseline main run averaged 0.99 s per image and peaked at 822 MiB working set. The updated evaluation averaged 1.11 s and peaked at 824 MiB with two extra diagnostic views enabled. Those model-worker numbers exclude Next.js and browser memory. The separate 18-image run averaged 1.72 s before and 1.71 s after, peaking at 823 and 825 MiB. The sample mix and host contention affect these timings.

- 21 Python tests and 16 Node tests passed. TypeScript, ESLint with local benchmark scratch data excluded, and the production build passed.
- The migration preserved all five existing garment rows. Live reanalysis updated the three reported items and retained their prior predictions. All 20 stored photo variants and three fitted files matched their pre-run SHA-256 hashes. The two unrelated wardrobe entries also matched their previous records.
- The four implementation checkpoints are `e3defaa`, `4ecd18a`, `f4ccc45` and `5f7a939`.

## Repository and database changes

- Evaluation and tests include `cv_service/evaluate.py`, `cv_service/evaluation_metrics.py`, `cv_service/tests/test_pipeline.py` and `tests/wardrobe-scenario.mjs`.
- Recognition and worker changes are in `cv_service/classification.py`, `cv_service/labels.py`, `cv_service/colour.py`, `cv_service/pattern.py`, `cv_service/pipeline.py` and `cv_service/worker.py`.
- The reanalysis request and completion handlers are in `app/api/garments/[id]/process/route.ts` and `app/api/internal/vision/jobs/[id]/route.ts`. The metadata and job changes are in `lib/studio/wardrobe-contract.ts` and `lib/wardrobe-server/{fitting,processing,repository,vision-result}.ts`.
- `prisma/schema.prisma` and migration `20261218000200_recognition_reanalysis` add the previous prediction snapshot, the recognition-only job flag and the fitted asset stale flag. The database keeps stale fitted files and clears their active lease. An updated compatible fitting can then replace the stale file through the existing process.
- No runtime dependencies or production model weights were added or removed. Instructions are in `README.md`.

## Reanalyse an existing garment

With the app and vision worker running, list the wardrobe to find the garment ID. Queue recognition on the existing cutout with manual overrides preserved, then refresh the garment detail to compare `analysis` and `previousAnalysis` once the job leaves the pending or processing state.

```powershell
$base = 'http://127.0.0.1:3000/api/garments'
(Invoke-RestMethod $base).data | Select-Object id, name, processingStatus
$id = '<garment-id>'
Invoke-RestMethod "$base/$id/process" -Method Post -ContentType 'application/json' `
  -Body '{"recognitionOnly":true,"replaceManual":false}'
(Invoke-RestMethod "$base/$id").data |
  Select-Object name, category, processingStatus, analysis, previousAnalysis
```

Recognition-only processing requires a stored cutout and mask. To rebuild a missing or poor cutout, open the garment in Wardrobe and use **Reprocess photo**. Leave the replacement checkbox clear to preserve manual names and classifications.

To repeat the main evaluation from the repository, use the local image manifest with the evaluator below. The baseline uses the evaluator and application code at `e3defaa` with the same manifest and checked model files. Substitute `supplemental.json` to repeat the additional held-out comparison.

```powershell
& .\.venv\Scripts\python.exe -m cv_service.evaluate .millicent-data\chunk3c\manifest.json `
  --output .millicent-data\chunk3c\verify-current --metrics-only
```
