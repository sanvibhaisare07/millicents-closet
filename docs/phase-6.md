# Phase 6 implementation inventory

## A. Starting point at 3af9c0c

* Active Studio uses the Next app, React components, Prisma/SQLite, local originals and derived PNGs. The local worker uses U2NetP, CLIP, palette and stripe analysis, then the calibration, surface, mesh, visibility and validation modules in cv_service/fitting. Python and TypeScript share the version map. Studio positions individual layers, protects hands and head, and uses browser-local corrections keyed by combination, mode, avatar and revision. Saves contain independent IDs. Historical retro and closet components and lib/garment-warp.ts are outside the active Studio path.
* Read-only preflight found 29 completed wardrobe records, including six newer outerwear items. All 29 fitted files exist and have current versions with no stale flag. Avatar hash, size 780 × 2016 and alpha bounds (128,15)–(621,1969) match. Rear hair is baked into the doll. Existing triggers invalidate changed sources and structural fields. Human-approved adjustments are browser-local. Local point edits and correction requests are distinct from a general segmentation editor.
* The previous 85 Python and 24 Node tests passed. The prior comparison had 97 geometry passes, one asymmetric hem warning and five rejected inputs out of 103. These counts mix stored cutouts with historical explicit profile tests. They do not measure fresh recognition. The evaluator needs explicit folders, copied every photo, conflated several failure stages and omitted comparison and visual sign-off. The inspector is per-item and the matrix checks layer decisions only.
* Direct inspection of the original five rejections found two cropped collar details, one cropped on-model view, a multi-product montage and a sweatshirt with a forearm folded across a side seam. Existing unconditional sleeve messages mask these distinctions. Never invent unseen cloth. The diagonal strapless garment has a full hem but its centre is compared to an inappropriate scalar length. Other observed limits include boxy sleeve corners, pale outlines, abrupt tucks, gaps beside long coats, variable local stretch and insufficient real examples of open or one-piece construction. No active filename-specific fitting rules found. Bundled image recovery uses exact byte matching, which cannot disambiguate identical empty masks.
* Recognition supplies palette and sparse attributes when manual fields are null. A ruched sleeved crop is stored as a tank, a dropped tee as a blouse and several palette entries repeat a colour. Several tops have no subtype. A valid fit is possible through fallback routing even with incorrect metadata. Wardrobe already has batch upload, status, per-item error handling, retry, rename, edit, delete, search and categories. No persistent favourites, season, duplicate warning or rich filters were found.
* Advice and Profile are placeholders. The legacy deterministic recommendation module has tests but targets a different type model with extra categories. The current Studio does not use it. Lookbook saves, dates, detects missing pieces and reopens outfits. Naming, editing, copying, removal, export, feedback, usage analysis and a persistent style profile are missing. The existing database and browser storage are sufficient for further work.

## B. Local discovery and comparison

From the repository root with the existing Python environment and local vision models, run the following. Store outputs in the ignored private data tree. The report contains user photos and identifiers.

```powershell
.venv/Scripts/python.exe -m cv_service.fitting.evaluate .millicent-data/phase6/before --discover
.venv/Scripts/python.exe -m cv_service.fitting.evaluate .millicent-data/phase6/after --discover --baseline .millicent-data/phase6/before --fail-on-regression
node --experimental-strip-types tests/fitting-matrix.mjs .millicent-data/phase6/after
```

Choose new output directories for each run. The wardrobe is read-only. Additional files and folders can be supplied with `--photos`. Default discovery includes both asset test trees, bundled cutouts and thumbnails, and the original local 3C, 4A and 4B photo pools. Exact development byte copies are grouped with their paths retained. Wardrobe IDs remain distinct. Use `--reuse-processing` only to isolate mesh changes on a baseline with unchanged processing. Without it, original development photos pass through the actual local worker pipeline. Wardrobe rows use their stored masks and corrections to metadata.

Open index.html locally. Each record links to its individual evidence and diagnostic reason. A rendered preview still requires visual inspection. To record a review, pass `--reviews file.json` with an object keyed by ID. Each entry has the exact previewHash from that run and either verified set to true or a defects array. A changed preview loses approval. Comparison counts separately report newly failing, recovered, missing and changed cases. Automation can fail the run if a prior pass is lost or an input disappears. Reference labels are joined by content digest only after model decisions. Labels never select a fitting profile.

The fresh baseline covers 29 wardrobe rows and 204 distinct development inputs. Automated checks passed for 138, including all 29 wardrobe rows. There were 68 recognition stops (including human review and unsupported objects), 20 landmark failures, four geometry failures, two surface failures and one segmentation failure. Archived labels yielded 98/133 broad and 54/126 exact subtype matches including abstentions as misses. One confident broad prediction was wrong. All eight unsupported controls were rejected. Layer checks exercised 5,488 decisions and 2,080 coat pairs. These are automated results only.

## C1. Reject visible wearers

At baseline six geometric passes visibly pasted the wearer over the doll. The silhouette check measures the span, occupancy and inset of a single head above broader shoulders, relative to subject width. It complements image classification and runs again on stored masks before deformation. It blocked exactly those six of 138 baseline renders. The engine version changes prevent reuse of the six bad previews. All six should appear as lost automated passes when compared with the uncorrected baseline. Partial bodies, hats, unusual collars and poses can still confuse this test. Photographs remain available. Use a front view on its own to recover hidden cloth. There is no attempt to redraw missing areas.

### C1 continued. Background trapped between sleeves

On near-uniform backdrops, a high-contrast torso and two bottom-connected gaps bounded by cloth now provide evidence to remove backdrop from the predicted matte. Existing alpha, enclosed prints and low-contrast fabric bypass this correction. Cuffs extending below the central hem no longer get discarded when there is no central span. Compact layouts with two isolated cuffs and a higher hem use the existing hanging sleeve panels. The wrist is centred on the occupied cuff width. Four distinct trial garments retained 100% of their solid source samples and passed geometry. Visual checks found soft boundaries on the small originals. The obscured sweatshirt still stops with a specific underarm message. The pale collared shirt has insufficient separation between background and cloth for this correction.

## C2. Recognition before fitting

Paired long sleeves can resolve an uncertain top. A crew-neck tee needs two measured sleeves and matching class evidence to override a strapless suggestion. A false on-body decision on skinny jeans is reconsidered only with agreement across views, a continuous waistband, visible margins, symmetric separated legs and aligned flat cuffs. Focused original-photo checks recovered the tee, sweater, long-sleeved top and jeans and retained a genuine strapless example and a wearer rejection. No wardrobe labels were overwritten. Reprocess to apply changed extraction or rerun recognition on an intact stored mask.

## C3. Diagonal hem placement

A diagonal cut previously moved the waist centre towards the shrinking section of fabric, then measured the sides relative to the narrow terminal tip. In the strapless profile the bust axis now stays fixed through the lower rows. Validation compares corresponding source columns and checks the direction and amount of tilt independently. On the historical confirmed strapless example, centre error fell from +32.9 to −0.1 avatar pixels. Both orientations and a deliberately reversed slope are tested. Fresh recognition still asks whether this item is a skirt. No automatic profile override is applied.

### C3 continued. Construction and neckline checks

* A narrowed terminal row at a pointed hem was being expanded to full hip width. The mesh now continues the preceding side seams around the tips, projects their actual landmarks and lets alpha preserve the point or split. A corset with two observed strap bands and a valid opening can use the corresponding strapped surface. The queue verifies the subtype, method and required landmark rows. A genuinely strapless corset retains its usual profile.
* A faint shirt with a full-length torso can qualify for gap cleanup when the background is consistent and stronger seam shadows enclose both gaps. Two real cuff ends must still be present. Restricting this correction to compact silhouettes protects existing tall-shirt seams.
* A short sleeve whose measured length disagrees with the other side triggers one retry using the transition from the cuff to a stable torso edge. All symmetry and deformation limits remain in place. On deep scoops with gathered caps, the neckline separates raised cap height from torso length. The opening follows the upper arm, preserving volume above it. The same evidence for an inside label now applies to spread and hanging sleeves.
* The local-model integration test exercises original photos of a striped tee, puff blouse, corset, waistcoat, argyle sweater and light shirt through extraction, recognition, Studio routing and final rendering. It skips when the local models are absent. Synthetic tests cover both directions of hem slope, cuff ends, pale fabrics, enclosed prints, isolated tags and visible wearers.
* Visual inspection found a soft hem and squared shoulders on the pale shirt, a small exposed shoulder rim on the gathered blouse, soft edges on small originals and angular elbows on some long sleeves. The recovered waistcoat still has the catalogue label “Tank Top”. The existing duplicate export paths mean 22 newly passing inputs represent 13 distinct garment examples. No broad visual sign-off has been applied to the full collection.

## Evidence at this checkpoint

The ignored local folder `.millicent-data/phase6` contains the original run in `before`, intermediate comparisons and the final contact sheet in `final/index.html`. Per-input JSON and images accompany the page. The final fit replay reused local processing results from the complete photo run with fresh original-photo checks for the two faint-shirt inputs and six collar examples. The baseline comparison still flags six former passes as losses. Inspection established they contain people. Keep that evidence visible and use the corrected run for future regression comparisons.

| Outcome | Baseline | Current |
| --- | ---: | ---: |
| Automated validation passed | 138 | 154 |
| Recognition or review stop | 68 | 56 |
| Segmentation failed | 1 | 1 |
| Surface extraction failed | 2 | 20 |
| Landmark detection failed | 20 | 2 |
| Geometry failed | 4 | 0 |
| Total | 233 | 233 |

The catalogue and the wearable now have separate outcomes. Of the 56 recognition stops, 26 explicitly mention a wearer, 23 ask for category review, three flag unsupported objects, three flag multiple objects or foregrounds and one is a cropped detail. Of the 20 surface stops, 18 contain possible wearers and two have insufficient image detail. One folded sleeve and one unclear skirt or shorts silhouette stop landmark extraction. The montage still fails segmentation. These are inputs, including unsupported controls. The fitter leaves missing fabric unresolved. The five historic failed cutouts were rerun with their legacy profiles and still stop. The diagonal example passes when its top construction is confirmed.

Archived recognition checks gave 98/133 broad matches, 57/126 exact subtypes, 17/21 colour matches and 4/5 pattern matches. There was one confident broad error. All eight unsupported controls were rejected. This is a small local collection with repeated items. A wardrobe user can confirm a category or retry with an isolated full front photo. A general manual mask editor remains open work.

### Scope and follow-up

This checkpoint covers A, B and repairs through C3. The next development checkpoint is **C4 lower-body fitting**, starting with the ambiguous skirt/shorts boundary, waistband and cuff checks on actual lower-body examples. C5 and C6 need further one-piece and outerwear evidence. C7 covers visual outfit occlusion. D through N remain open, including reliability and correction memory, recognition metadata, wardrobe management, deterministic recommendations, Advice, interactive styling, Lookbook, profiles, insights, performance and full acceptance testing. The existing recommendation tests exercise a legacy module only. No new styling, wardrobe management or Lookbook features were shipped here.

No dependencies, migrations, external photo services, artwork or permanent outfit data were added. Existing stored images and metadata are preserved. Fit versions invalidate incompatible derived previews. Gap analysis works on the foreground bounding rectangle with early exits. Only a failed pair of short sleeves gets the second measurement. Full photo discovery and the local contact sheet are developer tools outside the Studio request path.

New files are this inventory, `cv_service/fitting/regression.py` and `cv_service/tests/test_regression.py`. Changes span classification, pipeline, segmentation, the fitting evaluator, engine, profiles, coverage, proportions, mesh, hanging and articulated sleeves, visible surfaces, the shared version map, the fitting queue and associated Python and wardrobe scenario tests. Use `git diff --name-only 3af9c0c..HEAD` for the path list.

### Verification

97 Python tests and 24 Node tests passed with local models installed. TypeScript, ESLint and the production build passed. The development matrix checked 7,140 top/bottom decisions and 2,178 coat pairs. The browser check exercised 18 stored tops with denim shorts, switching bottoms, front tuck, fit approval and reload, three viewport sizes, save and reset in a temporary profile. Visual review covered those outfit captures, the failed-input grids, newly recovered examples and changed renders. Successful layer decisions alone do not verify fabric overlap. Full coverage of open jackets, jumpsuits, dungarees, skirt slits and realistic transparent fabric remains outstanding.

The local server returned HTTP 200 and the worker reported ready. The backup and preview checks verified 29 unchanged wardrobe records and 116 unchanged stored original, cutout, thumbnail and mask files. The warm-up only requested derived fitted layers. Existing user edits to test-asset folders and removed doll files were left outside these commits.

The final snapshot retained all 233 identifiers. The 29 existing wardrobe renders were pixel-identical to baseline. Six already-renderable development inputs changed, including the corrected crew neck and visible inside tags. The sum of recorded per-input fit evaluation times was about 232 seconds during local concurrent checks. This excludes recognition, sheet generation and browser work. Individual request times vary with local load.

### S1 · Reproduce structural failures on original wardrobe and catalogue images

Baseline at 1b9bc48. The new attachment contains text only. The local synthetic catalogue contains 50 small original crops. A content join matched 29 to the 58 wardrobe records, including every named top, dress, shorts and layered skirt. Keep the untracked source set and private snapshots local. Run the evaluator with `--photos assets/millicents-closet-assets/Millicents_Fitting_Test_Assets` and then `python -m cv_service.fitting.cohort SNAPSHOT`. The post-fit join matched 50/50 reference rows. The new s1 snapshot has 108 runs including duplicates, 83 automated passes, two renders needing review, ten landmark failures, six recognition stops, five geometry failures and two surface stops. Wardrobe alone has 50 automated passes plus one review and seven stops.

The cream tie corset followed the blouse sleeve route. The dark floral neckline failed the uninterrupted band test. The burgundy top lost waist shaping at the terminal expansion. Single shoulders and the mock neck inherited paired tank validation. A narrow halter falsely triggered wearer detection. Cold-shoulder ties followed the tee route. The mauve yoke was classified strapless. The ruched sleeve and peplum examples rendered with uneven cuffs and excess length. The sage dress has a detached foreground fleck. Both slips used total-height bodice stations, while the asymmetric dress lost source area at the hem. Keep the tiered floral dress, independent denim shorts and ruffled skirt as controls. The avatar remains hair-back-v4, 780 × 2016, alpha bounds (128,15)–(621,1969). Existing contour rails, torso, arm, leg and hand masks use the same canvas. Current failures occur on fresh fits as well as cached jobs. A failed cardigan save needs queue validation separately. The previous 79 stops remain a separate cohort.

### S2 · Separate observed construction from garment labels and dark colour families

Independent shoulder, neckline, sleeve, torso, hem and decoration evidence now travels in the fitted JSON alongside supplied metadata. Each field distinguishes inferred, provided and unknown values. These are provenance labels, not probabilities. Only supported silhouette cues can override an automatic top subtype. Manual metadata remains in the wardrobe. Dark chromatic reds are separated before the chocolate rule. The original burgundy sample is now Burgundy and the muted fold-over sample is Mauve. The satin photographed against cream still measures warm olive. The classifier does not claim to infer every fabric or fastening. Checked 27 recognition and representation tests, the catalogue and the previous silhouette collection.

### S3 · Isolate detached border debris and recover small V neckline seams

The satin crop contained a remote border fragment. A clear gap and tiny support relative to the main foreground are required before excluding it. Existing transparency is retained on import. Stored dress masks are cleaned on a working copy. The ruched long sleeve now uses bilateral seam contrast and a compact label core at small scale. Inspection shows its V opening, central gathering and drawstrings. The satin dress still needs separate bodice alignment. In 108 current and 233 previous masks the fragment filter changed only the two copies of the satin crop. 39 tests passed.

### S4 · Fit structured bodices and unconventional shoulder supports on shared fabric rails

The new contour panels select supports from observed construction while retaining supplied manual landmarks. They use the existing constrained triangle renderer, shared underbust and waist rows, topology-preserving empty space, measured torso widths, a free pointed hem and a curved fold-over band. The server validates the corresponding rows and version. Legacy tank predictions with only the old outline warning require a positive collar check on the worker. Other wearer vetoes remain. Visual spot checks included eight strapless corsets, mock neck, halter, single shoulder, peplum, folded band and tie openings. Ordinary straps and long sleeves retain their previous paths. The left ruched cuff is clipped by the original frame. Its missing edge cannot be recovered. All 31 fitting and structure tests and TypeScript passed. No change of routing among the 29 older wardrobe controls.

### S5 · Connect measured strap supports and dress bodices to a free skirt hem

The old dress grid contracted around a narrowing diagonal hem, losing material and failing outline retention. Thin paired supports now locate an independent front neckline, bust, underbust and measured waist. Below the hips a common scale preserves uneven edges and ruffles. Relative skirt drop and bodice width estimate length when no confirmed length exists. The old puff and tiered route remains intact. Avatar previews and neckline crops show covered cups on satin and floral slips, and the full black ruffle. Additional probes included tie straps, square wide straps, a tiered brown sundress and a bow. Source detail remains limited by 164–198 pixel crops. One black mini was tested directly despite its separate upload review. 32 tests and TypeScript passed.

### S6 · Respect exposed arms, reject stale results and explain blocked retries

A soft inset mask protects exposed arms for sleeveless panels only. Calibrated hand visibility and independent garment layers are retained. Waist coverage comes from actual fabric. Checks covered three bodices, peplum and ruched sleeves over shorts and the layered skirt. Selection already replaces a slot and ignores late results by source and revision. The failure notice now names the pending garment, takes priority over save status and distinguishes input changes from transient rebuilds. The worker preserves surface, occlusion and composition errors. Resolved automatic panels require their specific rows. A photographed edge at pixel zero had produced a -0.5 control coordinate on the cardigan, so the server rejected it. The published edge is now the visible intersection. A trigger tracks original, segmentation and additional fit-related metadata alongside existing invalidation and profile versions. 32 Python tests, 24 application tests and TypeScript passed.

### S7a · Use paired cuffs to distinguish frame contact from truncated sleeves

The first 312-input rerun exposed two additional unsupported sleeve layouts in the wardrobe. A square opening now requires bilateral shoulder blocks and a continuous yoke. A side-border cuff must have a fully visible arm above it. Both still require independent cuff ends. Regression checks found no changed eligible outlines among earlier successes. Five hanging tests passed including a truncated-arm negative control. The white shirt still shows the interior collar and the square top retains pale edge residue.

### S7b · Follow the full waistband when tucking a pointed bodice

The comparison grid showed rectangular tabs near the shorts pockets when a full tuck used only the narrow tip of a corset. Full tuck now follows the entire measured waistband on sleeveless structured corsets. Partial tuck and automatic layering keep both sides of the underlying waistband intact on shaped tops. Regenerated and inspected 14 overlap views with the Studio overlap function. All 25 application tests and TypeScript passed.

### S7c · Publish reproducible structural comparisons and document remaining failure cohorts

The S1 snapshot used 58 stored wardrobe records and 50 catalogue photographs. The final evaluation has 312 records from 254 different source files by content, including copies already in the wardrobe. Counts below are records. Overlapping rows must not be summed.

| Cohort | Earlier automated passes | Final automated passes |
| --- | ---: | ---: |
| S1 wardrobe and catalogue | 83/108 | 101/108 |
| Wardrobe only | 50/58 | 58/58 |
| Fresh catalogue inputs | 33/50 | 43/50 |
| Earlier Phase 6 collection | 154/233 | 154/233 |
| Combined evaluation | — | 226/312 |

No prior automated passes were lost. All 154 successful historical renders were pixel-identical. The S1 comparison shows 18 additional passes and 22 changed previews among cases with images on both sides. The engine now renders all 14 reported scenarios including both bottom combinations. Automated geometry and actual delivery were tested separately. No human visual sign-off is recorded.

**Visual findings**

- The cream floral tie corset no longer acquires sleeves. The dark floral sweetheart renders with the notch intact. The burgundy corset has a controlled lower flare. Layering preserves each pointed tip above the shorts and layered skirt.
- The asymmetric black ruffle survives. The satin and floral slips meet the shoulders, cover the bra in the inspected front views and follow the waist. The pale tiered puff dress uses the original path. Some inner fabric may remain near its neckline. Automatic length remains an estimate, especially with long straps and wide skirts.
- The cold shoulder keeps its openings and bows. The brown neck band and pale halter leave the shoulders exposed. The fold-over top follows a shallow curve. The peplum retains a flared waist. The olive V opens above the drawstring, but the photo clips one sleeve edge. Some hard edges and pale halos remain on small cutouts. The shirt still shows lining at the collar.
- The 21 additional catalogue examples absent from the wardrobe gave 16 automated passes. They were development examples, not a blind test. Spot checks covered corset variants, fitted and puff dresses, tie straps, square necks and pleated skirts. Existing controls include denim, straight and wide trousers, shorts, coats and jackets. No assertion of coverage for all proposed variants, rear views or hidden fabric.
- Stored wardrobe labels remain unchanged. Fresh inference changed the three generic corset labels and identified the high neck, single shoulder, halter, fold-over, peplum and ties. Colour recognition still confuses warm sage and olive. A new analysis can differ from a previously saved name.

**Remaining cases**

All 79 previous stops remain. The stages are 56 recognition, 20 surface, two landmarks and one segmentation. Of the 20 surface stops, 18 were wearer vetoes before mesh generation and two were tiny outlines. The source contact sheet suggests 61 worn or multi-piece views, five accessories or shoes, two neckline detail crops, one collage and ten separate garment images. These are source observations, independent of classifier confidence. For the ten, seven stopped at classification including a pale cardigan, a black asymmetric silhouette, small dresses, a flared skirt and two ruffled tops. The cutout of one ruffled top loses its band. One denim silhouette is too small for reliable supports. A skirt lacks a reliable leg split and a sweatshirt has an overlapping arm. Neither is evidence of bad photography by itself.

The other seven stops are fresh catalogue imports. Category confidence stops the tiered camisole, black bodycon, long-sleeve dress, lace maxi, satin midi and button-down. The ruched camisole has a missing right strap in the crop. No invented second strap. A confirmed shirt category in the wardrobe permits fitting even though a new upload needs review.

**Reproduction and evidence**

Private evidence is under `.millicent-data/phase6/`. S1 contains the initial run, `final` the earlier history, `s7` a full fresh development pass, and `structural` the last sleeve retest reusing S7 recognition. From the repository root with the local Python environment active, choose a new output folder for each evaluation.

```text
python -m cv_service.fitting.evaluate .millicent-data/phase6/recheck --discover --photos assets/millicents-closet-assets/Millicents_Fitting_Test_Assets --baseline .millicent-data/phase6/s7 --reuse-processing --fail-on-regression
python -m cv_service.fitting.structural_report .millicent-data/phase6/recheck .millicent-data/phase6/s1 .millicent-data/phase6/final --observations .millicent-data/phase6/observations.json
```

Omit `--reuse-processing` for fresh photo recognition. The catalogue, original data and optional inspection notes are local. The report re-renders a selected case and checks the exact layer bytes before adding annotations. `structure.html` shows the sampled stages, prior image if available, regional crops, outfit overlaps and earlier stops. `index.html` shows the full collection. `changes.json` compares matched records and `result.json` holds per-case diagnostics. Stored assets are private and excluded from Git.

**Performance and verification**

The worker's median fit time on the same 83 S1 successes increased from 663 to 864 ms. The 95th percentile increased from 931 to 1,342 ms. The final run overlapped other local checks, so this is not an isolated benchmark. Recognition, queue wait and browser display are outside those times. Python passed 106 tests, the app passed 25, and TypeScript, lint and the production build passed. The local Studio returned HTTP 200. All 58 previews returned PNGs at the current versions. The database backup and original 58 rows were verified and all 232 stored image checksums stayed identical.

**Implementation map and next checkpoint**

Recognition and masks changed in `cv_service/{structure,colour,pipeline,segmentation}.py` and `fitting/surfaces.py`. The worker and `fitting/{engine,contours,mesh,coverage,bodice,hanging,occlusion}.py` handle construction, local warp constraints and visibility. Studio, `lib/studio/outfits.ts`, the fitting contract, profile versions, server repository and structural-input migration handle delivery. Evaluation changes are in `fitting/{cohort,diagnose,evaluate,structural_report}.py`, three Python test modules and the wardrobe and Studio scenarios.

Local checkpoints S1 `048fa3d`, S2 `475546f`, S3 `9f7131d`, S4 `731e8b4`, S5 `dac8d61`, S6 `72fb33e`, S7a `4060877`, S7b `5500d67`. The report commit follows S7b.

Next, collect confirmed category and seam annotations for the isolated stops and test on genuinely unseen photos. Prioritise category ambiguity, missing bands and sleeve boundaries before changing deformation. Shared triangles keep original texture, transparency and independent layers on CPU. They cannot separate a hidden seam, recover a missing strap or reconstruct unseen volume. Thin-plate splines could smooth curves but may cross holes or shear prints without additional constraints. A learned landmark or segmentation model would need labelled data, licensing checks, device and latency tests and a deterministic fallback. A learned warper would also need proof of texture fidelity and reusable alpha outputs. No new model or external service was added.
