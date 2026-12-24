# Chunk 4E fitting investigation

## A · Baseline at 161fe39

The brief arrived as text. The comparisons use the corresponding local wardrobe photos, including both plausible striped tops. A fresh Edge session selected the original pieces in Studio at 1500 × 1080 with device scale 2. Source cutouts, isolated fitted PNGs, validation metadata, the base and the composite were inspected separately. All coordinates below refer to the 780 × 2016 avatar. The current base digest matches hair-back-v3.

| Example | Observed before processing changes |
| --- | --- |
| Oversized pocket tee | The 240 × 210 source has dropped seams and a shallow rear collar but no contrasting paired binding or readable tag. The old fitter kept all collar pixels. Central neck y317 is above the neck base at 332. The armhole estimate and the radial fan turn wide angled cuffs almost horizontal. The central hem at 710 and sides near 734 are above most of the hip. The photographed pocket survives. |
| Ruched crop | The scoop-label path already removed 222 rear pixels. Central neck y361 and hem y600. The two dark points next to the drawstrings are present on the bare doll and absent from the isolated shirt. They are hair visible between the arms and torso. Erasing them would require editing the base. The darker inner cuff, pale edge pixels and tie loops are in the garment image itself. |
| Striped tee and black trousers | High-rise waist target y630, first opaque pixels at 629. Central shirt hem y706. The shirt is regular and untucked. Stripe bends and the stepped bottom stripe already occur in the source. The lower torso stretch magnifies them. A pale fringe is also present at the trouser sides outside the overlap. There is no active tuck mask. |
| Striped tank and black trousers | Central hem y716, also untucked over y630. The original contrast binding is genuine. A narrow light fringe is especially visible where the edge crosses dark cloth. |

The existing photo store keeps originals apart from the oriented, validated cutout and mask. The local segmentation and recognition worker supplies a candidate family and attributes. The old fit first constructed a full mesh from the raw mask, then removed a few kinds of back fabric, adjusting some landmarks after the fact. No separate interior or opening map was available. Sampling already premultiplied alpha, so partial pixels carrying the original matte could still brighten the result. Studio used fixed face and hand protection and could swap entire garment layers or subtract a fixed rectangle for a developer tuck. The existing cache compares source, mask, profile, avatar and algorithm revisions.

## Results at a glance

All 17 existing wardrobe items were re-fitted locally. All 68 original photos, masks, cutouts and thumbnails checked against their earlier hashes. The saved garment rows matched. The independent Studio checks used a separate test wardrobe. No changes were made to the artwork, interface layout or saved outfit format.

**Visually verified in Studio.** The local gallery contains the original and revised captures in `comparison.jpg`, plus `upper.jpg`, `waist.jpg`, `rise.jpg` and `looks.jpg`. These are screen captures of the running app. The gallery and private diagnostics remain outside Git. The numbered contact sheets show individual development renders from the same fitting code.

| Example | Before → after | What the screen showed |
| --- | --- | --- |
| Oversized sage tee (11) | Central neck y317 → 350, hem y710 → 734. Opaque bounds widened from 499 to 529 pixels. | The collar opens onto the neck. The dropped shoulders sit lower, cuffs slope toward the torso and the pocket and loose sides remain. |
| Sage ruched crop (7) | Neck y361 → 361, hem y600 → 598. | Both sleeves now have evidence of interior folds. Only the parts crossing the body are hidden. Both drawstrings and the gathered curve remain visible. The back hair at the sides is unchanged. The light edge at the hem is reduced. |
| Loose striped tee (9) and formal trousers (24) | Neck y320 → 337, hem y706 → 736, high waistband y630 unchanged. | The loose top stays in front. The last stripe has less vertical distortion and the sleeves angle down. There is still a visible change of slope near each side, also visible in the original, and a narrow light band under the last stripe. |
| Striped tank (4) and formal trousers | Central hem y716 and waistband y630 unchanged. | The light front binding stays intact. There is less pale spill along the dark trouser sides. The tank remains fitted and untucked. |

## B · Wearable surface extraction

**Implemented.** Original storage, orientation checks, validation, foreground separation, mask production and local classification are unchanged. The fitting worker checks that the cutout and mask agree. It now gathers provisional regions, derives a wearable copy, tracks rear and interior evidence and open space, refines edge colours and measures the visible surface before constructing a final regional mesh. The existing correction path retains manually supplied source points. Intermediate layers are temporary or generated by the inspector. The wardrobe stores the independent fitted asset and its metadata.

- Contrasting paired bindings and compact scoop labels retain the existing tests. A shallow crew candidate needs a second converging seam on both sides and through the middle. A deep V requires a compact central tag and corresponding diagonal boundaries. The V in case 27 now reveals the chest while preserving the front rim. The trim and bow in case 8 remain. Strap separation still requires sustained evidence of a second ridge. The original foreground supplies all fabric.
- Cuffs and hems are sampled along their local slopes. A narrow interior fold must show a continuous transition behind the front and narrowing toward the ends. A sloped cuff may narrow toward only the underarm. The tests distinguish a converging fold from continuous contrast trim. The mask stops at clear space before a separate hanging thread. The central hem search avoids side ties and excludes explicitly marked asymmetric, wrap, high-low and peplum styles.
- **Partial.** The opening map records visible negative space between opposing edges, including armholes, straps and inseams. It cannot decide the physical cause of every gap. The back and interior estimates depend on observable seams. No real photo in this set established a separate rear hem with enough confidence for removal. That path has controlled mask tests only. The exposed hair near the crop was verified directly by comparing the base, transparent layer and composite in `hem.png`. No hair or body pixels were invented.

## C · Edges and sampling

**Implemented.** The original cutout contained partially transparent pixels whose RGB values were close to the photo background. Sampling with premultiplied alpha alone retained that contamination. Edge refinement now compares an opaque local core with a nearby exterior sample in the opposite direction. It reduces spill when the observed colour and opacity agree with the local mixture. Corrections taper off under uncertainty. The step leaves alpha unchanged. The inverse mesh still samples each panel from the original-resolution fitting copy. No intermediate garment resizes or new model downloads are needed.

## D · Anatomy and proportions

**Implemented.** Width, fit, length and shoulder drop are measured separately. Wide low armholes now allow additional side seam length. The sleeve fan retains more source cuff slope and width. The mesh distributes excess vertical stretch across the chest to protect stripes near the hem. Fitted waists retain a coverage floor. Hanging sleeves use a lower shoulder join. The fit records source neck and hem centres, side hem points, cuff pairs and applicable sleeve bend points alongside existing normalized landmarks. Pattern, material, trim and strap descriptors are passed through where available. They may be unknown. The source image remains authoritative for decorative texture.

The anatomical overlay uses the verified base dimensions, neck and shoulder anchors, upper and lower arm landmarks, measured torso sides, hips and leg contours. Hair stays behind garments. The painted bra and briefs can be visible through genuine openings. Independent control would require a matching unobstructed body and separate base clothing artwork.

## E · Occlusion, quality checks and cache

**Implemented.** Interior coverage follows the same triangles and panel blending as the garment in an extra sampling channel. The pose hides only the identified interior over the estimated torso and arms. Sleeves and oversized cloth remain free outside the body. Existing hand and face masks remain in Studio. A bottom reports 25 measured waistband samples. The top reports its torso span. An overlap mask follows the waistband within the applicable torso region, without swapping the entire top behind the bottom when both guides are available. A full tuck also follows a dropped underarm. Regular and long tops stay untucked by default. Short tops interact with a nearby high waist. A full tuck is a developer option. **Unsupported** partial tucks have no reliable input or control.

The worker checks source alpha, retained openings, mesh coverage, inversion, stretch, bust coverage, shoulder and sleeve contact, topology, visible area, hem error and excessive body occlusion where applicable. A destructive change can fail the fit. Lesser concerns are recorded in `validation.quality.review` and can still have a preview. Edge correction counts and uncertain surface evidence are diagnostic signals. Neither a clean report nor an available image proves visual correctness.

The final shared version is `wearable-v5` for the affected top and bottom routes. The existing cache checks profile, source and mask keys, algorithm and avatar versions. No new database migration, dependency, product category, or recognition model was added. Source corrections and saved garment IDs are retained. Re-fitting does not reclassify wardrobe items.

## F · Regression evidence

Of 94 top and bottom cases, **77 passed automatic checks, 3 rendered with review flags, and 14 failed**. The same 80 cases rendered in 4D. Nine existing dress and outerwear cases were also run as compatibility checks, bringing the overall render count to 89 of 103. No rejected case was substituted. These are stored photo cases, including some repeats and assigned historical profiles. Counts describe the fitter and do not measure upload recognition accuracy.

- **Visually verified.** Thin and wide straps, strapless and structured tops, the V and scoop, fitted, regular, oversized and long tops, stripes, graphics, contrast binding, the asymmetric tip and puff sleeves were inspected. Case 31 remains high at the neck. Case 84 retains an angled tip and has unreliable central hem placement. Case 99 has a high neckline. Cases 87–89 still have stiff shoulder corners and some visible neck labels. Fine straps and side ties have limited detail in small originals.
- The nine bottoms retained the same target points and identical fitted alpha as 4D. Their source photos cover fitted and straight denim, wide and formal trousers, cargo pants, denim and short tailored shorts, a straight midi skirt and a long tiered skirt. The inseams stay open. The known shallow shorts split still gives uncertain rise.
- **Combined Studio checks.** One skinny jeans photo was explicitly labelled low, mid and high rise in the test wardrobe. The same crop stayed at the same height across all three. The short striped top used the new high waistband mask. The oversized tee and regular striped tee stayed in front of the formal trousers. A fitted tee with straight jeans and midi skirt, tank with shorts, and sweatshirt with trousers kept both layers visible. The sweatshirt used a previously confirmed sweater category. The full tuck was inspected in the developer preview. It is a geometric mask and cannot simulate gathered folds.
- Replacing and removing separates, reset, saving, reopening, zoom, two viewport sizes, and a restart were checked in an isolated browser session. Revisions and PNG hashes were preserved after restart.
- **Missing source evidence.** No confirmed isolated halter, one-shoulder, true boxy crop with known dimensions, or reliable matched front and back garment photographs. No confirmed wide or baggy denim, flared jeans, leggings, ripped denim or slit skirt photo. No three separate independently labelled rise photos. Additional collar, sleeve and hem shapes need real examples before claiming coverage. Joined sleeves, cropped detail shots and missing supports remain common failures.
- **Checks.** 66 Python tests, 20 JavaScript tests, TypeScript, ESLint and the production build passed. Commands are `.venv/Scripts/python.exe -m unittest discover -s cv_service/tests`, `npm test`, `node_modules/.bin/tsc.cmd --noEmit`, `npm run lint -- --ignore-pattern '.millicent-data/**'` and `npm run build`.

### Files and local verification

New files are `cv_service/fitting/wearable.py`, `edges.py`, `occlusion.py` in that directory and this report. Modified fitting modules are `engine.py`, `surfaces.py`, `proportions.py`, `sleeve_mesh.py`, `mesh.py` and `diagnose.py`. Other changes are in `lib/fitting/engine.json`, `lib/wardrobe-server/fitting.ts`, `lib/studio/outfits.ts`, `components/studio/Avatar.tsx`, `cv_service/tests/test_surfaces.py`, `cv_service/tests/test_proportions.py` and `tests/studio-outfits.test.mjs`.

Open [Studio](http://localhost:3000/studio). Try the loose sage tee, the ruched tee and either striped top with black trousers. Switch to jeans, remove only the top, then reset. On a stopped machine use the [local startup guide](../README.md#run-locally). To generate a development inspection, use the commands in the [4D guide](garment-fitting-chunk-4d.md#reproduce-locally). The new output includes original, processed and mask views, surface estimates, interior and openings, refined RGBA and alpha, source and target meshes, anatomy, pre- and post-occlusion garment, visibility masks and a composited preview. Supply the inspected bottom with `--bottom` for both separate layers, actual overlap, waistband and hem lines, order and outfit view. Add `--tucked` to compare a full tuck.

### Case results

Numbers match the 4D report and local contact sheets. Coordinates are measured at the centre of the fitted image in avatar pixels. A source-alpha result means that no additional rear neckline or strap pixels were separated. A detected fold does not imply every pixel was hidden. The body contour determines which part is covered.

| Case | Fitted shape | Rear surface evidence | Fold candidates | Central neck / hem y | Outcome |
| --- | --- | --- | --- | --- | --- |
| 0 | camisole | source-alpha | — | 421 / 706 | Rendered |
| 1 | camisole | strap-ridges | — | 419 / 696 | Rendered |
| 2 | tank | source-alpha | — | 428 / 725 | Rendered |
| 3 | tank | source-alpha | — | 426 / 712 | Rendered |
| 4 | tank | source-alpha | — | 429 / 716 | Rendered |
| 5 | tee | source-alpha | — | 352 / 607 | Rendered |
| 6 | tee | source-alpha | right cuff | 337 / 614 | Rendered |
| 7 | tee | scoop-label | left cuff, right cuff | 361 / 598 | Rendered |
| 8 | tee | paired-binding | — | 377 / 603 | Rendered |
| 9 | tee | source-alpha | — | 337 / 736 | Rendered |
| 10 | tee | source-alpha | left cuff | 332 / 716 | Rendered |
| 11 | tee | converging-crew-seam | left cuff | 350 / 734 | Rendered |
| 12 | strapless | source-alpha | — | 407 / 666 | Rendered |
| 13 | tank | source-alpha | — | 429 / 729 | Rendered |
| 20 | relaxed | source-alpha | — | — | Rendered |
| 21 | shorts | source-alpha | — | — | Rendered |
| 22 | fitted | source-alpha | — | — | Rendered |
| 23 | straight | source-alpha | — | — | Rendered |
| 24 | straight | source-alpha | — | — | Rendered |
| 25 | wide | source-alpha | — | — | Rendered |
| 26 | tee | scoop-label | — | 355 / 734 | Rendered |
| 27 | tee | converging-v-seam | — | 442 / 714 | Rendered |
| 28 | tee | scoop-label | — | 364 / 719 | Rendered |
| 29 | tee | source-alpha | — | 398 / 712 | Rendered |
| 30 | tee | source-alpha | — | 329 / 719 | Rendered |
| 31 | tee | source-alpha | — | 314 / 750 | Review. neck exposure |
| 32 | tee | converging-crew-seam | left cuff, right cuff | 346 / 640 | Rendered |
| 33 | tee | source-alpha | — | 328 / 615 | Rendered |
| 34 | tee | source-alpha | — | 352 / 607 | Rendered |
| 35 | tee | source-alpha | right cuff | 337 / 614 | Rendered |
| 36 | tee | scoop-label | left cuff, right cuff | 361 / 598 | Rendered |
| 37 | tee | paired-binding | — | 377 / 602 | Rendered |
| 38 | tee | source-alpha | left cuff | 330 / 714 | Rendered |
| 39 | tee | source-alpha | right cuff | 332 / 716 | Rendered |
| 40 | tee | source-alpha | left cuff, right cuff | 333 / 725 | Rendered |
| 41 | tee | source-alpha | — | 337 / 736 | Rendered |
| 42 | tee | source-alpha | left cuff | 332 / 716 | Rendered |
| 43 | tee | converging-crew-seam | left cuff | 350 / 735 | Rendered |
| 44 | tee | source-alpha | — | 337 / 658 | Rendered |
| 45 | tee | source-alpha | — | 351 / 655 | Rendered |
| 46 | tee | converging-crew-seam | — | 362 / 664 | Rendered |
| 47 | tee | converging-crew-seam | — | 361 / 632 | Rendered |
| 48 | tee | converging-crew-seam | — | 362 / 680 | Rendered |
| 49 | tee | source-alpha | right cuff | 355 / 642 | Rendered |
| 50 | tee | source-alpha | left cuff | 328 / 605 | Rendered |
| 51 | tee | source-alpha | left cuff | 322 / 607 | Rendered |
| 52 | tee | converging-crew-seam | left cuff, right cuff | 339 / 608 | Rendered |
| 53 | tee | source-alpha | — | 325 / 602 | Rendered |
| 54 | tee | source-alpha | — | 321 / 588 | Rendered |
| 55 | tee | source-alpha | — | 324 / 594 | Rendered |
| 56 | strapless | source-alpha | — | 410 / 675 | Rendered |
| 57 | strapless | source-alpha | — | 404 / 661 | Rendered |
| 58 | strapless | source-alpha | — | 407 / 666 | Rendered |
| 59 | strapless | source-alpha | — | 405 / 690 | Rendered |
| 60 | strapless | source-alpha | — | 403 / 680 | Rendered |
| 61 | strapless | source-alpha | — | 418 / 631 | Rendered |
| 62 | tank | source-alpha | — | 429 / 729 | Rendered |
| 63 | tank | source-alpha | — | 428 / 725 | Rendered |
| 64 | tank | source-alpha | — | 426 / 711 | Rendered |
| 65 | tank | source-alpha | — | 429 / 716 | Rendered |
| 66 | tank | source-alpha | — | 434 / 709 | Rendered |
| 67 | tank | source-alpha | — | 426 / 718 | Rendered |
| 70 | flared | source-alpha | — | — | Rendered |
| 72 | straight | source-alpha | — | — | Rendered |
| 73 | shorts | source-alpha | — | — | Rendered |
| 74 | camisole | strap-ridges | — | 423 / 866 | Rendered |
| 75 | tank | source-alpha | — | 446 / 761 | Rendered |
| 76 | camisole | source-alpha | — | 423 / 758 | Rendered |
| 77 | tee | converging-crew-seam | — | 350 / 637 | Rendered |
| 78 | — | — | — | — | Failed. One sleeve overlaps the torso or hides its underarm. Lay both sleeves clear of the body. |
| 79 | tee | source-alpha | — | 343 / 902 | Rendered |
| 80 | — | — | — | — | Failed. Both underarms must be visible. Spread the sleeves apart on a flat surface. |
| 81 | tee | source-alpha | — | 338 / 892 | Rendered |
| 82 | — | — | — | — | Failed. Both sleeves must be visible and separated from the torso. |
| 83 | tee | source-alpha | — | 329 / 825 | Rendered |
| 84 | strapless | source-alpha | — | 403 / 897 | Review. hem curvature, hem displacement |
| 85 | tee | source-alpha | — | 328 / 807 | Rendered |
| 86 | — | — | — | — | Failed. Two intact shoulder straps could not be located. Use a front-facing image with both straps visible. |
| 87 | tee | source-alpha | — | 327 / 761 | Rendered |
| 88 | tee | source-alpha | — | 331 / 791 | Rendered |
| 89 | tee | source-alpha | — | 329 / 753 | Rendered |
| 90 | — | — | — | — | Failed. Both sleeves must be visible and separated from the torso. |
| 91 | strapless | source-alpha | — | 408 / 829 | Rendered |
| 92 | — | — | — | — | Failed. Both sleeves must be visible and separated from the torso. |
| 93 | tee | source-alpha | — | 322 / 803 | Rendered |
| 94 | — | — | — | — | Failed. Both sleeves must be visible and separated from the torso. |
| 95 | — | — | — | — | Failed. A shoulder seam could not be located above the underarm. |
| 96 | — | — | — | — | Failed. The fitting mesh would stretch a garment region too far. |
| 97 | — | — | — | — | Failed. Both sleeves must be visible and separated from the torso. |
| 98 | — | — | — | — | Failed. Both sleeves must be visible and separated from the torso. |
| 99 | tee | source-alpha | — | 316 / 636 | Review. neck exposure |
| 100 | — | — | — | — | Failed. Both sleeves must be visible and separated from the torso. |
| 101 | — | — | — | — | Failed. Both sleeves must be visible and separated from the torso. |
| 102 | — | — | — | — | Failed. One sleeve overlaps the torso or hides its underarm. Lay both sleeves clear of the body. |
