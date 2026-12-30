# Phase 7.6 | Wardrobe recommendations

Starting point `bccce87`. This service works on local metadata. It does not call recognition, touch the wardrobe, change Studio's selection or render outfits. The legacy prototype in `lib/recommendations.ts` uses different records and remains separate.

## Checkpoints

### 7.6A · Validate wardrobe requests and preserve locked Studio slots

Inputs are effective ShapeInput records or saved intelligence, optional FittingStatus and warnings. The service accepts availability and optional revision information. It validates slots, IDs, constraints, profiles, request context, counts and weights. The Phase 7.5 resolver merges exclusions and locks. Garment-local checks use the existing evidence and eligibility functions. Unavailable items, uncertain restrictions, slot reservations and unusable required previews have explicit reasons. Whole-selection constraints wait for full evaluation. Three tests and TypeScript passed.
