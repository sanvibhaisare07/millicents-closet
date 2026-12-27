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
