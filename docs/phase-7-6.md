# Phase 7.6 | Wardrobe recommendations

Starting point `bccce87`. This service works on local metadata. It does not call recognition, touch the wardrobe, change Studio's selection or render outfits. The legacy prototype in `lib/recommendations.ts` uses different records and remains separate.

## Checkpoints

### 7.6A · Validate wardrobe requests and preserve locked Studio slots

Inputs are effective ShapeInput records or saved intelligence, optional FittingStatus and warnings. The service accepts availability and optional revision information. It validates slots, IDs, constraints, profiles, request context, counts and weights. The Phase 7.5 resolver merges exclusions and locks. Garment-local checks use the existing evidence and eligibility functions. Unavailable items, uncertain restrictions, slot reservations and unusable required previews have explicit reasons. Whole-selection constraints wait for full evaluation. Three tests and TypeScript passed.

### 7.6B · Index complete structures and bound candidate search deterministically

Candidate blocks hold one top and bottom, or one dress, jumpsuit or other one-piece, each with optional outerwear. Explicit top and overalls locks use the existing bib exception. Studio selection checks run before scoring. Required slots and unambiguous requested subtypes narrow the pools. Replacements preserve the exact role set except when explicitly removing outerwear. Alternatives omit selected or skipped signatures.

Sorted IDs and a JSON signature of the ordered role and ID pairs stabilise results. The small-space path enumerates the entire indexed product. Larger searches apportion a fixed budget by square root of block sizes. A coprime stride visits distinct mixed-radix indices without materialising the full product. A skip consumes a visit. Tiny budgets can miss a whole structure. Explicit exhaustive runs over 100,000 visits are rejected to limit accidental resource use. Six tests and TypeScript passed.

### 7.6C · Rank complete outfits and diversify unlocked garments with bounded reuse

The rank is a weighted mean of available scores on 0–100. Default weights are 32 colour (including pattern), 28 silhouette (including proportion and layering), 30 context, 6 clearance and 4 confidence. Confidence averages available style and context confidence. No style or context evidence means no rank. Relative weights can be overridden. Work and formal requests add 20 context weight and set occasion weight 46. Weather adds 15 context and sets weather and comfort weights 44 and 18. Requested aesthetics add eight each to context and silhouette and set the contextual aesthetic weight to 34. No second silhouette aesthetic bonus is requested. Locks add six to both visual modules. These are editorial choices.

Preview preference adds six selection points to ready outfits without changing the compatibility score. Diversity defaults to 0.65. Each next selection loses up to 17 times strength in selection points for similarity to its nearest previous selection. Similarity uses 58% unlocked ID overlap, 16% palette, 13% silhouette, 7% detected style and 6% structure. It ignores locked pieces in the role comparisons. At positive strength, repeated visual bases and variants more than 14 utility points below the leader are dropped. With the whole base locked, outerwear variants can compete. Zero strength returns raw utility order with stable signature ties.

Each service has a private LRU of 1,200 complete evaluations by default. Keys include scoring version, request, profile and per-item tokens derived from IDs, revision, appearance, corrections, fit and warning evidence. Changing one item retains unrelated evaluations. Filtering runs anew and the cache stores no photographs. Nine tests and TypeScript passed.

### 7.6D · Expose generation, completion, replacement and preview instructions

Call `createOutfitService()` in `lib/styling/generation/service.ts`. The service offers generate, complete, replace, explain, preview and clearCache. Modes are best, multiple, style (requires anchors), complete, replace, alternative and preview. All run through the same selection search and full `evaluateStyling` gate. Use a required Outerwear category when completing a dress with a jacket. A replacement may specify solid, lighter or more-formal. Those filters reuse effective pattern evidence, warmth and formality ranges. Unknown comparisons abstain. Explicit outer removal reassesses the base only.

A response contains status, flags, conflicts, item exclusions, grouped candidate rejections, diagnostics and ranked recommendations. Each recommendation contains the complete assessment, components, ID, role map, independent asset references, ordered layers, opening and overlap instructions, adjustments, limitations, evidence, confidence and diversity. The preview object distinguishes full readiness, partial readiness, unresolved fits, pending work and unknown or inconsistent states. The caller supplies current fit status and existing asset references. Readiness does not fetch or validate an image over the network. Missing assets never qualify. Missing metadata can yield fewer results. No constraint is relaxed. Timings are diagnostic and excluded from identity. Thirteen tests and TypeScript passed.

### 7.6E · Measure candidate coverage, latency and memory against exhaustive search

Run `node --expose-gc --experimental-strip-types tests/generation-benchmark.mjs`. One cold and one reversed warm run per synthetic college wardrobe, five recommendations, Windows x64, Node 24.14.1, Ryzen 7 7730U, 16 logical processors, 15 GiB available physical capacity. Times in ms. Heap is cold delta subject to GC. RSS is cumulative process high water in MiB.

|Items|Space|Visited|Generate|Evaluate|Rank|Cold|Warm|Heap MiB|Peak RSS|
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|20|250|250|19.39|292.81|5.99|318.20|12.67|11.66|89.59|
|50|3355|900|11.98|716.34|8.25|736.58|26.52|14.50|120.80|
|100|25410|900|15.02|596.31|8.52|619.86|36.29|13.33|170.33|
|250|383775|900|33.66|641.01|3.73|678.41|33.25|43.44|226.70|
|500|3035050|900|42.26|567.26|3.12|612.65|65.29|19.06|230.92|

All warm rankings matched. Full assessment dominated cold time. Retained 900 visits as the default. On six 50-item fixtures across different contexts with caching and diversity off, bounded took 408–653 ms versus 1560–2158 ms exhaustive. Best score tied five times and trailed by one point once. Exact top-five signature overlap was only 12/30, including one zero-overlap run. A close score does not guarantee retrieval of a particular look. Rare combinations can be missed in large wardrobes. These timings are observations, not latency guarantees.

### 7.6F · Audit recommendations on 420 saved-wardrobe scenarios

With Studio running against the unchanged 58-record snapshot, run `node --experimental-strip-types tests/generation-evaluate.mjs`. Fifteen deliberately mixed, seven-item wardrobes cover all 58 items. Each has 28 tasks, including two hypothetical stored preference profiles, temporary preferences and three simulated missing-fit cases. The tests use preselected role, item, colour and preview conditions independent of ranking. Additional synthetic unit and benchmark cases cover empty, incomplete, ambiguous and large inventories.

The first check was too strict about missing non-bottom subtypes for a skirt ban. The corrected check examines the bottom. Review of two limitations confirmed that one top needs category confirmation and one capsule has only black bases. We recorded these expectations and isolated the preview comparison from category exclusions. This is a regression dataset, not a blind evaluation.

- 420/420 identical recommendations and conflicts on reverse input. 32 expected limitations including 15 conflicting requests and 15 missing required previews. No changes to inputs. First-pass latency across these small requests was 10.37 ms median, 18.62 ms p95 on a shared service.
- 1,044/1,044 valid structures, zero unknown IDs, zero detected hard violations, zero repeat signatures within lists. All 194 anchored recommendations retained the required pieces. 1,044/1,044 preview flags and fitted references agreed with supplied availability (1,014 ready, 30 simulated incomplete).
- 1,044/1,044 passed evidence inclusion and preview wording checks plus applicable retention and replacement checks. These are mechanical checks. Mean pairwise Jaccard distance excluding locks was 0.9111 across 969 within-list pairs. Small inventories constrain the diversity measure.
- Styling alternatives and qualitative criteria were written separately from the scorer for human review. No human verdicts collected.

### 7.6G · Check fitting identity and explain contextual evidence and exclusions

Demote blank assets and explicit garment, role or avatar mismatches to uncertain previews. Validate constraint fields before merging. Include supporting context and recorded palette restrictions in explanations. Fifteen generation tests and TypeScript passed. Repeated the full study with identical counts and distances, 8.96 ms median and 16.53 ms p95. The source of truth for asset existence remains the caller.

### 7.6H · Generate a private side-by-side wardrobe review with offline verdicts

After the study, run `node tests/generation-review.mjs` with the Phase 7.4 archive available. Open `.millicent-data/phase7-6/review.html` locally. The template embeds reduced copies of the original images and existing individual avatar previews. There is no composite rendering. The actual review, study and benchmark files stay in the ignored local data directory.

Choose a capsule and compare any two requests. The seven presets compare the same wardrobe. Try capsule 7 for college versus interview, 1 for weather, Y2K versus minimalist, a fixed top, skirts and top replacement, or 2 for simulated missing previews. A comparison may retain the same leader. Open request details for exact preferences and timings. Expand each card for compatibility breakdown, missing evidence and cautions. Human verdicts start empty and stay in memory until exported to a local JSON file. Headless Chrome rendered all 1,044 cards across 420 requests and passed navigation, modal, verdict and simulated export checks.

### 7.6I · Document regression evidence and the Phase 8 service contract

### Regression evidence

- `npm test` passed 95 tests including 15 generation tests, existing manual Studio composition, layer retrieval, wardrobe persistence and cleanup, colour, pattern, silhouette, layering, context, corrections and profile persistence. The sandboxed run could not complete the isolated SQLite child process. The full rerun outside the sandbox passed. Profiles were tested with isolated storage. No live browser preferences were read or written.
- `.venv/Scripts/python.exe -m unittest discover -s cv_service/tests` passed 125 tests. `node_modules/.bin/tsc.cmd --noEmit`, `npm run lint -- --ignore-pattern '.millicent-data/**'` and `npm run build` passed. The lint exclusion covers private runtime data.
- Read-only comparison against `.millicent-data/phase7-5/proof.json` matched 58 complete database rows including corrections, 232 stored image hashes, archived results, the recognition summary and both PNGs for each of 234 successful fits. Studio, 12 linked assets, 58 fitting responses and all 58 referenced PNGs loaded. The worker reported ready with models loaded.
- Recomputed label metrics on archived results matched 126/133 broad (94.7%), 88/126 exact subtype (69.8%) and 19/21 colour (90.5%). A separate fresh local FashionSigLIP encoder smoke test on one striped tank returned Tops and Tank Top. The full benchmark used archived predictions. No refits. Of 312 archived cases, 78 remain unresolved across surface extraction (52), recognition (21), geometry (2), landmarks (2) and segmentation (1).

### Files changed

|Paths|Responsibility|
|---|---|
|`lib/styling/generation/{input,search,rank,cache,service}.ts`|Typed input, eligibility, search, ranking, caching and application service|
|`lib/styling/climate.ts`|Export the existing warmth estimator|
|`package.json`, `tests/generation.test.mjs`|Application suite and generation assertions|
|`tests/generation-{benchmark,fixtures,scenarios,evaluate}.mjs`|Synthetic load tests and saved wardrobe study|
|`tests/generation-review.mjs`, `tests/generation-review.html`|Private report generator and template|
|`docs/phase-7-6.md`|Architecture, measurements and verification|

### Phase 8 integration requirements

```ts
import { createOutfitService } from "./lib/styling/generation/service.ts";

const service = createOutfitService();
const result = service.generate(entries, {
  mode: "style",
  request: { occasion: "college", constraints: { requiredIds: [jeansId] } },
  profile, count: 3, preview: "prefer"
});
const completions = service.complete(entries, { Bottoms: jeansId }, { profile });
const changes = service.replace(entries, selected, "Tops", { profile, change: "solid" });
```

Supply current saved intelligence, availability and fitting statuses for one wardrobe. Pass a validated Phase 7.5 profile and per-request preferences. IDs are opaque. Scope the in-memory service to one wardrobe and clear it on a user change. Default count is five, maximum 50. Keep expensive searches off an interactive rendering thread. A response status of `invalid` means correct the input. For `limited`, inspect conflicts, actions and exclusions. A bounded miss does not establish impossibility. On `ok`, show warnings, partial evidence and weak-context flags. Keep performance internals private.

Use position for display order. Score is a subjective weighted estimate and may be based on very few applicable factors. Shape, colour and situational evidence can be incomplete even for a confident category. Explain the evidence and allow user corrections. Do not treat physical feasibility as a fit guarantee. Before future application revalidate ownership, current locks and asset revisions, then use the role map and independent ordered layers. Never imply the combination was rendered from a list of individual previews. This phase leaves the Studio interface and active selection unchanged. No conversational layer or automatic dressing has been added.
