# Chunk 4B.1 upper-body fitting repair

## Why the tops failed

Studio sent the selected garment ID to `/api/garments/[id]/fitting`. The old `input()` branch in `lib/wardrobe-server/fitting.ts` returned “Fitted previews need a supported top type or visible strap or sleeve details” when the metadata produced no profile. Four of the uploaded T-shirts had a Tops category and a blank subtype. The server stopped before queuing their masks. Two other tops had a stored `Tank Top` subtype. They reached the worker, where the strap validation rejected their broad, sleeved silhouettes. The seventh T-shirt was labelled `Blouse`, already mapped to the sleeve mesh, and had no stored fitted result. All 13 records had their original photo, processed PNG, mask, and thumbnail. Direct extraction found two sleeves on each of the seven T-shirts.

## Routing, landmarks, and geometry

- The fitting contract normalizes case, Unicode dashes, spaces, and aliases. Fitted, loose, oversized, cropped, and raglan T-shirts, long-sleeved tops, sweaters, blouses, and shirts share the sleeve profile. Camisoles and spaghetti-strap tops share a narrow-strap profile. Tanks use a wide-strap profile, and strapless tops use a continuous neckline. Display names, colours, and filenames play no role in routing.
- A generic Tops record can use a stored structural attribute or ask the worker to infer a profile. The automatic route tries bilateral sleeve extraction and can then use positive strap or strapless evidence from the matching alpha mask. A Tank Top with failed strap extraction can resolve to the sleeve profile after both sleeves pass extraction. The result retains the requested profile for the queue and records the resolved profile when it differs.
- Each profile verifies its required contour. The sleeved mesh uses shoulder and neckline boundaries, both underarms, the bust, waist and hem, and two sleeve regions with openings. Tank and camisole fits use the matching strap and neckline rows. The strapless profile uses a continuous neckline and torso rows. The worker checks the source opacity against the mask, then applies the existing mesh stretch, overlap, and coverage validation.
- Short sleeves share new calibrated shoulder anchors at `[263, 354]` and `[524, 354]` on the 780 × 2,017 avatar canvas. The mesh carries up to 25 canvas pixels of drape into the underarm and torso according to the source underarm depth. This lowers the arm openings and hem on loose shirts while preserving cropped silhouettes. The seven T-shirts retained 97.27–99.75% source-mask coverage in the validated warp. A previously passing spread long-sleeve regression kept its original bounds and 99.7% coverage.

## Occlusion and matching layers

`base.png` is the original flattened avatar. The existing `hair-reconstructed.png` contains no visible pixels. I traced the hair lock on the viewer’s left that falls over the shoulder and traced the face and hands from the original pixels. The traced contours in `lib/fitting/avatar.json` generate `front-hair-mask.png` and `front-body-mask.png` with antialiased edges. Studio reuses the base art through those two masks. The remaining hair draws with the base behind clothing. The foreground hair covers parts of the left straps and sleeve edges, while the right shoulder and cuff stay visible. The forearm and upper-arm pixels are clear of the foreground masks so a sleeve can cover them.

The render order is base and rear hair, bottoms, top or one-piece, outerwear, and foreground hair and body. All layers share the same canvas and transform. The worker saves each fit as its own transparent PNG. The Python diagnostic composite uses the same foreground masks as Studio.

## Actual wardrobe uploads in Studio

I opened each existing upload in Edge using a copy of the wardrobe, inspected its rendered screenshot, and checked that its garment-only PNG decoded at 780 × 2,017 with alpha. All rows below returned a ready fit, stored a PNG, and rendered. “Stored subtype” is the original wardrobe value. The fitted images of the six already-working garments matched the earlier garment PNGs byte for byte. The new foreground masks apply separately.

| Uploaded garment and screenshot | Stored subtype | Requested → resolved | Landmark, fit, and occlusion inspection |
| --- | --- | --- | --- |
| Burgundy strapless top (`fit-1.png`) | Strapless Top | Strapless → strapless | Continuous top edge, torso and hem passed. Ruching survived. The left lock grazes the top edge and both shoulders stay clear. |
| Sage loose T-shirt (`fit-2.png`) | Blank | Automatic → tee | Both sleeve regions and the torso passed. The chest pocket and boxy silhouette remain visible. The left lock crosses the sleeve. A narrow skin edge is visible by the right shoulder. |
| Charcoal loose T-shirt (`fit-3.png`) | Blouse | Tee → tee | Both sleeve regions and the torso passed. The right sleeve drapes over the upper arm, and the left cuff partly disappears under the lock. The shoulder silhouette remains somewhat angular. |
| Cream and black striped T-shirt (`fit-4.png`) | Blank | Automatic → tee | Both sleeve regions and the torso passed. Stripes remain legible and bend across the right seam. The left lock covers part of the shoulder and cuff. |
| Black contrast-trim cropped T-shirt (`fit-5.png`) | Blank | Automatic → tee | Both sleeve regions and the torso passed. The bow, trim and short hem remain visible. The left cuff passes under the hair, while the white right cuff is clear. |
| Sage ruched cropped T-shirt (`fit-6.png`) | Tank Top | Tank → tee | Both sleeve regions and the torso passed after strap validation declined the tank fit. The ruched crop remains visible and the left lock crosses the sleeve. The thin side ties in the source are absent or faint in the fit. |
| Burgundy and white raglan T-shirt (`fit-7.png`) | Tank Top | Tank → tee | Both sleeve regions and the torso passed after strap validation declined the tank fit. The burgundy seam lines and white body remain visible. Most of the left sleeve edge is under the hair. |
| Burgundy cropped T-shirt (`fit-8.png`) | Blank | Automatic → tee | Both sleeve regions and the torso passed. The scalloped collar and crop hem survived. The hair partly covers the left scalloped sleeve edge. |
| Ivory striped narrow-strap top (`fit-9.png`) | Tank Top | Tank → tank | Two continuous strap bands and torso rows passed. The scoop and stripes stay intact. The left strap partly runs under the lock and the right strap stays visible. |
| Brown lace-trim tank (`fit-10.png`) | Tank Top | Tank → tank | Wide straps, neckline and torso rows passed. The bow and neckline lace survive. The lock covers the outer left strap, and the finest lace is soft at normal Studio size. |
| Black tank (`fit-11.png`) | Tank Top | Tank → tank | Wide straps, scoop neckline and torso rows passed. The left strap falls partly under the lock. The right arm opening and waist are visible. |
| Black camisole (`fit-12.png`) | Camisole | Camisole → camisole | Narrow straps, neckline and torso rows passed. The right strap, folds and waist are visible. The left strap partly disappears under the lock. The source’s photographed strap edges remain slightly soft. |
| Cream camisole (`fit-13.png`) | Camisole | Camisole → camisole | Narrow straps, cowl neckline and torso rows passed. The right strap remains faint against the skin and the lock covers part of the left strap. The light edges are soft in the source. |

The accompanying `all-13-studio-fits.jpg` shows each original next to its browser screenshot. `sage-tee-comparison.png` pairs the bare Studio avatar with the fitted sage T-shirt. The seven T-shirt jobs took 421–597 ms of Python processing on the local CPU, with a median of 483 ms. Those measurements exclude upload, recognition, queue polling, and image loading.

## Status, recovery, and existing wardrobe data

Studio distinguishes missing classification, unsupported structure, photo processing, segmentation, landmarks, geometric transformation, missing fitted files, worker errors, and image rendering errors. It shows progress for queued or fitting work. Selecting another top replaces the slot, and obsolete results are ignored. A rendering error can retry the failed revision specifically, so it cannot invalidate a newer fit.

- Select an existing top in Studio to queue it with the current profile and cache versions. The automatic, tank, and tee revisions changed in this milestone. Matching source and algorithm revisions can reuse the PNG.
- Choose **Retry fitting** for a missing or unreadable fitted preview. This rebuilds from the saved cutout and mask.
- For missing or unreadable cutouts, open the garment in Wardrobe and choose **Reprocess photo**. Leave the option to replace your name and classification unchecked to keep existing user corrections. With an intact cutout, `POST /api/garments/<id>/process` accepts `{"recognitionOnly": true, "replaceManual": false}` to refresh recognition while reusing the silhouette. Select the garment again after processing finishes.

The local wardrobe was backed up before restarting. I verified all 13 local fitted previews and compared all 13 wardrobe rows and the hashes of their 52 originals, cutouts, masks, and thumbnails. They matched the pre-fit snapshot. The verification copy retained the same fitting revisions, timestamps, and PNG hashes after restarting. A saved outfit kept its garment ID through a reload.

## Checks and files

- Passed 30 Python tests, 17 Node tests, ESLint, and the production Webpack build with TypeScript checking.
- Edge verified decoded images, matching layer bounds and masks, latest selection winning over a delayed response, same-slot replacement, Reset, zoom and viewport resizing, saved outfits, and recovery after an intentionally aborted image request.
- Routing and fitted-asset checks live in `lib/fitting/{contract.ts,engine.json}`, `lib/wardrobe-server/{fitting.ts,photo-storage.ts}`, `app/api/garments/[id]/fitting/route.ts`, and `app/api/internal/vision/fitting/[id]/route.ts`.
- Fitting and diagnostics changed in `cv_service/fitting/{engine.py,profiles.py,sleeve_mesh.py,calibration.py,diagnose.py}` and `cv_service/worker.py`. Occlusion uses the two masks in `assets/millicents-closet-assets/doll/` and `lib/fitting/avatar.json`.
- Studio changes are in `components/studio/{Avatar.tsx,Stage.tsx,Studio.tsx,useFitting.ts}` and `lib/studio/wardrobe-client.ts`. Check coverage changed in `cv_service/tests/test_fitting.py`, `tests/studio-outfits.test.mjs`, and `tests/wardrobe-scenario.mjs`.

The engine remains a fixed-view warp. Poses with folded or merged sleeves can still fail extraction, and small details lost in segmentation cannot be recovered from the cutout. Sleeve drape, shoulder contact, and fine strap edges are approximations. The static occlusion masks are calibrated to this specific avatar and pose.
