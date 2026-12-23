# Virtual fitting across four wardrobe categories

## Evaluation

The baseline uses the engine at `590dffc` and the read-only evaluator added in `cf39fd2`. The final run used the same ordered IDs. We counted a case as rendered when it produced a validated transparent layer and an avatar preview. A render can still have the wrong label or an awkward fit.

| Input | Baseline renders | Updated renders |
| --- | ---: | ---: |
| Existing wardrobe records | 14 / 14 | 14 / 14 |
| Additional top photographs | 31 / 42 | 42 / 42 |
| Trouser, shorts and outerwear photographs | 0 / 12 | 12 / 12 |
| Earlier retail samples of coats, dresses, skirts and shorts | 0 / 6 | 6 / 6 |
| Total | 45 / 74 | 74 / 74 |

There were 62 distinct original files by content. Some wardrobe uploads match the test photos. The 14 records kept their existing masks and classifications. The 60 test photos went through local processing. No manual landmark corrections were used. Median recorded fitting time was 699 ms on this run, excluding recognition, queueing and browser work. The run includes cached evaluation records for unchanged algorithms and timings collected under varying load.

## Where fitting failed

| Observation | Cause and change |
| --- | --- |
| 17 cases lacked a profile | `lib/fitting/contract.ts` excluded other categories, `mesh.py` enforced an upper-body boundary, and `Studio.tsx` requested only the top. Routing, coverage checks and selection now handle each slot. |
| Eight ambiguous tops and one pair of jeans blocked for review | Broad predictions and the wearer check could disagree with the isolated silhouette. The pipeline uses multiple views, an outline check and more specific labels. Uncertain or wearer-containing photos can still need review. |
| Three tops failed extraction | Two dropped armholes left too little room for the old torso rows. One outline failed sleeve and strap detection. The sleeve extractor now measures available row spacing and distinguishes a continuous top edge from two sleeves. |
| Loose shirts ended near the crop line | The old sleeve mesh pulled low underarms up to a fixed bust line. The revised mesh measures torso length and sleeve drop separately. On the sage shirt the hem moved from about y=567 to y=709 on the original canvas. The striped shirt moved from 570 to 706. |
| The olive crop lost its ties | The source mask contained both ties. Sampling stopped at the central hem. A bounded search beside and below that hem now includes the ties without extending the torso. |
| Inner sleeves protruded from jackets | `Avatar.tsx` clips the inner top or dress along the measured jacket sides. The clip stops above the hem and keeps the middle visible through a transparent opening. |
| A long-sleeved dress pinched in at the hips | Sleeve edges had counted towards skirt width. Separate skirt measurements maintain coverage as the sleeves end. |

The short shirts reproduced in the worker's output before browser scaling. Changing CSS or clearing the cache alone would leave those defects. The earlier `lib/garment-warp.ts` prototype is outside the active Studio fitting path.

## One denim jacket from upload to Studio

1. The browser test uploaded the original denim jacket as **Photo 14** without a category hint. The evaluation copy begins with content ID `147177aa59`. The wardrobe assigns its own garment ID. `app/api/garments/route.ts` and `lib/wardrobe-server/repository.ts` validate the upload, save the original and queue work in Prisma-backed SQLite.
2. `cv_service/worker.py` claims the job. The pipeline reads the original, uses existing alpha or U²-Net-p and refines the mask. CLIP ViT-B/32 compares garment views. The result was **Outerwear / Denim Jacket**. `processing.ts` stores the cutout, mask, thumbnail, prediction, palette and available attributes. Reprocessing archives the first available segmentation with its model information. The original stays separate.
3. `components/studio/useFitting.ts` requests the garment through `POST /api/garments/[id]/fitting` and checks status with GET. `lib/wardrobe-server/fitting.ts` selects the `outer` profile and checks source, calibration and algorithm versions. A changed fit gets a new revision.
4. The worker checks that cutout alpha matches the mask. `bodice.py` and `panels.py` construct a grid following the garment contours. `mesh.py` inverse-maps triangles and samples premultiplied colours. This jacket used 96 triangles. Its visible output bounds were [122, 307, 612, 845] on the 780 × 2,017 canvas.
5. The fitted PNG stays independent of the top and trousers. The Studio orders the fitted layers over the unchanged base and restores masked front hair and hands. Saved outfits keep garment references. The three pieces reloaded together after saving.

## Structures and limits

`lib/fitting/taxonomy.json` links 116 category-specific names to shared families. Label availability alone gives no guarantee of visual fit. The profile contract lists required rows. The worker records the resolved family, measured points and geometric validation. An absent subtype, rise, closure or fabric detail can remain unknown. Scores are uncalibrated.

| Family | Evidence and coverage | Visual checks and remaining limits |
| --- | --- | --- |
| Strapped and strapless tops | Neckline, bust, waist and hem. Strapped garments also need shoulder seats. | Inspected camisoles, tanks and strapless tops. Fine straps and lace depend on mask quality. |
| Sleeved tops | Joined shoulder and underarm seams, independent cuffs and torso. Longer sleeves follow elbow and wrist. | Inspected fitted, cropped and loose shirts. Strong puff and bell shapes need more real examples. |
| Trousers and shorts | Waistband, pelvis, visible fork, two legs and openings. Leg width follows the observed taper or flare. | Inspected skinny, straight, wide and cargo trousers and shorts. Inner seams and boot overlap remain approximate. |
| Skirts | Waistband, hip and hem contours without a required fork. | Inspected two skirts. Slits and layered hems remain dependent on visible gaps. |
| Dresses and one-piece garments | Bodice transitions into skirt rows or a split lower mesh. | Inspected two dresses. Split one-piece coverage has synthetic tests only. Exact dress length can be uncertain. |
| Outerwear and asymmetric tops | Shoulder and torso contours. Open profiles require a visible gap. A single shoulder needs identifiable attachment evidence. | Inspected denim and leather jackets, a blazer, puffer and coats. Open panels and one shoulder have synthetic tests. Halter fits still need photo verification. |

Some tees were labelled blouse, and the blazer and puffer were labelled coat. Flat-lay collar backs, labels and sharp shoulder corners can remain visible. The model cannot reliably separate clothing from a wearer or recover detail hidden in the source. Supply a front-facing photo of the item alone when extraction fails.

## Repeat the checks

Use the migration and model setup in the [README](../README.md). From the repository root, choose a fresh private output directory. The evaluator reads wardrobe rows using a read-only connection. Directory inputs discover PNGs recursively. Supply JPEG paths explicitly. The earlier retail samples are optional local inputs.

```powershell
$retail = Get-ChildItem .millicent-data/chunk3c -Filter 'retail-*.jpg' -ErrorAction SilentlyContinue | Select-Object -ExpandProperty FullName
$out = ".millicent-data/fit-eval-$(Get-Date -Format yyyyMMdd-HHmmss)"
.venv/Scripts/python.exe -m cv_service.fitting.evaluate $out --photos assets/millicents-closet-assets/Pants_and_Outerwear_Test_Assets assets/millicents-closet-assets/Clothing_Test_Assets $retail
.venv/Scripts/python.exe -m cv_service.fitting.calibration "$out/calibration.png"
```

Use `--data` to select a different wardrobe directory. Keep the resulting photos and metadata private. Compare `results.json` by ID. Inspect each original, processed cutout, mask, `result.json`, fitted PNG and preview in that order. Failures include a stage and reason. The baseline and updated records for this run are under `.millicent-data/chunk4-new/before` and `.millicent-data/chunk4-new/final` on the test machine.

For mesh overlays run `cv_service.fitting.diagnose` as described in the README. The optional development correction file applies to the original contour profiles. Articulated sleeves, lower garments and structured bodices require automatic geometry. Use the source overlay to identify where extraction failed.

Verification included 39 Python tests, 18 Node tests, lint and the production build. In an isolated Edge wardrobe, 20 real uploads rendered with the expected main categories. The browser check compared layer bounds at two viewport sizes and after Studio zoom, reloaded a saved three-piece outfit, replaced separates with a dress, reset the outfit and compared fitted revisions and PNG hashes after restarting the services. All 14 existing wardrobe previews loaded. The 56 stored original, cutout, mask and thumbnail files retained their hashes.
