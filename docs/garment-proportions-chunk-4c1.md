# Garment proportions and coverage · Chunk 4C.1

## What changed on the doll

The brief arrived without new screenshots. The two traced items are the matching scoop tank and contrast-bound bow tee in the local wardrobe. Measurements use the current 780 × 2016 PNG, with y increasing downwards. Both items have a 240 × 210 processed canvas, no saved length and no manual landmarks. The Studio comparison uses the same photo key, avatar, viewport and layer rectangle before and after. Each of the 14 new preview revisions differed from its old revision.

| Measurement | Fitted black tank | Contrast-trim crop tee |
| --- | --- | --- |
| Stored subtype and route | Tank Top → tank | Unspecified → auto → tee |
| Visible width × height | 110 × 147 | 166 × 92 including sleeves |
| Shoulder span, bust, waist, hem in source pixels | 85.5, 108, 86, 104 | 97, 101, 96, 94 |
| Shoulder, neckline, center hem y in source | 54, 79, 182 | 64, 79, 151 |
| Shoulder-to-hem, front neckline-to-hem | 128, 103 | 87, 72 |
| Length estimate | Regular, moderate confidence | Cropped, moderate confidence |
| Shoulder control y before → after | 378 → 380 | 334 → 334 |
| Neckline control y before → after | 433 → 438 | 350 rear → 375 front |
| Bust control y before → after | 479 → 479 | 497 → 497 |
| Waist control y before → after | 587 → 620 | 525 → 539 |
| Hem control y before → after | 655 → 704 | 554 → 582 |
| Visible bounds before → after, width × height | 254 × 334 → 254 × 387 | 453 × 245 → 453 × 282 |
| Visible bottom before → after, exclusive | 673 → 726 | 572 → 609 |
| Target center hem → measured center hem y | 724.09 → 725 | 600.89 → 603 |
| Maximum triangle anisotropy before → after | 1.832 → 1.659 | 1.342 → 1.494 |

**Tank.** The old bust station at source y=100 was 107 pixels wide. Below that row the engine used the bust width multiplier 241 × 1.04 / 107 = 2.3424 on both axes. The hem control at y=175 landed at 479 + 75 × 2.3424 ≈ 655. The last fabric reached only the lower abdomen, above the navel. The narrow waist and widening lower edge suggest a regular tank. Shoulder and bust sampling now use local spans. The new source bust station is y=97. The central edge and neckline give a strap-adjusted ratio of 1.3452. The lower torso expands to the upper hip without increasing bust width or lengthening the 25-pixel source straps. The neckline remains open and the fitted waist is visible.

**Tee.** The old calculation clamped scaled total height to 223–415 and capped the vertical scale at the bust width multiplier or the available room to y=829. The clamps did not bind on this particular tee. Its 2.5825 width multiplier yielded a short hem and left no independent length target. The sleeve join also depended on total height. A 32-pixel side seam, 87-pixel shoulder drop to the edge and ratio of 0.9025 support a genuine crop. The shoulder, bust, underarms and cuff centers stayed fixed in this comparison. The bottom moved down while leaving the waist exposed. Front trim, sleeve trim and bow remain visible. The original dark bridge across the collar was opaque interior cloth between two bindings.

Both failures arose upstream of the browser. Neither item had been classified as micro-cropped. The prior profiles were appropriate. Neither transparent padding, frontend resizing, stale artwork nor an inverted mesh explains these results. The inspected base anchors were usable, but the previous fitter had no anatomical hem ranges.

## Geometry and structural evidence

The overlay checks the booted PNG against neck base 332, shoulder 343, bust 479, underbust 527, upper abdomen 573, waist 630, navel 690, upper hip 710, hip 771, full hip 896, lower hip 950 and upper thigh 1030. Added abdomen, navel and full-hip references and moved the lower-hip guide off the widest hip. The painting is unchanged.

The six interpolated ranges are micro-cropped 533–573, cropped 573–618, waist 618–660, regular 660–771, hip 771–896 and longline 896–1030. Dimensions come from opaque spans, the central hem median, strap or shoulder-to-body proportions, underarm depth and side seams. Side ties and flared trim can extend below the center. A manual length constrains the target within its band. Automatic recognition influences nearby ranges only. Ambiguous outlines retain a working target with an unknown length. These estimates describe visual proportions and cannot establish physical size.

Each garment retains its subtype, resolved family, length evidence, confidence, sleeve and neckline hints, shoulder coverage, silhouette, fit, hem shape and separate source measurements. Missing measurements remain null. The mesh uses separate constraints for straps, waist shaping, hip clearance and sleeve panels. Dropped or boxy shirts retain ease, deep sleeve seams move toward the outer shoulder and long-sleeve reach uses sleeve measurements relative to torso width. Ruching, corset seams and peplum folds remain photographed texture and outline. The engine does not model their construction in 3D.

The inspector reports horizontal and vertical triangle scales relative to bust scale, aspect change and anisotropy. Tank torso horizontal 0.938–1.000, vertical 1.242–1.246. Tee torso horizontal 0.989–1.000, vertical 1.000–1.494. The added tee stretch is below the bow. Alternate triangle splits and sleeve bends are evaluated where supported. Foldovers, severe distortion, insufficient bust and gross hem errors reject a fit. Coverage checks count openings and detached regions, compare curvature, and check shoulder or strap contact, outer shoulders, sleeves, exposed neckline and expected torso bands. Bare shoulders, sleeveless arms, asymmetric hems and exposed midriffs have exceptions. Review flags are diagnostics. Geometric checks cannot certify stripes, prints or realism.

## Occlusion, persistence and inspection

The bow tee has two contrasting arcs converging toward the sides. Only this paired-binding pattern qualified for separation, on two versions of the same tee. The rear mask contains 469 source pixels at half opacity or greater on the wardrobe item. The fitter subtracts that alpha from a copy and projects the front seam. Single rims, parallel stripes, open fronts and ambiguous interiors keep their original alpha. Slight edge stepping is visible at high magnification. Interior tags, V-neck backing and opaque rear straps or linings cannot always be separated from a single photograph.

The current PNG contains rear hair, a neutral bra and briefs, and exposed skin at the midriff. Studio draws the base once, then independently masked garment layers. The existing face and hand protection stays active. No obsolete hair layer was present in the running app. Hair tips remain visible in genuine arm-to-torso gaps and below short side seams. No separate hair matte or replacement skin exists. Low or very sheer necklines can still show the embedded base. The inspector shows visible base including hair, and marks this limitation. No skin, background or hair pixels were synthesized.

Upper profiles use `upper-proportions-v4`. A migration marks structural edits stale and cancels old leases. Source-compatible corrections survive refitting. Old revision URLs are rejected. No schema duplication, upload, renaming or outfit migration was required. A verified backup preceded the local migration. The refresh preserved all 14 garment records and 56 stored files. Photos and screenshots stay private.

Run `python -m cv_service.fitting.diagnose PROFILE processed.png mask.png OUTPUT --original ORIGINAL --metadata result.json` from the project environment. Use `--landmarks` for source corrections. Open the local index.html to compare 12 views including masks, control points, guide lines and the composite. The evaluator can also export a private run with `python -m cv_service.fitting.evaluate OUTPUT`.

## Evidence and limitations

Edge captured the 14 wardrobe items before and after in Studio at the same scale. The local comparison sheets use identical crops of those screenshots. The other cases use the actual saved mask and processed pixels composited on the same avatar. The 74 current cases plus 29 historical inputs include repeated photos and imperfect masks. All 86 previously renderable cases still rendered, including 68 of 85 upper inputs and 18 other layers. Seventeen older inputs were rejected in both runs. Render counts measure continuity only. High collars, ambiguous length, interior tags and some patterned seams still need visual judgment.

No independently verified isolated micro, cropped, waist-length or longline tank, micro, cropped or confirmed longline camisole, micro or confirmed longline tee, distinct bustier, halter, cropped sweater or separate peplum top was available. The longer lace camisole, short fitted tees, ruched strapless styles and flared corset are useful related examples. They cannot establish the missing labels. The foldover top, long-sleeved crop and sweaters remain failed attempts. Six synthetic shirt masks separately tested length mechanics and are excluded from the photo totals.

## Checks and files

50 Python tests and 18 Node tests passed. ESLint excluding private data, TypeScript no-emit and the production webpack build passed. An isolated Edge run checked 20 garments, saved outfit layers, resizing, reload, reset, dress replacement and unchanged preview revisions and bytes after restart.

Changed files in this milestone include `lib/fitting/{avatar,engine}.json`, `lib/wardrobe-server/fitting.ts`, `prisma/migrations/20261223000100_fitting_structure/migration.sql`, `cv_service/worker.py`, `cv_service/fitting/{calibration,coverage,diagnose,engine,evaluate,landmarks,mesh,proportions,sleeve_mesh,surfaces}.py`, `cv_service/tests/{test_fitting,test_proportions,test_surfaces}.py`, `tests/wardrobe-scenario.mjs` and this report. No Studio layout or artwork changed in this milestone.

## Individual photo results

The first 14 are live wardrobe rows. Cases 14–73 use saved recognition and routing. Cases 74–102 use historical masks with assigned fitting profiles, so they do not test recognition. A question mark means the target band is provisional. Bottom is the exclusive alpha boundary, including ties and cuffs. The center hem is the better torso measurement. A dash indicates an inapplicable or unavailable measurement.

| Case | Stored subtype | Profile | Length | Center y | Bottom before → after | Visual check or reason |
| --- | --- | --- | --- | --- | --- | --- |
| 0 | Camisole | camisole | regular | 706 | 658 → 707 | Cream cowl and thin straps retained, soft edges |
| 1 | Camisole | camisole | regular | 696 | 651 → 698 | Draped V and straps intact, double strap texture remains |
| 2 | Tank Top | tank | regular | 725 | 673 → 726 | Scoop and shaped waist, upper hip covered |
| 3 | Tank Top | tank | regular | 712 | 667 → 713 | Lace and bow retained |
| 4 | Tank Top | tank | regular | 716 | 668 → 718 | Horizontal stripes follow waist |
| 5 | unspecified | tee | cropped | 607 | 584 → 620 | Lettuce edge and cuffs remain |
| 6 | Tank Top | tee | cropped? | 615 | 590 → 619 | Raglan seams retained despite tank label |
| 7 | Tank Top | tee | cropped | 600 | 584 → 624 | Side ties kept, interior tag visible |
| 8 | unspecified | tee | cropped | 603 | 572 → 609 | Front binding exposed, bow retained |
| 9 | unspecified | tee | regular | 706 | 680 → 726 | Loose stripes bend at dropped seams |
| 10 | Blouse | tee | regular | 687 | 672 → 702 | Full sleeves, high neck (neck exposure) |
| 11 | unspecified | tee | regular | 710 | 684 → 734 | Pocket and boxy ease retained |
| 12 | Strapless Top | strapless | regular? | 666 | 612 → 667 | Ruching intact near length boundary |
| 13 | Tank Top | tank | regular | 729 | 674 → 731 | Ribbing and scoop preserved |
| 14 | Denim Jacket | outer | — | — | 845 → 845 | Rendered, outside upper analysis |
| 15 | Leather Jacket | outer | — | — | 863 → 863 | Rendered, outside upper analysis |
| 16 | Coat | coat | — | — | 915 → 915 | Rendered, outside upper analysis |
| 17 | Coat | coat | — | — | 839 → 839 | Rendered, outside upper analysis |
| 18 | Coat | coat | — | — | 1174 → 1174 | Rendered, outside upper analysis |
| 19 | Coat | coat | — | — | 1317 → 1317 | Rendered, outside upper analysis |
| 20 | Trousers | pants | — | — | 1765 → 1765 | Rendered, outside upper analysis |
| 21 | Denim Shorts | shorts | — | — | 959 → 959 | Rendered, outside upper analysis |
| 22 | Jeans | pants | — | — | 1766 → 1766 | Rendered, outside upper analysis |
| 23 | Jeans | pants | — | — | 1766 → 1766 | Rendered, outside upper analysis |
| 24 | Trousers | pants | — | — | 1767 → 1767 | Rendered, outside upper analysis |
| 25 | Trousers | pants | — | — | 1736 → 1736 | Rendered, outside upper analysis |
| 26 | T-shirt | tee | regular | 741 | 695 → 742 | Crew binding and interior tag visible |
| 27 | T-shirt | tee | regular | 714 | 671 → 715 | V interior still filled |
| 28 | Blouse | tee | regular | 720 | 678 → 721 | Henley buttons intact, inner label visible |
| 29 | T-shirt | tee | regular | 712 | 664 → 713 | Square opening clear |
| 30 | Blouse | tee | regular | 719 | 672 → 720 | Fitted ribbing retained |
| 31 | T-shirt | tee | regular | 748 | 706 → 749 | Broad sleeves and high neck (neck exposure) |
| 32 | Blouse | tee | waist-length | 640 | 612 → 643 | Short fitted tee reaches waist, inner facing visible |
| 33 | T-shirt | tee | cropped? | 615 | 591 → 622 | Dark short tee near waist boundary |
| 34 | T-shirt | tee | cropped | 607 | 584 → 619 | Scalloped trim retained |
| 35 | T-shirt | tee | cropped? | 615 | 590 → 619 | Raglan panels preserved |
| 36 | T-shirt | tee | cropped | 600 | 584 → 624 | Ruched hem and ties retained, inner label visible |
| 37 | Blouse | tee | cropped | 602 | 572 → 609 | Bow and contrast binding retained |
| 38 | Blouse | tee | regular | 681 | 673 → 708 | Dropped sleeves, high neck (neck exposure) |
| 39 | Blouse | tee | regular | 687 | 677 → 707 | Boxy body, high neck (neck exposure) |
| 40 | Blouse | tee | regular | 703 | 682 → 732 | Loose bottom and high neck (neck exposure) |
| 41 | T-shirt | tee | regular | 706 | 679 → 725 | Stripes bend at sleeve seam |
| 42 | Blouse | tee | regular | 687 | 672 → 702 | Loose shoulder preserved (neck exposure) |
| 43 | T-shirt | tee | regular | 711 | 683 → 734 | Pocket detail preserved |
| 44 | T-shirt | tee | waist-length | 656 | 626 → 658 | Argyle visible, rear rim remains |
| 45 | T-shirt | tee | waist-length | 655 | 625 → 659 | Gingham curves near sleeve seam |
| 46 | Blouse | tee | regular? | 663 | 629 → 669 | Small floral motif preserved |
| 47 | T-shirt | tee | waist-length | 632 | 606 → 638 | Stripes follow torso, rear rim visible |
| 48 | T-shirt | tee | regular | 677 | 641 → 680 | Spots visible |
| 49 | T-shirt | tee | waist-length | 642 | 613 → 645 | Plaid bends at shoulders, inside label visible |
| 50 | T-shirt | tee | cropped | 604 | 582 → 606 | Lettering legible |
| 51 | T-shirt | tee | cropped | 607 | 587 → 608 | College print preserved |
| 52 | T-shirt | tee | cropped | 608 | 587 → 609 | Cherry graphic intact |
| 53 | T-shirt | tee | cropped | 602 | 580 → 605 | Star intact |
| 54 | T-shirt | tee | cropped | 588 | 564 → 590 | Landscape print intact |
| 55 | T-shirt | tee | cropped | 594 | 570 → 595 | Cat graphic intact |
| 56 | Strapless Top | strapless | regular | 675 | 618 → 676 | Draped front retained |
| 57 | Strapless Top | strapless | waist-length? | 661 | 610 → 662 | Bare shoulders, straight hem |
| 58 | Strapless Top | strapless | regular? | 666 | 612 → 667 | Side ruching intact |
| 59 | Strapless Top | strapless | regular | 690 | 630 → 694 | Frill and gathered hem visible |
| 60 | Strapless Top | strapless | regular | 680 | 617 → 682 | Plaid follows shaped waist |
| 61 | Strapless Top | strapless | waist-length | 631 | 597 → 632 | Knot and ties retained, high hem |
| 62 | Tank Top | tank | regular | 729 | 674 → 731 | Pale ribbing and scoop retained |
| 63 | Tank Top | tank | regular | 725 | 673 → 726 | Scoop and waist taper retained |
| 64 | Tank Top | tank | regular | 711 | 666 → 713 | Neck lace and bow retained |
| 65 | Tank Top | tank | regular | 716 | 668 → 718 | Stripes preserved |
| 66 | Tank Top | tank | regular | 709 | 668 → 711 | Square opening clear |
| 67 | Tank Top | tank | regular | 718 | 667 → 719 | Buttons intact |
| 68 | Coat | coat | — | — | 1463 → 1463 | Rendered, outside upper analysis |
| 69 | unspecified | dress | — | — | 1510 → 1510 | Rendered, outside upper analysis |
| 70 | Skirt | skirt | — | — | 1616 → 1616 | Rendered, outside upper analysis |
| 71 | unspecified | dress | — | — | 1560 → 1560 | Rendered, outside upper analysis |
| 72 | Skirt | skirt | — | — | 1503 → 1503 | Rendered, outside upper analysis |
| 73 | unspecified | bottom | — | — | 917 → 917 | Rendered, outside upper analysis |
| 74 | — | camisole | hip-length | 866 | 752 → 869 | Long lace cami, strap kinks visible |
| 75 | — | tank | regular | 761 | 710 → 762 | Square tank, strong flare and possible base edge at neckline |
| 76 | — | camisole | regular | 758 | 690 → 760 | Straight pale cami, soft straps |
| 77 | — | tee | waist-length? | 637 | 760 → 648 | Wide cropped tee near waist, facing visible (neck exposure) |
| 78 | — | tee | — | — | — | Stripe close-up rejected. One sleeve overlaps the torso or hides its underarm |
| 79 | — | tee | hip-length | 876 | 750 → 877 | Tall fitted tee, split collar interior visible |
| 80 | — | tee | — | — | — | On-model fitted tee rejected. Both underarms must be visible |
| 81 | — | tee | hip-length | 858 | 751 → 860 | Loose body, inner label remains |
| 82 | — | tee | — | — | — | Collar close-up rejected. Both sleeves must be visible and separated from the torso |
| 83 | — | tee | hip-length | 800 | 750 → 802 | Graphic and inner label visible (neck exposure) |
| 84 | — | strapless | hip-length? | 897 | 761 → 991 | Asymmetric tip retained, center target unreliable (hem curvature, hem displacement) |
| 85 | — | tee | hip-length | 797 | 753 → 801 | Long striped tee, inner collar visible |
| 86 | — | tank | — | — | — | white tank rejected. Two intact shoulder straps could not be located |
| 87 | — | tee | — | — | — | Premium sweatshirt rejected. The fitting mesh would stretch a garment region too far |
| 88 | — | tee | — | — | — | Stencil sweatshirt rejected. The fitting mesh would stretch a garment region too far |
| 89 | — | tee | — | — | — | Supply sweatshirt rejected. The fitting mesh would stretch a garment region too far |
| 90 | — | tee | — | — | — | button up rejected. Both sleeves must be visible and separated from the torso |
| 91 | — | strapless | hip-length | 829 | 711 → 839 | Corset panels and flare retained, soft photo edge |
| 92 | — | tee | — | — | — | Multi-view collage rejected. Both sleeves must be visible and separated from the torso |
| 93 | — | tee | hip-length | 803 | 807 → 881 | Full sleeve covers shoulders, small underarm artifacts (neck exposure) |
| 94 | — | tee | — | — | — | long sanmar rejected. Both sleeves must be visible and separated from the torso |
| 95 | — | tee | — | — | — | long sanmar 2 rejected. A shoulder seam could not be located above the underarm |
| 96 | — | off-shoulder | — | — | — | off shoulder foldover rejected. The fitting mesh would stretch a garment region too far |
| 97 | — | off-shoulder | — | — | — | off shoulder long rejected. Both sleeves must be visible and separated from the torso |
| 98 | — | tee | — | — | — | oversized sweater rejected. Both sleeves must be visible and separated from the torso |
| 99 | — | tee | waist-length | 636 | 627 → 639 | Puff sleeve reaches shoulders, soft outer edges (neck exposure) |
| 100 | — | tee | — | — | — | ribbed top rejected. Both sleeves must be visible and separated from the torso |
| 101 | — | tee | — | — | — | sweatshirt rejected. Both sleeves must be visible and separated from the torso |
| 102 | — | tee | — | — | — | sweatshirt flat rejected. One sleeve overlaps the torso or hides its underarm |
