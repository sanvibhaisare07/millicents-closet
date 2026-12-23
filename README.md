# Millicent’s Closet

The vintage frontend uses Next.js App Router, React, TypeScript, and Tailwind CSS. Studio opens at the root URL. Home, Wardrobe, Lookbook, and Profile are available in the shared header.

## Run locally

Use Node.js 24.11 or later in the Node 24 release line. Run these commands from the repository root.

```sh
npm ci
npm run db:generate
npm run db:migrate
```

Prisma Client is generated locally. Apply committed migrations with `npm run db:migrate`. After editing `prisma/schema.prisma` during development, run `npx prisma migrate dev --name describe_change` and `npm run db:generate`.

### Set up local vision on Windows

Use 64-bit Python 3.14 and run the following in PowerShell. If the Python launcher is unavailable, replace `py -3.14` with the full path to your Python executable.

```powershell
py -3.14 -m venv .venv
& .\.venv\Scripts\python.exe -m pip install --only-binary=:all: -r cv_service\requirements.txt
& .\.venv\Scripts\python.exe -m cv_service.download_models
```

The downloader uses GitHub and Hugging Face to retrieve approximately 160 MB of pinned weights and checks each file’s checksum. It can be run again to repair a missing or damaged file. Install the Microsoft Visual C++ x64 runtime if ONNX Runtime reports a missing DLL.

Start both services from the same PowerShell so they inherit the same token.

```powershell
$env:MILLICENT_VISION_TOKEN = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
$env:MILLICENT_WARDROBE_ORIGIN = 'http://127.0.0.1:3000'
Start-Process -WindowStyle Hidden -FilePath '.\.venv\Scripts\python.exe' -ArgumentList @('-m','uvicorn','cv_service.api:app','--host','127.0.0.1','--port','8010')
npm run dev -- --hostname 127.0.0.1
```

Open [Wardrobe](http://localhost:3000/wardrobe) and check [vision health](http://127.0.0.1:8010/health). A healthy service reports `ready: true` and `workerEnabled: true`. If uploads stay queued, check that the Python process is running, both services use the same token, and the origin matches the Next.js port. Launch Uvicorn in the foreground with the same arguments to see startup errors. Restart both processes together when rotating the token.

| Environment variable | Purpose |
| --- | --- |
| `MILLICENT_DATA_DIR` | Shared local data root. Defaults to `.millicent-data`. |
| `MILLICENT_MODEL_DIR` | Override the model cache location. Defaults to `vision-models/` inside the data root. |
| `MILLICENT_VISION_TOKEN` | Shared local worker token of at least 32 characters. |
| `MILLICENT_WARDROBE_ORIGIN` | Loopback HTTP origin used by the worker. Defaults to `http://127.0.0.1:3000`. |
| `MILLICENT_CV_THREADS` | CPU inference threads, 1–8. Defaults to 4. |

## Local database and photos

Prisma 7 manages the SQLite schema and queries. The libSQL adapter opens the SQLite file locally. Sharp verifies image content, dimensions, and pixel decoding before the app saves a photo.

- Set the data directory in the process environment before running migrations and starting both services. Relative paths resolve from the repository root.
- The default directory is excluded from Git and contains `wardrobe.sqlite`, `originals/`, and `derived/`. Keep a custom directory outside the checkout or under the ignored default directory.
- Photos are stored byte-for-byte under generated filenames. The database stores references and metadata. Image URLs use garment IDs and serve only the matching saved original.
- Deleting a garment queues cleanup of its original and all derived images in SQLite. Reprocessing preserves the first available cutout, mask and model metadata in `OriginalSegmentation`. The app retries pending cleanup when it lists the wardrobe.

## Current functionality

Wardrobe accepts up to 20 JPEG, PNG, or WebP images per batch, with a 10 MB, 8,192-pixel-per-side, and 24-megapixel limit per image. New uploads queue automatically. Accepted predictions supply a name and place the garment in Tops, Bottoms, Dresses / One-piece, or Outerwear. Unsupported, ambiguous, or suspected multi-garment images need review. Open a garment in **Wardrobe** and choose **Reprocess photo** to analyse the stored original again, **Process photo** for an older upload, or **Retry processing** after a failure. Leave the replacement checkbox clear to preserve manual names and classifications. Wardrobe retains manual colour and other detail edits separately from model results.

The Python service processes one queued item at a time. SQLite leases prevent concurrent workers from publishing overlapping results. A lease expires after two minutes so interrupted jobs can be reclaimed. The worker stores a transparent PNG, soft mask, transparent thumbnail, prediction, cosine scores, palette, model information, and optional attributes. Wardrobe and Studio share the SQLite collection. Studio’s **Filter** menu includes an optional sample collection. Lookbook keeps outfit references in browser localStorage and skips pieces missing from their saved categories.

The application is single-user and local. Garment pixels remain on the machine. Fabric composition, fitting data, and landmarks remain unknown until there is evidence or later processing. The earlier prototype’s IndexedDB records belong to that prototype.

## Fit an outfit in Studio

Run `npm run db:generate` and `npm run db:migrate`, then start the app and local vision worker as above. Upload a front-facing photo of one garment in **Wardrobe**. Lay sleeves clear of the torso and leave a gap between trouser legs. Wait for processing, check the category and correct the type if needed.

In **Studio**, choose a top and bottom or a dress, then add outerwear. Each piece appears as its fit finishes. Picking a dress replaces the separates. Picking a separate replaces the dress. Outerwear stays on either outfit. Use **None** to remove one layer or **Reset** to clear the outfit. **Save Outfit** keeps the selections in the current browser.

Studio can fit a garment already classified as Tops when the precise type is blank and the cutout supplies enough structural detail. **Retry fitting** can rebuild a missing or unreadable preview from the stored cutout. If Studio reports a missing or unreadable cutout, choose **Reprocess photo** in Wardrobe and leave the option to replace manual details unchecked. Reprocessing the stored photo or correcting its category invalidates the prior fit. An upload that exactly matches a bundled starter cutout can be reprocessed from its corresponding intact crop. The wardrobe keeps the original upload and stores the processed cutout and fitted preview separately. Repeated selection reuses the preview for the same processed image, mask, profile, avatar calibration and algorithm version.

### Fitting diagnostics

The active avatar is `assets/millicents-closet-assets/doll/base.webp`. Its 780 × 2,017 canvas and inspected landmarks are shared through `lib/fitting/avatar.json`. The worker uses the processed opacity and matching mask. Camisoles, tanks and strapless tops use contour rows. Sleeved tops use an independently warped sleeve on each side, joined to the torso at shared shoulder and underarm vertices. Short sleeves use the visible cuff and outer contour, and longer sleeves follow the shoulder, elbow and wrist. The off-shoulder profile lowers the shoulder anchors. The engine inverse-maps triangles and resamples premultiplied garment pixels. Local stretch, folds and excessive source-pixel loss can cause a fit to be withheld. This is a fixed front-view 2D fit.

The WebP doll already includes hair behind the shoulders. Studio displays the base once and applies `garment-visibility.png` to each fitted layer. The calibration tool derives that alpha mask from the luminance of `front-body-mask.webp`, restricted to the head and hands to exclude the thighs. The supplied hair overlay and hair mask are intentionally empty.

After changing the artwork, measure the full canvas, update the asset hash and calibration version, and inspect the overlay below. Append `--occlusion-directory assets/millicents-closet-assets/doll` to the calibration command to rebuild the Studio mask. The version change invalidates existing fitted previews on selection.

See the [four-category fitting report](docs/virtual-fitting-chunk-4.md) for the baseline, photo results, limitations and reproduction commands. Earlier runs are recorded in the [Chunk 4B.1 report](docs/upper-body-fitting-chunk-4b1.md) and [Chunk 4B report](docs/upper-body-fitting-chunk-4b.md).

Generate local calibration and fitting diagnostics from the repository root. These commands write annotated sources, masks, landmark rows, meshes, transparent fitted PNGs and avatar previews. In sleeve diagnostics, teal marks the viewer-left sleeve, ochre the viewer-right sleeve, and pink the torso.

```powershell
& .\.venv\Scripts\python.exe -m cv_service.fitting.calibration .millicent-data\avatar-landmarks.png
& .\.venv\Scripts\python.exe -m cv_service.fitting.diagnose camisole processed.png mask.png .millicent-data\fit-check --original original.jpg
& .\.venv\Scripts\python.exe -m cv_service.fitting.diagnose tee processed.png mask.png .millicent-data\sleeve-check --original original.jpg
```

For a fit using contour rows, copy the generated `correction.json` and edit the row pairs using the annotated source. Each point is `[x / width, y / height]` on the full processed canvas, with the left point first and the rows placed from top to bottom. Pass the file with `--landmarks corrected.json` to inspect the corrected warp. Required rows are listed in `lib/fitting/contract.ts`. Existing manual T-shirt corrections still use their original row mesh. The independent sleeve and off-shoulder previews use automatic sleeve geometry. An explicitly enabled development server can apply supported row corrections to the saved wardrobe garment.

```powershell
# Set MILLICENT_FITTING_DEBUG=1 before starting the local Next.js process.
$fitUrl = 'http://127.0.0.1:3000/api/garments/<garment-id>/fitting'
$fitState = (Invoke-RestMethod $fitUrl).data
$fitCorrection = Get-Content corrected.json -Raw | ConvertFrom-Json
$fitBody = @{ sourceVersion = $fitState.sourceVersion; landmarks = $fitCorrection } | ConvertTo-Json -Depth 8
Invoke-RestMethod $fitUrl -Method Put -ContentType 'application/json' -Body $fitBody `
  -Headers @{ Authorization = "Bearer $env:MILLICENT_VISION_TOKEN" }
```

`GET /api/garments/<id>/fitting` reports fitting status and the versioned PNG URL when ready. `POST` with `{}` starts or reuses a fit, and `POST` with `{"retry":true}` retries a failed fitting job. `PUT` is gated by the development flag and the local vision token. Pass `landmarks: null` to clear a previous correction and rerun extraction.

### Models and limits

- **U²-Net-p** performs general-purpose salient foreground extraction. The 4.6 MB ONNX export comes from rembg and the upstream model uses Apache 2.0. Existing transparent input can retain its matte. General saliency may keep a person, remove fine detail, or miss a garment against a similar background. [U²-Net license](https://github.com/xuebinqin/U-2-Net/blob/master/LICENSE) · [rembg model sources](https://github.com/danielgatis/rembg#models)
- **OpenAI CLIP ViT-B/32**, using Xenova’s pinned quantized ONNX export, compares images to garment prompts on the CPU. Category acceptance uses cosine similarity and separation from the runner-up. These are uncalibrated scores. The model card lists MIT and research-use limitations. FashionCLIP was considered for its fashion training, but the available split ONNX export was roughly 600 MB before quantization. Full U²-Net was also considered and U²-Net-p was chosen for its smaller CPU footprint. [Selected CLIP weights](https://huggingface.co/Xenova/clip-vit-base-patch32/tree/d15189d7028b43f1d3e65039190477f6af591c2a) · [CLIP model card](https://github.com/openai/CLIP/blob/main/model-card.md) · [FashionCLIP ONNX export](https://huggingface.co/Frapic/fashion-clip-onnx)
- CLIP compares the original, cutout and padded foreground. Broad categories have their own prompts, and a clear shoulder outline can help distinguish thin straps from a strapless neckline. If the cutout appears to contain the wearer, Wardrobe flags it for review. A photo of the garment alone against a contrasting background gives the mask a clearer outline.
- The colour analysis converts supported embedded profiles to sRGB, weights high-opacity foreground pixels and groups similar colours in CIELAB. Each swatch represents a sampled garment pixel. Shade names, families and proportions estimate photographed colour, which varies with light, exposure and shadows. The worker does not apply automatic white balance. The derived output scales down photos larger than 1,600 px on the longest side and retains the original separately. Weak attribute predictions remain empty. Style, occasion and season are labelled as inferences.
- The CPU build requires no GPU. The Windows evaluation ran on a Ryzen 7 7730U with 16 GB RAM. Supply labeled, single-garment photos from your own collection to evaluate real wardrobe backgrounds, sleeve details, closures, and texture before relying on those predictions.

## Verify

```sh
npm test
npm run lint
npx tsc --noEmit
npm run build
npm start -- --hostname 127.0.0.1
```

The automated wardrobe tests create their own SQLite database and image files. Run Python tests and an optional labeled evaluation with these PowerShell commands.

```powershell
& .\.venv\Scripts\python.exe -m unittest discover -s cv_service/tests
& .\.venv\Scripts\python.exe -m cv_service.evaluate path\to\manifest.json --output .millicent-data\evaluation
```

An evaluation manifest is a JSON array with entries such as `{"file":"blue-jeans.jpg","category":"Bottoms","subcategory":"Jeans"}`. Paths are relative to the manifest. Use a null category for unsupported examples and `"expectedDecision":"review"` for ambiguous or multi-garment scenes. `--metrics-only` writes scores, average processing time, coverage and a confusion matrix without exporting intermediate photos. The evaluator sends image bytes to the model and uses manifest labels only for scoring.

See the [Chunk 3C garment recognition report](docs/garment-recognition-chunk-3c.md) for the baseline, model comparisons and held-out results.

### Reanalyse recognition on a stored cutout

Use **Wardrobe → garment → Reprocess photo** to redo background removal as well as recognition. Keep the replacement checkbox clear to preserve manual names and classifications. To update recognition while reusing the stored PNG and mask, send a recognised or reviewed garment's ID to the local endpoint after starting the app and worker.

```powershell
$garment = '<garment-id>'
$item = "http://127.0.0.1:3000/api/garments/$garment"
Invoke-RestMethod "$item/process" -Method Post -ContentType 'application/json' `
  -Body '{"recognitionOnly":true,"replaceManual":false}'
Invoke-RestMethod $item | Select-Object -ExpandProperty data
```

Refresh after processing completes to compare `analysis` and `previousAnalysis`. The previous snapshot includes the generated name, model versions, palette, attributes and prediction. Reanalysis keeps the original and derived PNGs. A change that invalidates a fitted preview marks it stale and keeps its stored file until a new fitting replaces it or the garment is deleted.

## Previous prototype notes

These notes describe the preserved Y2K prototype source.

A Y2K-inspired personal wardrobe and outfit styling prototype built with Next.js, React, TypeScript, and Tailwind CSS.

### Run locally

```bash
npm install
npm run dev
```

### Product foundation

- Upload JPG, PNG, and WEBP wardrobe photos. Review the original photos and assign categories before saving.
- Wardrobe images and item metadata persist in browser IndexedDB. Saved looks and preferences use browser localStorage.
- Outfit suggestions come from a deterministic rules-and-scoring engine in `lib/recommendations.ts` and use only the current wardrobe.
- Studio collages arrange the original wardrobe images; no generated garment images or person fitting are used.
- Millicent.exe supports local intent parsing for outfit requests and single-piece replacement.

### Prototype limits

- Data belongs to this browser profile and device; there is no account sync, server database, or cloud image storage.
- Background removal is not configured. Original photos stay intact and are used in the closet and collages.
- No clothing-recognition model or LLM provider is configured. Categories and uncertain metadata require user review; the stylist uses a deterministic parser.

### Checks

```bash
npm test
npm run lint
npm run build
```
