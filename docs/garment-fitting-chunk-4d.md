# Chunk 4D fitting and Studio verification

**Visually verified** on the existing hair-back avatar. The black camisole now has one visible strap per side, the sage tee has a clear scoop with both ties present, and the black trousers have a much cleaner gap between the legs. The 14 Studio outfit captures include a controlled high versus low rise comparison. The most visible remaining issues are the stiff shoulders and labels on some sweatshirts.

**Results** from 94 upper and lower cases including repeats. With stored cutouts, 71 of 85 tops and all nine bottoms rendered. Three additional sweatshirts rendered compared with 4C.1. None of the previously rendering cases became a rejection. **14 failed** and some of the 80 rendered results have visible defects. A separate fresh pass through local segmentation and recognition returned 11 for review and rejected one collage during segmentation. Only 55 of the fresh masks matched the stored cutout alpha byte for byte. The fit count measures a controlled comparison of the fitter, not end-to-end upload accuracy.

## What changed

### A · Upper surfaces, edges and sleeves

The two examples were identified from the description and matched to cases 1 and 7 in the local wardrobe. The comparisons use the same garments in 4C.1 and 4D.

- **Black camisole.** The small 134 × 100 input has clipped straps. The existing preprocessing can match the intact 139 × 104 local source. Even before warping, the cutout showed two dark bands separated by a light, partly opaque strip. Scaling magnified these pixels. The fitter now follows a sustained separation on each side independently, keeps the inner strand and smooths its boundary at subpixel precision. For contaminated translucent edges it borrows colour from the same strap core, retaining partial coverage. Premultiplied colour and alpha travel through the same triangle warp. The cowl is preserved. A slight step remains at the strap attachment, and an actually missing strap cannot be recovered from a single photo.
- **Sage ruched tee.** The 240 × 210 source had an opaque tag inside a shallow back collar. The right sleeve estimate also included a hanging side tie, rotating that cuff away from the arm. A shallow bilateral scoop, compact central contrast and consistent surrounding fabric now provide evidence for removing the rear patch from the fitting copy. The existing binding detector still handles paired edges. Short cuffs follow the upper arm more closely, with a smoother turn into the torso. Separated lower trim is excluded from sleeve measurements and remains in the rendered garment. The ruching, hem, ties and front neck binding survived.
- **Partially implemented.** This is conservative cleanup after segmentation. It keeps the original mask and avoids deleting a region on colour alone. Ambiguous V interiors, rear rims and high collar tags can remain. Very thin lace and low resolution straps can still look soft or kinked.

### B and C · Lower calibration and leg fit

**Implemented.** All layers share the 780 × 2016 coordinates of the current base. The lower guide uses waist y630, navel 690, upper hip 710, hip 771, pelvis 843, full hip 896, crotch 899, lower hip 950, thigh 1030, knee 1288, calf 1460, ankle 1710 and feet 1925. Left and right contours extend down over the boots. At the knee their measured horizontal spans are [280,373) and [383,479). At the ankle they are [316,363) and [408,456).

The fitter measures waistband width and centre, hip width, silhouette height, crotch point and depth, leg length and the two inner and outer edges at thigh, knee, calf and opening wherever visible. It records widths and differences between sides. A shared waist and pelvis feed two independently deformed legs. Nearby open rows help estimate widths under shadows. Minimum body coverage, inner clearance and distinct knee and cuff targets separate fitted, straight, tapered, relaxed, wide and flared shapes. The observed split is preserved. A late split on a wide pair can still make the crotch look too low.

A faint segment of background between the black trouser legs had survived segmentation and produced a triangular wedge at the knee. Removal requires a weakly opaque bridge bounded by matching light gaps above and below and solid flanks. Genuine transparent openings survive. **Partial** handling of rear surfaces means opaque waist interiors, pockets, tears or rear fabric spanning a slit cannot reliably be separated from the front. No blanket colour removal is applied.

Explicit rise metadata wins. High, mid and low waistlines target y630, 690 and 735. Otherwise the fitter compares crotch depth to width near the waist. Ratios below 0.61 suggest low, and 0.86 through 1.14 suggest high. Other values or insufficient evidence give an unknown rise and a neutral y676 target. The estimate is a visual heuristic. A shallow shorts notch or late inseam can mislead it. The rise words are removed for subtype routing while remaining available for positioning.

### D · Composition, layering and persistence

**Implemented.** Studio retains independent top, bottom, dress and outerwear IDs and separate fitted images. Replacing or removing one separate leaves its counterpart intact. The overlap rule is evaluated per outfit. Regular untucked and longline hems remain in front. For short tops reaching within 12 avatar pixels of a high waistband or extending over it, the waistband comes forward using the bottom’s own transparency. No crop is lengthened. An explicit developer tuck puts the waistband in front and masks the central torso below waist plus 30 pixels, leaving sleeves intact. The mask is reversible. There is no user-facing tuck button or saved tuck setting.

The single base PNG contains the hair behind the shoulders and a strapless neutral bra and briefs. In Studio the old hair overlay is absent. Exposed back hair is visible outside opaque garments. The face and hands retain their visibility masks. No obvious base underwear protruded in the photographed pairs. Real openings and deep or sheer garments can still reveal the painted base. Independent hiding would require aligned artwork of the unobstructed body, separate bra and brief layers and, for separate hair control, matching rear hair and occlusion masks. The avatar and Studio layout were left unchanged.

Fit versions advance to `regional-fit-v6` for affected families and `trouser-rails-v4` for the shared jumpsuit path. Existing source, mask, avatar and structure checks still participate in invalidation. The local wardrobe refreshed 14 fitted previews. The hashes of all 56 stored source files checked were unchanged. No bulk re-upload, new dependency, dependency removal, schema change or migration was needed. The live wardrobe was kept separate from the browser test data.

### E · Additional families and recognition

**Implemented** subtype routing for more top and bottom names, including rise-qualified bottoms. A neckline hint can route a generic sleeveless top to the halter path. Family names can come from metadata or corrections. The local classifier often returns a broad label. Shape analysis is still needed to distinguish the cuts of jeans, cargo trousers and skirts. Cases 6 and 7 returned T-shirt on the fresh pass. Case 20 returned Trousers, case 82 was a false strapless prediction and case 97 was mistaken for a skirt.

- Halter geometry uses neck-width targets. Asymmetric tops can use different shoulder heights. Structured and flared bodices reduce waist reshaping to retain seams and flare. A corset rendered through the strapless path. A single successful corset does not validate every structured subtype.
- Hanging long sleeves get an additional mesh candidate with a lower underarm, distributed turn and more horizontal cuff. Distortion determines which candidate survives. Dropped, puff and bell sleeve volume depends on a readable outline. Cases 87–89 now reach down the arms but still have square shoulders. Case 99 retains the puffs. Joined sleeves, folded shoulders and hidden armpits remain unreliable.
- Shorts keep two short openings, with separate very short, mid-thigh and Bermuda targets. Skirts use waist, hip and hem guides without a required leg split. Shape and metadata guide straight, pencil and flared cuts. An angled lower envelope and visible slit can survive the warp. Pleats come from the source texture. True slit, pencil and angled skirt photos remain unverified.

## F · Visual and regression checks

An isolated Edge session used 25 wardrobe entries, including 20 initial uploads and five extra entries with explicit metadata. The sweatshirt needed a review correction to Sweater. The same skinny jeans photo was supplied twice with explicit low and high rise for a controlled comparison.

| Studio combinations | Observed result |
| --- | --- |
| Black camisole with blue skinny jeans, wide trousers and a straight midi skirt | Straps and hem stay fixed. The jeans narrow at the ankles and the wide trouser pleats stay open. The cami covers the skirt waist. |
| Sage crop with low and high skinny jeans | Midriff is larger with the low pair. No visible briefs above the waistband. The shirt stays fixed. |
| Sage crop with denim shorts, formal trousers and wide trousers | Both ties survive. The shorter gap above the high waistband is visible. The black trouser legs no longer have the large pale wedge. |
| Regular black fitted tee with straight jeans and a midi skirt | The hem overlaps the waistband. Both lower silhouettes remain distinct. |
| Oversized pocket tee with cargo pants and oversized striped tee with straight jeans | Relaxed hems sit over the waist. The cargo pockets and ankle ties are visible. Stripes bend at the shoulder. |
| Black tank with denim shorts | The upper hem covers the waistband. Both cuff openings remain clear. |
| Sweatshirt with tailored trousers | Both assets are visible. The long hem sits in front, with a light edge, square shoulders and a visible tag. This is a partial visual result. |

The untouched slot kept the same image URL after changes. Removing either separate left the other on the doll. Reset cleared the outfit. The existing dress replacement and outerwear behaviour passed smoke checks. A saved three-layer look reopened from its Studio URL. Layer bounds matched the base at 1440 × 900 and after zoom and resize to 1200 × 780. Revisions and fitted PNG hashes were identical after a service restart.

**Local evidence.** The companion folder contains Studio screenshots in `tops.jpg` and `trousers.jpg` (before/after), `outfits.jpg` and `pairs.jpg` (all 14 combinations). Individual developer renders are in `uppers.jpg`, `more.jpg` and `lower.jpg`. See `calibration.png` and the three local inspector folders for landmarks and intermediate masks. These images stay local and are excluded from Git.

**Unsupported inputs and failed fits.** The 14 failed cases below include ambiguous or overlapping sleeves, a missing strap, a collage, tight detail crops, off-shoulder folds and a button-up with joined sleeves. A name in the taxonomy alone cannot supply the missing geometry. No new dress or outerwear fitting was attempted.

**Missing photos and planned validation.** There was no confirmed standalone baby tee, halter, one-shoulder top, hoodie or clearly labelled knit sweater. A sweatshirt was used for the sweater route. The available asymmetric example has an angled hem. Missing bottoms include black skinny, wide denim, baggy, flared and bootcut jeans, independently confirmed high and low rise jeans, leggings, joggers, confirmed palazzo pants, mini, pleated, pencil, confirmed A-line and slit skirts. The long tiered skirt tested a flared maxi route. Wide trousers do not establish wide denim performance. Camisole with wide jeans, fitted top with flares, camisole with mini and longline top with leggings remain unverified. Next validation should use complete front photos with separate limbs and known rise. Controlled geometry checks remain separate from photographic evidence.

### Reproduce locally

1. On this configured machine open [Wardrobe](http://localhost:3000/wardrobe). If the services have stopped, use the two-service PowerShell block under [Run locally](../README.md#run-locally) from the repository root. On a fresh checkout first follow the Node 24 and Python 3.14 setup there. Check [vision health](http://127.0.0.1:8010/health) for both ready and workerEnabled.
2. Use existing garments or add test photos from `assets/millicents-closet-assets/Clothing_Test_Assets` and `assets/millicents-closet-assets/Pants_and_Outerwear_Test_Assets/pants`. Try `skinny_jeans.png`, `straight_leg_jeans.png`, `wide_leg_trousers.png` and `denim_shorts.png`. Let processing finish. Resolve any review prompt by checking category and subcategory.
3. In [Studio](http://localhost:3000/studio), select the camisole, then the skinny jeans. Switch to wide trousers, then change the top. Use **None** and **Remove tops** or **Remove bottoms**. Check that the remaining piece stays in place. Use **Save Outfit**, reopen the saved look, zoom, resize and reset.
4. For a controlled rise test, use a test copy of the jeans and set its Bottoms subcategory to `Low-rise Skinny Jeans`, then `High-rise Skinny Jeans`. Reselect it with the sage crop after each save. Compare the button against the navel. The original photo can stay the same.
5. For development inspection, run the following from the project root with each garment’s own local processed image, mask, metadata and original photo. Open the resulting `index.html` files. Add `--tucked` to the top command to inspect a tuck. These pages are development-only and contain private image data.

```powershell
.venv/Scripts/python.exe -m cv_service.fitting.diagnose pants jeans/processed.png jeans/mask.png .millicent-data/check-jeans --metadata jeans/result.json --original jeans/original
.venv/Scripts/python.exe -m cv_service.fitting.diagnose tee top/processed.png top/mask.png .millicent-data/check-top --metadata top/result.json --original top/original --bottom .millicent-data/check-jeans
```

### Checks and files

- `.venv/Scripts/python.exe -m unittest discover -s cv_service/tests` passed 59 tests.
- `npm test` passed 20 tests. `node_modules/.bin/tsc.cmd --noEmit`, `npm run lint -- --ignore-pattern '.millicent-data/**'` and `npm run build` passed. Private test data was excluded from lint.
- Upper and lower fitting in `cv_service/fitting/` changed in `bodice.py`, `engine.py`, `lower.py`, `mesh.py`, `proportions.py`, `sleeve_mesh.py`, `sleeves.py` and `surfaces.py`. The inspector changed in `diagnose.py`.
- Calibration, routing and versioning changed in `lib/fitting/avatar.json`, `contract.ts`, `engine.json` and `taxonomy.json`. Composition changed in `lib/studio/outfits.ts`, `components/studio/Avatar.tsx` and `components/studio/Studio.tsx`.
- Tests are in `cv_service/tests/test_fitting.py`, `test_lower.py`, `test_surfaces.py` and `tests/studio-outfits.test.mjs`. This report is `docs/garment-fitting-chunk-4d.md`.

### Individual results

Case numbers match the earlier 4C.1 comparison set. Gaps skip other categories. Through case 73 the fitted column uses stored pipeline profiles and hints. Later cases use assigned historical family profiles with their saved cutouts. The fresh prediction column is independent. A question mark marks an approximate length range. Unknown rise uses the neutral position. A family name in the fit column means a render was available for inspection.

| Case | Fresh recognition | Fit using stored cutout | Rise / length | Visual finding or blocker |
| --- | --- | --- | --- | --- |
| 0 | Camisole | camisole | regular | Cream cowl and thin straps retained, soft edges |
| 1 | Camisole | camisole | regular | Single narrow straps, slight pixelation at the attachments. Cowl intact |
| 2 | Tank Top | tank | regular | Scoop and shaped waist, upper hip covered |
| 3 | Tank Top | tank | regular | Lace and bow retained |
| 4 | Tank Top | tank | regular | Horizontal stripes follow waist |
| 5 | T-shirt | tee | cropped | Lettuce edge and cuffs remain |
| 6 | T-shirt | tee | cropped? | Raglan seams retained despite earlier tank label |
| 7 | T-shirt | tee | cropped | Scoop open, side ties retained, right cuff follows arm |
| 8 | Blouse | tee | cropped | Front binding and bow retained |
| 9 | T-shirt | tee | regular | Loose stripes bend at dropped seams |
| 10 | Blouse | tee | regular | Full sleeves, high neck (high neckline) |
| 11 | T-shirt | tee | regular | Pocket and boxy ease retained |
| 12 | Strapless Top | strapless | regular? | Ruching intact near length boundary |
| 13 | Tank Top | tank | regular | Ribbing and scoop preserved |
| 20 | Trousers | relaxed | high / full | Relaxed cargo outline. Pockets, seams and thin ankle ties visible |
| 21 | Denim Shorts | shorts | high / very short | High waist. Angled denim cuffs expose legs, short central inseam |
| 22 | Jeans | fitted | unknown / full | Skinny outline. Clear gap at ankles, some bulky fabric by boots |
| 23 | Jeans | straight | unknown / full | Straight blue jeans, lower openings wider than fitted pair |
| 24 | Trousers | straight | high / full | Black tailored trousers. Waist and creases preserved. Background wedge at knee cleared |
| 25 | Trousers | wide | unknown / full | Wide trousers. Deep pleats retained, inseam starts low in source |
| 26 | T-shirt | tee | regular | Fitted crew tee, inner tag suppressed |
| 27 | T-shirt | tee | regular | V interior still filled |
| 28 | Blouse | tee | regular | Henley buttons retained, rear label suppressed |
| 29 | T-shirt | tee | regular | Square opening clear |
| 30 | Blouse | tee | regular | Fitted ribbing retained |
| 31 | T-shirt | tee | regular | Broad sleeves and high neck (check neckline height) |
| 32 | Blouse | tee | waist-length | Short fitted tee reaches waist, inner facing visible |
| 33 | T-shirt | tee | cropped? | Dark short tee near waist boundary |
| 34 | T-shirt | tee | cropped | Scalloped trim retained |
| 35 | T-shirt | tee | cropped? | Raglan panels preserved |
| 36 | T-shirt | tee | cropped | Ruched crop, side ties and neckline visible |
| 37 | Blouse | tee | cropped | Bow and contrast binding retained |
| 38 | Blouse | tee | regular | Dropped sleeves, high neck (check neckline height) |
| 39 | Blouse | tee | regular | Boxy body, high neck (check neckline height) |
| 40 | Blouse | tee | regular | Loose bottom and high neck (check neckline height) |
| 41 | T-shirt | tee | regular | Stripes bend at sleeve seam |
| 42 | Blouse | tee | regular | Loose shoulder preserved (check neckline height) |
| 43 | T-shirt | tee | regular | Pocket detail preserved |
| 44 | T-shirt | tee | waist-length | Argyle visible, rear rim remains |
| 45 | T-shirt | tee | waist-length | Gingham curves near sleeve seam |
| 46 | Blouse | tee | regular? | Small floral motif preserved |
| 47 | T-shirt | tee | waist-length | Stripes follow torso, rear rim visible |
| 48 | T-shirt | tee | regular | Spots visible |
| 49 | T-shirt | tee | waist-length | Plaid bends at shoulders, inside label visible |
| 50 | T-shirt | tee | cropped | Lettering legible |
| 51 | T-shirt | tee | cropped | College print preserved |
| 52 | T-shirt | tee | cropped | Cherry graphic intact |
| 53 | T-shirt | tee | cropped | Star intact |
| 54 | T-shirt | tee | cropped | Landscape print intact |
| 55 | T-shirt | tee | cropped | Cat graphic intact |
| 56 | Strapless Top | strapless | regular | Draped front retained |
| 57 | Strapless Top | strapless | waist-length? | Bare shoulders, straight hem |
| 58 | Strapless Top | strapless | regular? | Side ruching intact |
| 59 | Strapless Top | strapless | regular | Frill and gathered hem visible |
| 60 | Strapless Top | strapless | regular | Plaid follows shaped waist |
| 61 | Strapless Top | strapless | waist-length | Knot and ties retained, high hem |
| 62 | Tank Top | tank | regular | Pale ribbing and scoop retained |
| 63 | Tank Top | tank | regular | Scoop and waist taper retained |
| 64 | Tank Top | tank | regular | Neck lace and bow retained |
| 65 | Tank Top | tank | regular | Stripes preserved |
| 66 | Tank Top | tank | regular | Square opening clear |
| 67 | Tank Top | tank | regular | Buttons intact |
| 70 | Skirt | flared | unknown / maxi | Tiered skirt, flare preserved. Falls above boot tops |
| 72 | Skirt | straight | unknown / midi | Straight skirt, center seam and slight flare at hem |
| 73 | Bottoms | shorts | high / very short | Two short openings, very shallow notch and uncertain rise |
| 74 | Camisole | camisole | hip-length | Thin lace cami, small kinks in the long strap path |
| 75 | Tank Top | tank | regular | Square tank, strong flare and possible base edge at neckline |
| 76 | Camisole | camisole | regular | Straight pale cami, soft straps |
| 77 | Shirt | tee | waist-length? | Wide cropped tee near waist, facing visible (check neckline height) |
| 78 | Tops (review) | Failed | — | Stripe close-up rejected. One sleeve overlaps the torso or hides its underarm |
| 79 | T-shirt | tee | hip-length | Tall fitted tee, split collar interior visible |
| 80 | Tops (review) | Failed | — | On-model fitted tee rejected. Both underarms must be visible |
| 81 | T-shirt | tee | hip-length | Loose body, inner label remains |
| 82 | Strapless Top | Failed | — | Collar close-up rejected. Both sleeves must be visible and separated from the torso |
| 83 | T-shirt | tee | hip-length | Graphic and inner label visible (check neckline height) |
| 84 | Bottoms (review) | strapless | hip-length? | Asymmetric tip retained, center target unreliable (hem curvature, hem displacement) |
| 85 | T-shirt | tee | hip-length | Long striped tee, inner collar visible |
| 86 | Tank Top | Failed | — | white tank rejected. Two intact shoulder straps could not be located |
| 87 | Tops (review) | tee | regular | Previously rejected sweatshirt. Shorter cuffs and squared shoulders, label visible |
| 88 | Tops (review) | tee | hip-length | Previously rejected sweatshirt. Full cuffs, folds and neck tag visible |
| 89 | Tops (review) | tee | regular | Previously rejected sweatshirt. Long sleeves, shoulder corners still stiff |
| 90 | Tops (review) | Failed | — | button up rejected. Both sleeves must be visible and separated from the torso |
| 91 | Tops (review) | strapless | hip-length | Corset panels and flare preserved with strapless route, soft edges |
| 92 | Segmentation failed | Failed | — | Multi-view collage rejected. Both sleeves must be visible and separated from the torso |
| 93 | Tops (review) | tee | hip-length | Visible cuffs, small underarm artifacts |
| 94 | Tops | Failed | — | long sanmar rejected. Both sleeves must be visible and separated from the torso |
| 95 | Tops (review) | Failed | — | long sanmar 2 rejected. A shoulder seam could not be located above the underarm |
| 96 | T-shirt | Failed | — | off shoulder foldover rejected. The fitting mesh would stretch a garment region too far |
| 97 | Skirt | Failed | — | Misclassified as a skirt. Correct off-shoulder fitting attempt failed on joined sleeves |
| 98 | Tops (review) | Failed | — | oversized sweater rejected. Both sleeves must be visible and separated from the torso |
| 99 | Blouse | tee | waist-length | Puff sleeve reaches shoulders, soft outer edges (check neckline height) |
| 100 | Tops | Failed | — | ribbed top rejected. Both sleeves must be visible and separated from the torso |
| 101 | Tops | Failed | — | sweatshirt rejected. Both sleeves must be visible and separated from the torso |
| 102 | Sweatshirt | Failed | — | sweatshirt flat rejected. One sleeve overlaps the torso or hides its underarm |
