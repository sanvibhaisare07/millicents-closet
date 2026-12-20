# Chunk 4B upper-body garment fitting

## What changed

Studio already rendered a fitted garment as a separate transparent PNG on the booted avatar’s 780 × 2,017 canvas. The worker loaded the processed garment and its matching alpha mask, extracted contour rows, and warped the photograph’s pixels into that layer. Camisoles already used this path. The previous T-shirt mesh moved both sleeves with the torso rows, and the wardrobe API only routed short-sleeve T-shirts to it. The worker reuses the existing stored cutouts, queue, versioned fitted assets, and avatar calibration.

The fitted black and cream camisoles in the existing wardrobe were regenerated from their stored photo pixels and their masks. Both output files matched their existing fitted PNGs byte for byte. The three existing fitted tanks also matched. In a separate test wardrobe, the H&M lace camisole went through upload, segmentation, recognition, fitting, and Studio rendering using the catalogue photograph.

## Independent sleeve deformation

The worker reads the centre-connected torso, the two shoulder and underarm edges, the outline below the bust, and each cuff direction from the alpha mask. Short sleeves use a fan of triangles from the underarm to the measured outside contour and cuff. Long sleeves use cross sections down each sleeve, guided by the avatar’s shoulder, elbow, and wrist. The proximal region follows the shared seam before deforming toward the arm. The worker compares two bend timings and triangulates each strip using the diagonal with lower local distortion. Torso and sleeve vertices match along the shoulder-to-underarm seam. Sleeves draw behind the torso where their fitted layers overlap.

Bust and waist proportions, hem height, and sleeve fullness come from the mask. A lowered seam is available for off-shoulder tops. Corsets with a continuous strapless bodice use the existing strapless profile. The inverse sampler interpolates premultiplied source pixels, so neckline holes, ribbing, prints, and cuff textures retain their source alpha and colour. The worker checks against folded triangles, excessive stretch, output bounds, and source-mask coverage. It withholds a fit when it cannot separate both sleeves or when the proposed warp fails those checks.

Production output is still a garment-only PNG. Studio restores its existing calibrated foreground hair above the garment. The long-sleeve guide ends before the avatar’s hands. The report’s photographed long-sleeve example reaches the lower forearms and retains the ribbed cuffs. Shoulder-edge placement and drape can still differ from a real garment on a body. Accurate sizing, back views, folds hidden in the photograph, and out-of-plane sleeve rotation are outside this fixed-view engine.

## Profile selection and photographs

Studio uses the same sleeved mesh for fitted, loose, and cropped T-shirts, long-sleeved tops, sweaters, sweatshirts, shirts, blouses, and puff-sleeve tops. A reliable sleeve or strap attribute can select a profile when the recogniser leaves a top’s subtype blank. The type controls routing. The mask controls whether there is enough visible structure to produce a fit. A cutout flagged as containing a wearer remains unavailable for fitting.

The primary test batch contained 18 human-sized product photos. Five already had the exact test label. I confirmed the type in the isolated wardrobe for the other 13 before assessing the fitting stage, including some labels that would already have selected the same shared profile. The cropped T-shirt came back as Shirt. The stripe and several knit samples lacked a subtype. The strapless top was sent to review with a Bottoms suggestion, the folded off-shoulder top was called Tank Top, and the long off-shoulder sample was called Skirt. A confirmed label can route the photograph to the correct profile. It cannot repair a merged underarm in the mask.

| Human-sized photograph | Studio result after confirming the type | Fit compute | Source |
| --- | --- | ---: | --- |
| Thin-strap black lace camisole | Ready. Thin straps and lace retained. | 486 ms | [H&M](https://www2.hm.com/en_us/productpage.1330288001.html) |
| Black ribbed tank | Ready. Existing tank profile. | 493 ms | [H&M](https://www2.hm.com/en_us/productpage.1320348001.html) |
| Black strapless top | Ready. Continuous neckline and asymmetric hem retained. | 456 ms | [H&M](https://www2.hm.com/en_us/productpage.1368250002.html) |
| Fitted black T-shirt | Ready. Both short sleeves fitted separately. | 674 ms | [H&M](https://www2.hm.com/en_us/productpage.1329670001.html) |
| Loose black T-shirt | Ready. Wider body and visible short cuffs. | 654 ms | [H&M](https://www2.hm.com/en_us/productpage.1003662002.html) |
| Cropped striped T-shirt | Ready. The hem stays cropped and the stripes run through the sleeve mesh. | 705 ms | [H&M](https://www2.hm.com/en_us/productpage.1277822011.html) |
| SoHo print T-shirt | Ready. The chest print remains visible. | 597 ms | [H&M](https://www2.hm.com/en_us/productpage.1313924009.html) |
| Striped short-sleeve T-shirt | Ready. Main stripe spacing and sleeve cuffs retained. | 589 ms | [H&M](https://www2.hm.com/en_us/productpage.1375894002.html) |
| Fitted long-sleeve ribbed top | Withheld. Both sleeves merge with the torso in the mask. | — | [H&M](https://www2.hm.com/en_us/productpage.1322592003.html) |
| Spread long-sleeve T-shirt | Ready. Each cuff bends below the elbow and stays above the hand. | 788 ms | [Merchology](https://www.merchology.com/products/c6014-comfort-colors-charcoal-tee) |
| Oversized knit sweater | Withheld. Both sleeves merge with the torso. | — | [H&M](https://www2.hm.com/en_us/productpage.1294152002.html) |
| Oversized gray sweatshirt | Withheld. The mask does not separate the sleeve edges. | — | [H&M](https://www2.hm.com/en_us/productpage.1314276016.html) |
| Gray sweatshirt with a folded sleeve | Withheld. The folded cuff crosses the torso and hides the underarm. | — | [Threadcurve](https://threadcurve.com/types-of-sweatshirts/) |
| White button-up shirt | Withheld. The sleeves touch the shirt body. | — | [H&M](https://www2.hm.com/en_us/productpage.1322417005.html) |
| Square-neck puff-sleeve blouse | Withheld. The two underarms could not be separated. | — | [H&M](https://www2.hm.com/en_us/productpage.1336623001.html) |
| Foldover off-shoulder top | Ready. The lowered neckline and wrapped ends remain below the shoulders. | 568 ms | [H&M](https://www2.hm.com/en_us/productpage.1300879004.html) |
| Long-sleeve off-shoulder top | Withheld. The sleeves merge into the torso. | — | [H&M](https://www2.hm.com/en_us/productpage.1301385003.html) |
| Cream boned chiffon corset | Ready. The strapless mesh retains the seams and peplum shape. | 437 ms | [H&M](https://www2.hm.com/en_us/productpage.1373197001.html) |

Eleven of the 18 previews were ready. Successful fits took 437–788 ms on the local Windows CPU, with a median of 589 ms. Those timings include Python decoding, extraction and warping. Upload, recognition, background removal and queue polling run separately. The seven failed fits are limitations on common catalogue poses, particularly when long or voluminous sleeves lie against the body. An overhead photo with both sleeves laid outward gives the engine more reliable evidence. It still may decline a photo if the seam or opening cannot be located.

Three additional crewneck sweatshirt photos were tested directly in the fitting engine after background removal. All three had detectable sleeves. All three were withheld because the bend would stretch parts of the sleeves beyond the mesh limit. These are separate from the 18-photo Studio batch. [Women’s Supply Crew](https://www.ascolour.com.au/wos-supply-crew-4100/) · [Women’s Premium Crew](https://www.ascolour.co.nz/wos-premium-crew-4121s/) · [Stencil United Crew](https://www.ascolour.com.au/stencil-united-crew-5130s/)

## Verification and how to try it

- 28 Python tests and 17 Node tests passed. ESLint and the production build with its TypeScript check passed.
- The browser test verified top replacement, Reset, alignment after zoom and resizing, independent transparent assets, and that a saved outfit survived a reload. Repeated requests after restarting the app and worker returned the same fitting revisions, processing timestamps, and PNG hashes. Studio on port 3000 loaded with the 13 existing garment records present after the update.
- In Wardrobe, upload one front-facing garment with the underarms and cuffs visible. Check the resulting Tops label, then select the item in Studio. For an existing garment you can select the item directly. The newer sleeved profile gets a versioned preview while existing compatible camisole and tank previews keep their current revisions.
- The development diagnostic command below writes the source, mask, source sleeve mesh, target mesh, PNG, and avatar composite. Teal denotes the viewer-left sleeve and ochre the viewer-right sleeve. The browser screenshots and comparison sheet accompany the verification.

```powershell
& .\.venv\Scripts\python.exe -m cv_service.fitting.diagnose tee processed.png mask.png `
  .millicent-data\4b-sleeve-check --original original.jpg
```

## Repository changes

- Added `cv_service/fitting/sleeves.py` and `cv_service/fitting/sleeve_mesh.py` for contour extraction and the articulated mesh.
- Updated `cv_service/fitting/engine.py`, `cv_service/fitting/mesh.py`, `cv_service/fitting/profiles.py`, `cv_service/fitting/diagnose.py`, and `lib/fitting/engine.json`.
- Updated profile routing and fitting validation in `lib/fitting/contract.ts` and `lib/wardrobe-server/fitting.ts`.
- Extended `cv_service/tests/test_fitting.py`, `tests/studio-outfits.test.mjs`, and `tests/wardrobe-scenario.mjs`. Updated the fitting instructions in `README.md`.

The milestone uses the existing Python and app dependencies, database schema, and avatar assets.
