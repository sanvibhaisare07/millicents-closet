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
