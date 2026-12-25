# Fitting audit and implementation record

## A. Active path at f6033ea

* Studio uses WardrobeProvider, useFitting and Avatar. The disconnected retro components and lib/garment-warp.ts do not run here. Editing those transforms cannot fix this renderer.
* The wardrobe repository writes originals separately. The local processor decodes, segments (source transparency or model), classifies and stores a thumbnail, RGBA and paired alpha. Reanalysis can reuse that pair. The fitting worker reads derived pixels, validates mask equality and fits a temporary surface. No reason to re-segment an unchanged original for a mesh correction.
* The job lease checks source, profile, avatar and engine. Structural edits invalidate results. Layer corrections use local storage per outfit revision and mode. Lookbook stores independent references. Uncertainty in analysis and user overrides need to survive routing to the solver.
* There is real silhouette extraction, regional triangular deformation, premultiplied sampling, distortion rejection and cuff occlusion. Some inferred ease is descriptive only. The neckline and hanging paths have different support rules. Bottoms still use a fixed 2.5% sample and flat cap, one hip row and constant shorts widths. The displayed waistband height is measured after deformation. Returns inside leg openings and bands lack evidence. Jumpsuits lose the lower structure on merge. Dresses and coats bypass part of validation.
* The current hash-checked 780 × 2016 doll has rear hair. The foreground mask protects hands and head. Some contour and arm estimates live outside calibration. Studio applies that body mask inside transformed images. Tuck geometry is duplicated in the offline inspector, and automatic mode can put the waistband over a short top. These choices can move occlusion away from the body.
* Existing tests exercise synthetic silhouettes, real cutouts, job persistence, calibration and layer selection. An inspector render is distinct from a Studio capture. The benchmark retains input failures and warnings separately.

The two concatenation paths now share a mesh join that welds coincident source and target vertices on shared rails. Separate photographic panels must agree in both spaces before sharing an index. No raster or pose changes are intended at this checkpoint.
