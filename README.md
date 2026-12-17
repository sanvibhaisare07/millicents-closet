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
- Deleting a garment queues cleanup of its original and all derived images in SQLite. Reprocessing replaces derived files after committing the new result. The app retries pending cleanup when it lists the wardrobe.

## Current functionality

Wardrobe accepts up to 20 JPEG, PNG, or WebP images per batch, with a 10 MB, 8,192-pixel-per-side, and 24-megapixel limit per image. New uploads queue automatically. Accepted predictions supply a name and place the garment in Tops, Bottoms, Dresses / One-piece, or Outerwear. Unsupported, ambiguous, or suspected multi-garment images need review. Open a garment in **Wardrobe** and choose **Reprocess photo** to analyse the stored original again, **Process photo** for an older upload, or **Retry processing** after a failure. Leave the replacement checkbox clear to preserve manual names and classifications. Wardrobe retains manual colour and other detail edits separately from model results.

The Python service processes one queued item at a time. SQLite leases prevent concurrent workers from publishing overlapping results. A lease expires after two minutes so interrupted jobs can be reclaimed. The worker stores a transparent PNG, soft mask, transparent thumbnail, prediction, cosine scores, palette, model information, and optional attributes. Wardrobe and Studio share the SQLite collection. Studio’s **Filter** menu includes an optional sample collection. Lookbook keeps outfit references in browser localStorage and skips pieces missing from their saved categories.

The application is single-user and local. Garment pixels remain on the machine. Fabric composition, fitting data, and landmarks remain unknown until there is evidence or later processing. The earlier prototype’s IndexedDB records belong to that prototype.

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

An evaluation manifest is a JSON array with entries such as `{"file":"blue-jeans.jpg","category":"Bottoms","subcategory":"Jeans"}`. Paths are relative to the manifest. Use a null category for unsupported or multi-garment examples.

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
