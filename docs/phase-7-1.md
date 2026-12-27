# Phase 7.1 | Garment intelligence foundation

This phase covers four wardrobe categories. It leaves outfit recommendations, the Studio layout, avatar and fitting geometry unchanged. The starting implementation is 873daa7 with documentation through ec07e66.

## Existing system

The local Python worker extracts a foreground with existing alpha or U2NetP and a guided mask. ONNX CLIP ViT-B/32 embeds the original, isolated garment and padded crop. It ranks broad prompts separately from a small subtype vocabulary and a larger shared taxonomy. It also compares wearer, unsupported and multiple-item prompts. Geometry can refine the decision. Weighted CIELAB clusters and stripe analysis supply visual evidence. Next.js validates the response and Prisma stores it in SQLite alongside separate user fields. Studio fits immutable source layers using the existing four slots.

A review can mean an unsafe foreground, an ambiguous category or insufficient detail. A correct broad decision and an unknown subtype can coexist. A returned PNG is not evidence of visual approval. The Phase 6 implementation report records remaining visual defects.

### 7.1A · Freeze recognition metrics and separate review from missing detail

Re-scoring the Phase 6 structural snapshot reproduced every existing metric including the original confusion matrix. The 142 labelled examples include 133 supported, eight unsupported and one intentionally ambiguous input. Exact subtype and colour scores use only their labelled denominators, with abstentions counted as misses. Evaluation now records category totals, a subtype matrix, unknowns and split-specific metrics. The development subset is separate from the archived 35 held-out, 12 flat-lay and six retailer examples. Those 53 were previously evaluated in older phases. No model training is involved.

Of 62 recognition stops across all 312 records, 29 were category uncertainty, 26 wearer warnings, three unsupported objects, two multi-item warnings, one separate foreground and one crop. The other 24 stops were 20 surface checks, three landmark errors and one segmentation error. These are preserved as a baseline. Seven evaluator tests passed.

### 7.1B · Expose typed garment evidence and preserve corrections during cutout reanalysis

The shared taxonomy expands the four existing groups with bodysuits, button-down shirts, cargo trousers, corset, asymmetric and tiered dresses, outerwear hoodies and vests. Listing a subtype does not imply that every photo of it can be identified or fitted.

The API derives intelligence schema 7.1 from stored metadata, prediction, palette, attributes, manual flags and model version. No backfill or new table is required. Each non-null field carries its value, source and optional score. Sources distinguish user fields, imported or unmatched legacy values, image samples, model, geometry, combined decisions and role rules. A similarity or rank margin is not a probability. Original raw model scores remain available even after a correction.

Appearance covers primary and secondary colours, measured swatches, pattern, neckline, sleeves, straps, length, rise, silhouette, fit, material appearance, texture, closure and opening. Styling keeps optional layering roles, formality, style, occasions, seasons and warmth separate. A closed waistcoat may be a base or outer layer. An open cardigan can be a mid or outer layer. Unknowns stay null and category filters exclude irrelevant features. There is no automatic fibre composition claim.

In Garment Details, Reanalyse details and keep my edits reuses the stored mask, checks it against the cutout, retains the previous analysis and cannot opt into replacing manual fields. Full reprocessing remains separate. The server still checks wearer and unsupported warnings. Tests exercise saved user colours, reanalysis across an existing fit, inferred-only styling and null fields. 27 app tests and TypeScript passed.

### 7.1C · Corroborate close category decisions with construction and preserve wearer checks

The same three CLIP views supply independent broad and detail ranks. A close broad call can be reconsidered only with two agreeing category and subtype views plus structural evidence, such as a level waistband over a continuous widening skirt, or an opening, waist and connected dress skirt. This cannot override a wearer, unsupported object or multiple-foreground warning. Short-sleeve detail combines paired sleeve seams, torso and hem measurements with tee versus blouse and crop contrasts. Sparse texture, material appearance, closure, opening and rise prompts are separate from formality and warmth. Geometry-only attributes carry no invented similarity.

Adding labels inside a quantised text batch changed an unrelated foreground decision during development. The extension prompts now use a separate batch to preserve the original embeddings. Rechecked 89 development cases with identical wearer flags and no additional confident broad mistakes. Exact subtype rose from 28 to 30 of 73 on that subset. 36 targeted tests and TypeScript passed.

### 7.1D · Retain observed Lab swatches and group shade evidence before palette ranking

The worker weights opaque foreground samples and screens uniform border leaks. It now combines same-name clusters before the area cutoff and chooses a real pixel near the weighted median lightness to reduce shadow and highlight bias. Each new swatch stores name, family, observed sRGB hex, CIELAB (D65) and weighted proportion. The API accepts older swatches without Lab and validates new coordinates. The same-name grouping can hide differences between two dyes with the same display name. The unknown lighting of a single shot limits discrimination.

Reference checks cover black, chocolate, burgundy, navy, sage, olive, cream, white, beige, tan and grey. One cream example previously read ivory. A warm photograph labelled white still looks cream. Existing stripe, low opacity and mixed-foreground controls remain. 37 Python tests, 27 app tests and TypeScript passed.

### 7.1E · Track prior failures and high-margin errors across recognition snapshots

The private audit joins before and after records by ID, preserves the original reason and observation even on recovery, and fails on a lost case, a fitting regression or changed wearer flag. It rescored both snapshots with identical rules. The original wrongConfidentBroad count means any wrong category accepted without review, including unsupported examples. A second diagnostic counts wrong named outputs whose chosen label also leads the recorded ranking by at least twice the standard margin (0.032 category, 0.020 subtype). This does not alter decisions or establish calibrated confidence. Missing ranks and geometry overrides without a matching first rank do not qualify.

Eight focused tests passed. The [public holdout manifest](evaluation/phase-7-1-unseen.json) records source links, labels and verified content hashes for 28 previously unseen photos. No photographs, wardrobe IDs or private paths are included in the repository.

### 7.1F · Exclude stale attributes after a category correction

The effective view now excludes inferred attributes from a different category while retaining user corrections and measured colours. It suppresses strap suggestions when sleeve evidence conflicts. The worker also identifies the geometric source of a measured strap choice separately from its model similarity. These changes followed the scoring run and do not change predictions, fitting inputs, image processing or evaluation criteria. The final tests passed with 114 Python and 28 application checks, TypeScript, lint and a production build.
