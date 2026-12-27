# Millicent’s Closet | Phase 6 implementation report

[21 implementation commits](https://github.com/sanvibhaisare07/millicents-closet/compare/3af9c0c...873daa7) · [Release snapshot 873daa7](https://github.com/sanvibhaisare07/millicents-closet/tree/873daa7) · [Technical log and reproduction steps](phase-6.md)

**All 58 saved garments returned a fitted preview in Studio.** The structural repairs raised automated passes from 83 to 101 across the same 108 records. The wider evaluation still stopped on 86 of 312 records. No preview has recorded human approval.

The next priority is to review the changed fits and improve recognition of isolated garments. An upload can still require a category decision even when the same photo already fits with a confirmed wardrobe category.

## What changed for the wearer

| Problem | Implementation | Observed result |
| --- | --- | --- |
| A floral corset acquired sleeves and a sweetheart neckline failed the strap check. | The fitter uses the detected attachment, cup outline, underbust and waist. It stops widening the fabric before a pointed hem. | The floral corset stays off the arms. The sweetheart notch and burgundy waist shaping remain visible. |
| Tanks, halters and decorative ties inherited the same two-strap requirement. | Neck bands, single shoulders, cold shoulders, folded bands and puff sleeves use different supports. A continuous knit collar gets a second check before a wearer rejection. | The mock neck and halter leave the shoulders bare. Ties remain attached around the cold-shoulder openings. |
| Slips sat below the bust and the black ruffled dress lost part of its outline. | The fitter locates the front neckline and narrowest waist region separately from the skirt. Below the hips it preserves the relative widths of the two sides. | The inspected slips cover the base bra. The black diagonal ruffle renders. The existing tiered dress fit is retained. |
| A pointed corset left rectangular tabs over shorts when tucked. | A full tuck follows the measured waistband. The top and bottom remain separate layers. | The pockets stay visible and the tip can still hang free in automatic mode. The comparison set covers 14 outfit views. |
| A valid cardigan could fail to save, and retries could repeat identical errors. | The server validates visible control points and construction-specific rows. Changes to relevant inputs invalidate cached fits. | Studio names the affected garment and distinguishes a missing preview from a photo or metadata problem. |

The original avatar and four garment categories remain in place. The local recognition pipeline records observed construction separately from a supplied label. Fresh analysis separates burgundy from chocolate more reliably on the inspected sample. Warm sage can still read as olive. Saved names and user corrections were preserved.

## How to read the results

| Evaluation | Earlier passes | Final passes | Change |
| --- | ---: | ---: | ---: |
| Original Phase 6 collection, from the first audit | 138/233 | 154/233 | +16 |
| Saved wardrobe, from the structural baseline | 50/58 | 58/58 | +8 |
| Catalogue imports, from the structural baseline | 33/50 | 43/50 | +10 |
| Wardrobe and catalogue combined | 83/108 | 101/108 | +18 |
| Full evaluation | No matched baseline | 226/312 | 86 stopped |

These groups overlap. The 312 records represent 254 distinct photos by file content. The evaluator keeps saved wardrobe records separate from imports of the same images. It uses stored cutouts for the wardrobe. The last sleeve retest reused the preceding recognition run. The 21 catalogue examples absent from the wardrobe produced 16 passes and were available during development. They do not establish performance on unseen photos.

The first Phase 6 corrections recovered 22 cases and blocked six previously accepted images containing a wearer. That produced 154 passes. All 154 previews remained pixel-identical through the later structural work. The structural comparison recorded 22 changed previews with images on both sides, including some that had passed the old checks. A geometry check alone cannot detect every visible defect.

## Verification and cost

- The recorded release checks passed 106 Python tests, 25 application tests, TypeScript, lint and the production build. Studio returned HTTP 200. All 58 preview requests returned PNGs at the expected versions.
- The local backup check preserved 58 database rows. All 232 stored originals, cutouts, masks and thumbnails retained their checksums.
- On the same 83 baseline successes, median fitting time rose from 663 to 864 ms. The 95th percentile rose from 931 to 1,342 ms. Other checks ran concurrently. These times exclude recognition, queueing and browser display.
- On the archived reference labels, broad category matches stayed at 98/133. Exact subtype matches rose from 54/126 to 57/126. One confident broad prediction was wrong. All eight unsupported controls were rejected.

## What remains

| First stage that stopped | Historical | Catalogue | Total |
| --- | ---: | ---: | ---: |
| Recognition or category review | 56 | 6 | 62 |
| Front surface extraction or wearer check | 20 | 0 | 20 |
| Landmark detection | 2 | 1 | 3 |
| Segmentation | 1 | 0 | 1 |
| **Total** | **79** | **7** | **86** |

The earlier 79 stops include ten apparently isolated garments. Seven stopped at classification, one denim outline was too small, one skirt had ambiguous leg separation and a sweatshirt hid an arm seam. The remaining images appeared to show 61 worn or multi-piece views, five accessories or shoes, two close-ups and one collage. These are visual observations, separate from the recorded failure stages.

Six fresh catalogue imports need category review. They are the tiered camisole, black bodycon dress, long-sleeve dress, lace maxi skirt, satin midi skirt and button-down shirt. A seventh, the ruched camisole, has a cropped right strap. The shirt fits using its saved wardrobe category.

Remaining visible concerns include collar lining, pale edge residue, one clipped olive cuff and uncertain length on long-strapped garments. The fitter cannot recover fabric outside the photo. Open outerwear, complex one-piece garments and sheer fabric need more examples.

## Recommended next checkpoint

1. Review the 22 changed previews at the neckline, bust, cuffs and waist. Record acceptance or a specific defect against the exact preview so a later render cannot inherit approval.
2. Label the ten isolated historical cases and seven catalogue stops. Separate category errors from missing fabric and mark visible sleeve seams before changing the mesh again.
3. Repeat timings without concurrent jobs and evaluate a new set of photos held out from development. Retain the 154 historical renders as regression controls.

## Implementation and evidence

| Checkpoint | Main changes | Commits |
| --- | --- | --- |
| 6A through 6C3 | Audit, evaluation, wearer detection, seams, colour and shape evidence | `8599b51` through `1b9bc48` |
| S1 through S3 | Matched baseline, construction properties, mask cleanup | `048fa3d`, `475546f`, `9f7131d` |
| S4 through S6 | Bodice and dress panels, arm visibility, cache and retry handling | `731e8b4`, `dac8d61`, `72fb33e` |
| S7a through S7c | Cuff validation, waistband overlap and regression reporting | `4060877`, `5500d67`, `873daa7` |

See the [construction detector](../cv_service/structure.py), [regional deformation](../cv_service/fitting/contours.py), [visibility rules](../cv_service/fitting/occlusion.py), [Studio layering](../lib/studio/outfits.ts), [fitting repository](../lib/wardrobe-server/fitting.ts) and [comparison generator](../cv_service/fitting/structural_report.py).

Private evidence stays in `.millicent-data/phase6/structural/`. Open `structure.html` for the visual comparisons and `index.html` for the full collection. The matched counts, stage totals and label scores are in `changes.json`, `counts.json` and `recognition.json`. The repository copy excludes wardrobe photos and identifiers.
