# Phase 7.6 | Wardrobe recommendations

Starting point `bccce87`. This service works on local metadata. It does not call recognition, touch the wardrobe, change Studio's selection or render outfits. The legacy prototype in `lib/recommendations.ts` uses different records and remains separate.

## Checkpoints

### 7.6A · Validate wardrobe requests and preserve locked Studio slots

Inputs are effective ShapeInput records or saved intelligence, optional FittingStatus and warnings. The service accepts availability and optional revision information. It validates slots, IDs, constraints, profiles, request context, counts and weights. The Phase 7.5 resolver merges exclusions and locks. Garment-local checks use the existing evidence and eligibility functions. Unavailable items, uncertain restrictions, slot reservations and unusable required previews have explicit reasons. Whole-selection constraints wait for full evaluation. Three tests and TypeScript passed.

### 7.6B · Index complete structures and bound candidate search deterministically

Candidate blocks hold one top and bottom, or one dress, jumpsuit or other one-piece, each with optional outerwear. Explicit top and overalls locks use the existing bib exception. Studio selection checks run before scoring. Required slots and unambiguous requested subtypes narrow the pools. Replacements preserve the exact role set except when explicitly removing outerwear. Alternatives omit selected or skipped signatures.

Sorted IDs and a JSON signature of the ordered role and ID pairs stabilise results. The small-space path enumerates the entire indexed product. Larger searches apportion a fixed budget by square root of block sizes. A coprime stride visits distinct mixed-radix indices without materialising the full product. A skip consumes a visit. Tiny budgets can miss a whole structure. Explicit exhaustive runs over 100,000 visits are rejected to limit accidental resource use. Six tests and TypeScript passed.
