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
