# Fitting audit and implementation record

## A. Active path at f6033ea

* Studio uses WardrobeProvider, useFitting and Avatar. The disconnected retro components and lib/garment-warp.ts do not run here. Editing those transforms cannot fix this renderer.
* The wardrobe repository writes originals separately. The local processor decodes, segments (source transparency or model), classifies and stores a thumbnail, RGBA and paired alpha. Reanalysis can reuse that pair. The fitting worker reads derived pixels, validates mask equality and fits a temporary surface. No reason to re-segment an unchanged original for a mesh correction.
* The job lease checks source, profile, avatar and engine. Structural edits invalidate results. Layer corrections use local storage per outfit revision and mode. Lookbook stores independent references. Uncertainty in analysis and user overrides need to survive routing to the solver.
* There is real silhouette extraction, regional triangular deformation, premultiplied sampling, distortion rejection and cuff occlusion. Some inferred ease is descriptive only. The neckline and hanging paths have different support rules. Bottoms still use a fixed 2.5% sample and flat cap, one hip row and constant shorts widths. The displayed waistband height is measured after deformation. Returns inside leg openings and bands lack evidence. Jumpsuits lose the lower structure on merge. Dresses and coats bypass part of validation.
* The current hash-checked 780 × 2016 doll has rear hair. The foreground mask protects hands and head. Some contour and arm estimates live outside calibration. Studio applies that body mask inside transformed images. Tuck geometry is duplicated in the offline inspector, and automatic mode can put the waistband over a short top. These choices can move occlusion away from the body.
* Existing tests exercise synthetic silhouettes, real cutouts, job persistence, calibration and layer selection. An inspector render is distinct from a Studio capture. The benchmark retains input failures and warnings separately.

The two concatenation paths now share a mesh join that welds coincident source and target vertices on shared rails. Separate photographic panels must agree in both spaces before sharing an index. No raster or pose changes are intended at this checkpoint.


## B–G. Revised pipeline

The same wardrobe queue now runs the following stages.

1. Validate the retained cutout and its paired alpha. Keep originals, wardrobe fields and saved outfit references. Changes to the avatar or algorithm invalidate the fitted preview. This release regenerates from existing original-derived masks, with no new segmentation or uploads. Corrections tied to an older revision stay stored in the browser and do not silently move onto a different mesh.
2. Measure provisional structure, extract the wearable face, find supports on that surface and project them into the current pose. The unchanged artwork is hash checked. Calibration hair-back-v4 adds collarbones, neck and shoulder boundaries and measured arm rails. Torso, hip, leg and arm widths and directions use common normalized contours. Pixel measurements in the reference asset are converted into normalized coordinates before interpolation. The head and hand mask stays fixed as an image moves.
3. Retain candidate recognition scores, null unknowns, attachment rows, available shaping and opening evidence. Confidence is qualitative where supplied. No camera calibration, true material constants or reliable depth from a single photo are assumed. Material estimates affect torso blending, sleeve volume, hip ease and flare. Buttons and logos benefit from lower local strain but do not have individual tracked meshes.
4. For bottoms, require a shallow rear edge plus a second coherent curved lip supported on both sides. The temporary front alpha can only decrease. Unknown lining, leg returns, lace, sheer material and ambiguous openings remain visible. Estimate seam depth from horizontal evidence, falling back to a constrained proportion when there is no supported seam. Edge cleanup and premultiplied interpolation now cover all families.
5. Fit curved binding rails, upper hip and pelvis separately. A high, mid or low rise moves the support independently of the leg endpoints. Respect the visible split and cut, allow more crotch depth on loose trousers and follow each short cuff from its own outer corner to the inseam. Continuous skirts keep the single lower panel. Each rail cell compares two triangulations using the local stretch limits. Shared vertices stay fixed. Folded or excessive transformations are rejected.
6. Fit sleeveless shaping at bust, underbust, waist and hip independently of length. Guide long sleeves with local arm directions. Use the available neckline and sleeve evidence, including high, boat, square and fuller sleeves. A measured dress waist can move toward a sustained pinch in the original. One-piece legs preserve the entire shared waist row and lower measurements. Outer panels account for the arm envelope, room for a base sleeve and a separate outfit allowance. A continuous front is not proof of fastening.
7. Compose independent layers in Studio. Opaque torso runs near a waistband can hide exposed side corners. Openings and sleeve boundaries constrain the cut. Fully tucked and front tuck use the current band trace. Explicitly untucked preserves length and short crops can expose skin. Automatic mode can still put a high band over a short top when the two meet. Transforms project tuck guides into body space. A regional rise adjustment stretches the upper bottom around a fixed pelvis, leaving the lower leg image stationary. Controls stay in the existing fit panel. The optional contact shadow remains reversible.
8. Validate coverage, support, shape, regional stretch and surface integrity. New checks measure rise error, side peaks, upper hip coverage, crotch drop, opening and knee spans and waist continuity where applicable. These are screening rules. A small raised neckline can be reseated once, with the bust pinned, and the new render wins only if warnings improve and strain stays bounded. Source failures with no reliable contour stop before deformation. Review, processed, geometrically validated and visually verified are distinct. The engine never marks its own output visually verified.

The development inspector presents input, alpha, wearable face, mask evidence, calibration, body regions, source and target meshes, stretch, before and after occlusion, geometry and quality details. It calls the same Studio overlap logic for separate tops and bottoms, including front tuck. A failed run writes the reason and diagnostic input views. The CLI needs the existing Node runtime for outfit comparisons. Full multi-layer previews and interactive adjustments still require Studio.

## H. Regression results

The same 103 local cutout cases were rendered with the old and new engine. The set contains repeated sources and is not a count of unique wardrobe items. It includes all 54 current clothing and outerwear test files verified by source hash. Stored recognition and source masks were reused to isolate fitting changes.

| Outcome | Before | After |
| --- | ---: | ---: |
| Passed applicable geometric checks | 86 | 97 |
| Rendered without the common quality gate | 9 | 0 |
| Review | 3 | 1 |
| Unable to fit | 5 | 5 |

Nine additional passes are dresses and coats newly evaluated by the common gate. Cases 31 and 99 cleared small neckline warnings after a bounded correction. The asymmetric top in case 84 retains its angled edge and differs from the nominal centre hem by 32.9 reference pixels. Cases 78, 80, 82, 92 and 102 still lack usable underarm or sleeve evidence, including detail crops, a collage and a bent arm. Do not infer the hidden seams from those photographs.

The live database contained 23 garments. A verified backup preceded preview regeneration. All 23 returned ready and passed geometry checks with natural-v8. All 23 records and the hashes of all 92 stored original, processed, mask and thumbnail files matched. The other algorithms are continuous-v2 and outer-v5. Photo libraries and user-specific diagnostic artifacts stay local.

Separately, the 20 tiny legacy sample cutouts were screened through automatic top detection. Twelve are empty and the cardigan has only a two-pixel-wide remnant. Of seven others, only one passed that generic check. This is a stress test of cutouts, not a classification accuracy result. Studio samples remain planning fixtures. These results are excluded from the 103 and 23 totals.

### Automated evidence

* 85 Python and 24 Node tests passed. TypeScript, lint and the production build passed.
* The offline matrix exercised 80 top results against 9 bottoms in four modes, or 2,880 decisions. It also checked 574 coat and inner-layer combinations. It checks masks, layer references and non-mutation. It does not inspect every combination visually. Run `node --experimental-strip-types tests/fitting-matrix.mjs <results-directory>` with a local evaluator snapshot containing processed results.
* Temporary browser profile checks covered the fitted image bounds, mode changes, front and full tuck, saving and reloading a correction, mode isolation, restoring automatic fit, local rise, swapping bottoms without changing the shirt URL, saving an outfit, clearing layers and resizing at 1152 × 740, 412 × 860 and 1440 × 954.

### Rendered evidence and limitations

* Actual Studio screenshots of the same 18 saved tops with denim shorts were captured before and after. On the striped tank the former blue corners beside the shirt disappear. The measured waistband trace narrows from 208 to 195 reference pixels. The hem target stays at 714.07. At the cuffs the overall width drops from 386 to 358 pixels. The rolled edges and fly are retained. The cropped ruched top keeps its hem target at 596.07.
* Inspected camisoles, tanks, strapless, cropped, printed, loose and fitted tops, long sleeves, a sweater and a button-up. The regression set also includes corset, puff, ribbed and off-shoulder cases. Inspected cargo, straight jeans, formal and wide trousers, denim and tailored shorts, tiered and straight skirts, two dresses and seven jackets or coats. Some labels are estimates. Individual subtype accuracy is not certified.
* Checked tank with cargo and shorts, short top with high trousers, loose tee with straight jeans and shorts, camisole with wide trousers, sweater and skirt, button-up tucked into jeans, long sleeve and skirt, and tank, jeans and each outer layer. Compared tucks and a raised waistband in Studio. The separate high-rise jeans and mini skirt trials used explicit metadata on existing images. They are not independent photo validation of those types.
* Still visible in some renders are stiff cuffs, angular tucked borders, light edge halos, a narrow separation at an underarm, and straight hanging folds. The taupe blazer peak local stretch is 3.275 versus 2.951 previously. The improved volume did not reduce every distortion. The outerwear contact outline and volume allowance are approximations. Back hair is part of the base asset. There is no independently measured rear surface or 3D cloth simulation.
* Synthetic mask tests cover open fronts, leg splits, jumpsuits, rompers, halter and angled hems. Dungaree compatibility is tested as layer selection. Unverified with suitable photos are fully open cardigans and jackets with a dress, shrugs, dungarees, jumpsuits, rompers, true slip and strapless dresses, several structured collar and sleeve types, longline combinations, leggings, and the complete range of flared, baggy and wide denim. Incomplete or unsupported photos can require review or rejection.
* Next checkpoint H.1 is to retest the five incomplete sources using unobstructed fronts, measure asymmetric hem error along both sides, then compare open fronts, one-piece seams and complex sleeve joins against real examples. Keep the current reference renders for comparison.

### Files and dependencies

No new packages, migrations, assets or external services. No avatar, environment art or navigation changes. New files are this report, `cv_service/fitting/waistband.py` and `tests/fitting-matrix.mjs`. Modified files are listed by directory.

* `components/studio/` — Avatar.tsx, FitControls.tsx, Stage.tsx, Studio.tsx
* `cv_service/fitting/` — bodice.py, calibration.py, construction.py, coverage.py, diagnose.py, engine.py, lower.py, mesh.py, occlusion.py, panels.py, proportions.py, sleeve_mesh.py, wearable.py
* `cv_service/tests/` — test_construction.py, test_fitting.py, test_lower.py
* `lib/fitting/` — avatar.json, engine.json
* `lib/studio/` — adjustments.ts, outfits.ts
* `lib/wardrobe-server/` — fitting.ts
* `tests/` — studio-outfits.test.mjs
