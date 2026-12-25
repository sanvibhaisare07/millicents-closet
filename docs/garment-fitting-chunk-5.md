# Natural fitting study

## A — Baseline

The brief arrived without a separate screenshot. The closest available case is
the saved charcoal crew-neck top (wardrobe label Charcoal Blouse) with Grey Jeans.
I captured it first in Studio, then checked the 13 other saved tops.
The fitted image uses the current 780 × 2016 hair-back-v3 base (SHA-256
d4f498e4a2b4ed74ff5a14dc4f6e38addfe7fd3d0d0523be5020fb538748b0c9).

* Input and recognition. The wardrobe keeps original, processed RGBA, mask and
  recognition data separately. The 240 × 210 photo has only 171 × 115 pixels
  of opaque detail, a dark back collar and a slightly curved hem. Its outline
  is clean enough to use. The coarse subtype is misleading, though the
  silhouette and sleeve landmarks correctly select the tee geometry.
* Structure and deformation. The wearable surface feeds source landmarks and
  proportions to a shared torso and two radial sleeve meshes. The measured
  drop is 0.977 and the length ratio is 1.305. At the shoulders the target
  spans x 215–544 at y 355. The deep armhole pushes the nominal bust row to
  y 663, well below anatomical bust y 479. This couples torso volume and
  hem depth to the sleeve opening. The wide projecting cuffs, abrupt shoulder
  turn and short straight sides are primarily geometry problems.
* Visibility and finish. The neck sits at y 332, the middle hem at y 716.
  Bust coverage passes and maximum reported distortion is 1.692. These checks
  miss the visual stiffness. Premultiplied sampling limits edge contamination,
  but cannot restore lost stitch detail or separate a back collar by itself.
  The body and hair masks preserve depth at the head. The independent top
  covers the jeans with no contact shading at the waist. Flat lighting and
  edge softness contribute to the pasted appearance.
* Verification. Studio requests cached versioned fits per garment and layers
  them over the calibrated base. Compare both standalone layers and the
  composed outfit when changing a profile. Existing geometry tests and
  inspection overlays check continuity, anatomical targets, alpha and stretch.

The archived evaluation has 94 separates (77 passes, three warnings and 14
failures) and nine additional one-piece/outer layers. I reproduced all 14
failures. Ten show complete items including joined and hanging sleeves,
foldover necklines and one low-contrast tank. Two detail shots, one cropped
on-model image and one collage lack a reliable complete outline. Keep those
as negative controls. This set is separate from the 17 saved wardrobe items.

## B–F — From source panels to a dressed avatar

The fitted layer still samples the user's photograph with premultiplied alpha.
Its independent mask, source measurements, pose landmarks, structural inferences
and validation results travel with the fit. The photographic surface stays
separate from the artist's base and from every other garment.

* **Construction and length.** Ten style priors cover body-hugging, fitted,
  slim, regular, relaxed, loose, oversized, boxy, flared and structured cuts.
  Eleven local allowances give shoulders, torso, arms and legs different
  amounts of space. The solver combines relevant allowances with measured
  spans, minimum coverage and garment-specific constraints. Some are descriptive
  only for a given family. The estimated hem is independent of the width
  preference. The worker reports a nearest anatomical length, visible
  measurements, evidence and uncertainty. Fabric, stretch and stiffness
  are appearance hints. Unknown properties remain unknown.
* **Anatomy and drape.** A hanging sleeve needs an identifiable cuff on each
  side and a complete central body. Two arm panels meet the torso at the
  shoulder and underarm. Rails turn at the elbow and meet the wrist along
  local arm axes. A separate off-shoulder seat follows the upper arms.
  A low opening no longer serves as the only control for the chest.
  The loose-shirt solver redistributes vertical stretch, retains the source
  hem and relaxes the lower width towards a vertical hang. The centre rails
  reduce skew of prints, plackets and folds. This is a front-view 2D
  approximation. There is no physical cloth simulation.
* **Visible fabric.** Matching bottom-connected wedges reveal gaps between
  dark sleeves and the body. For a low-contrast tank, use colour differences
  relative to the measured border, reject shadows, locate the front scoop
  and validate both straps. Only the temporary surface loses pixels.
  The surface detector checks collar seams, tags and facing lapels.
  Keep alpha-aware sampling, source edge cleaning, body and hair visibility,
  and optional contact shadow on a top over a bottom. The shadow can be
  disabled on Avatar. No folds, colours or replacement pixels are generated.
* **Waist.** The bottom contributes the measured edge, an optional band depth
  from sustained seam contrast and high, mid, low or uncertain rise.
  The jeans' band estimate is 27 fitted pixels. The black trousers have
  insufficient contrast for a depth estimate. Automatic, untucked and fully
  tucked modes keep independent layers. Crops stay at their original length.
  The tuck follows the band and preserves the outer sleeves. Wide corners
  taper below the cuff. A convincing front tuck would need additional
  fabric geometry and is unavailable.

## G–I — Coverage and limitations

| Original failure | Current result | Evidence or action |
| --- | --- | --- |
| 78, 82 | Review | Detail crops need the full outline, including both sleeves and hem. |
| 80 | Review | A person and cropped sides obscure the boundary. Use an isolated front view. |
| 86 | Passed | The tank separates from the pale wall and its shadow. Both straps remain. |
| 90 | Passed | The collared shirt now follows both arms. Edge softness remains. |
| 92 | Rejected | The collage has no single reliable foreground. Supply one garment. |
| 94, 95 | Passed | Two long sleeves with bottom-connected gaps and back labels. Small underarm notches remain. |
| 96 | Passed | Foldover band rests across both arms. The buckle remains visible. |
| 97 | Passed | Two cuffs extend below an independent hem. Recognition now selects an off-shoulder top instead of a skirt. |
| 98 | Passed | Dark pullover retains volume and separate cuffs. A small point remains near the hem. |
| 100, 101 | Passed | Ribbed knit and light sweatshirt with hanging cuffs. |
| 102 | Rejected | A bent arm covers the side and lower seam. Lay both cuffs beside the body. |

These numbers refer to the 4E evaluation, not wardrobe IDs. All nine recovered
cases passed again using fresh segmentation and the application's profile
routing. The dominant category scores are retained even if independent
silhouette evidence changes the proposed type. Some are recognized only as
long-sleeved tops. A new automatic prediction does not overwrite an existing
wardrobe correction.

The checked photographs include short, fitted, relaxed, printed, ruched
and cropped tops, tanks, camisoles, strapless tops, foldover tops, straight
and fitted jeans, wide and formal trousers, cargo pants, denim and tailored
shorts, and straight and tiered skirts. Explicit straight cuts, cuff tapers
and pleat volume have distinct constraints. The catalog is broader than
the photograph set. Mom jeans, jogger cuffs, bootcut, flare, leggings and
other unrepresented cuts still need dedicated photo checks.

Two dark dresses were inspected. A single grid connects neck, torso, waist
and skirt. One has a high solid edge, possibly a rear view, and the other
has a pleated body with a label inside the neck opening. The former's
front detail cannot be inferred. Jumpsuits and rompers share the exact
waist rail with the lower mesh. Tests use constructed masks for these
families. Dungarees can keep an independent inner top in either selection
order and on restoration. Their strap fit is unverified.

Seven real outer garments were inspected over a tee and jeans, including
denim, leather, blazer, puffer, trench and long coats. Six showed paired
lapels, one a zipped standing collar. The opening detector distinguishes
a sustained gap from continuous cloth and uncertainty. The inner layer
is clipped to the coat outline and the outer gets a small, reversible
width allowance for bulky tops. No state switching is offered. There was
no usable fully open jacket or cardigan for a dress or inner-top photo
test. Open panels were tested on a transparent test shape only.

## J–K — Corrections and inspection

In Studio, select a garment and open **Filter garments**. Under **Fit this
outfit**, open the garment to change position, overall scale, width,
length or rotation. Save or reset the correction. When both separates
are present the top mode is also available. The browser stores approved
corrections locally by garment, ordered outfit, mode, avatar, algorithm,
profile and fit revision. Rebuilding or editing a fit can intentionally
make a previous correction inapplicable. These settings do not sync across
devices. Adjustments are bounded layer transforms. Large offsets can
misalign an outfit mask. Source landmark corrections remain available via
the existing fitting endpoint for compatible profiles.

Wardrobe's **More garment details** adds sleeve construction and waist rise
alongside the existing editable fit, length and structural fields. The
additive SQLite migration invalidates fits on relevant changes. Cache
versions are natural-v7, continuous-v1 and outer-v4. The local update
backed up the database and retained all 17 records. Regenerating the 17
previews preserved all 68 original, processed, mask and thumbnail hashes.

The local development inspector accepts a previous preview with
`--baseline`, a wardrobe record with `--metadata`, and optionally an
inspected bottom with `--bottom` and `--tucked`. It shows the original,
masks, wearable surface, source and target meshes, support points, estimates,
triangle stretch, pre- and post-occlusion layers, waistband overlap and final
avatar. The inspector and comparison images are local only.

## L — Validation

* **Automated.** 80 Python tests and 23 app tests passed. TypeScript,
  ESLint and the production build passed. All 103 archived cases were run.
  Among 94 separates, 86 passed, three rendered with warnings and five
  remained rejected. This recovered nine previously rejected cases without
  any new rejected cases. The two dresses and seven outer layers rendered
  and were individually rerun with their updated profiles. Their existing
  checks differ from the separates' quality gate.
* **Review.** Cases 31 and 99 flag neck exposure. Case 84 retains the
  diagonal hem but its centre misses the nominal target by about 33 px.
  For the nine recovered cases the visible centre hem deviated by at most
  3.5 px. The maximum local stretch ratio across these was 3.571.
  Numeric checks identify poor fits but cannot certify realism.
* **Visual.** Captured all 14 saved tops in Studio before and after,
  beginning with the charcoal tee and straight jeans. The tee's centre
  neck moved from y 332 to 341, its hem remained at 716, and the sleeve
  openings turn towards the arms. The change is modest. The loose silhouette
  still looks stiff in places. The ratio of maximum to minimum local
  stretch increased from 1.692 to 1.790. Checked the sage loose and ruched
  tops, fitted stripes, black and cream camisoles, black tank, contrast-trim
  crop and black trousers. Verified the mode switch, save, reload, reselection
  and reset in a separate browser session.
* **Outfits.** Visually checked independent layers for the original tee
  with straight jeans, fitted stripes with wide trousers, a ruched crop
  over high-rise trousers, a camisole and tiered skirt, sweater and
  trousers, white button-up and formal trousers, tank and shorts, and long
  sleeves with a straight skirt. Also checked the tee tucked into jeans
  and all seven coats or jackets with the tee and jeans. Wide-leg denim,
  an open jacket with a dress and an open cardigan with a top are unverified.
* **Missing evidence.** The available cardigan and wrap-top cutouts lack
  usable body pixels. No reliable complete photographs were available for
  every catalog entry, including bodysuits, dungarees, jumpsuits, rompers,
  halter and single-shoulder constructions, or all sleeve and skirt styles.
  Do not infer full support from routing or a constructed test mask.
* **Next checkpoint 5L.3.** Retest the five rejected cases with complete
  isolated views, evaluate the three warnings, and compare open-front and
  one-piece fits on real photos. Prioritize the remaining shoulder corners,
  pale edge halos, ribbed folds and tucked side transitions before widening
  the supported catalog.

### Files and dependencies

No dependencies changed. The following source, migration, test and
documentation files changed. Local comparison images, diagnostic pages
and the wardrobe backup remain outside version control.

- `app/studio/studio.css`
- `components/studio/Avatar.tsx`
- `components/studio/FitControls.tsx`
- `components/studio/Stage.tsx`
- `components/studio/Studio.tsx`
- `cv_service/fitting/bodice.py`
- `cv_service/fitting/construction.py`
- `cv_service/fitting/diagnose.py`
- `cv_service/fitting/engine.py`
- `cv_service/fitting/hanging.py`
- `cv_service/fitting/lapels.py`
- `cv_service/fitting/lower.py`
- `cv_service/fitting/occlusion.py`
- `cv_service/fitting/proportions.py`
- `cv_service/fitting/sleeve_mesh.py`
- `cv_service/fitting/spill.py`
- `cv_service/fitting/surfaces.py`
- `cv_service/fitting/wearable.py`
- `cv_service/pipeline.py`
- `cv_service/tests/test_construction.py`
- `cv_service/tests/test_fitting.py`
- `cv_service/tests/test_hanging.py`
- `cv_service/tests/test_lower.py`
- `cv_service/tests/test_pipeline.py`
- `cv_service/tests/test_spill.py`
- `docs/garment-fitting-chunk-5.md`
- `lib/fitting/engine.json`
- `lib/fitting/taxonomy.json`
- `lib/studio/adjustments.ts`
- `lib/studio/outfits.ts`
- `lib/studio/wardrobe-contract.ts`
- `lib/wardrobe-server/fitting.ts`
- `lib/wardrobe-server/repository.ts`
- `prisma/migrations/20261224000100_fit_overrides/migration.sql`
- `prisma/schema.prisma`
- `tests/studio-outfits.test.mjs`
- `tests/wardrobe-scenario.mjs`
