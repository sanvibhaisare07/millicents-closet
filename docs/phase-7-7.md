# Phase 7.7 | Outfit generation in Studio

Open [Studio](http://127.0.0.1:3000/studio) with **Your wardrobe** selected. Press **Generate Outfit** to dress the doll. The starting Phase 7.6 commit was `dede34a`, verified on GitHub before integration.

## Follow-up from add5847 | No shorts and jacket shoulders

**Options → No shorts** adds the shorts subtype to the same request exclusions as skirts. The hard gate uses the effective classification and existing confidence checks. Confirmed corrections take precedence over predictions. Matching the word “shorts” covers denim, Bermuda, tailored, cargo, biker and athletic shorts, while cropped trousers and jeans stay eligible. A required pair of shorts produces a conflict. An empty result keeps the displayed outfit unchanged.

The cream blazer’s cuffs extended below the torso hem. Its silhouette stayed wide throughout the lower rows, so the previous sleeve detector missed the shoulder supports. The outer-v8 fitter checks tall jacket masks for two low fabric runs separated below a continuous torso, anchors the shoulders and sets sleeve reach from the calibrated wrists. Small jackets need strong paired edge evidence to remove lining between lapels. Existing ready outer-v7 jackets with shoulder landmarks retain their fits.

Compared all 58 saved cutouts with their individual layers and inspected shoulder coverage on the 46 upper-body, outerwear and one-piece items. No other instance of the same missing jacket shoulder support was identified. Intentional bare shoulders, asymmetric styles and narrow straps were left alone. All seven outerwear items passed an isolated fit check. Six reproduced identical pixels. Only the cream blazer needed a refreshed live fit. Both shoulder samples are now covered and the lapel opening is clear. The 57 other fitted PNGs, 58 garment records, 232 stored image hashes and 234 archived fitted/preview pairs matched the baseline. The historical 78 unresolved records remain separate from this saved wardrobe.

Chrome checked every recommendation in the No shorts batch, regeneration, jeans, trousers, combined exclusions, partial completion, bottom replacement, conflicting required shorts and disabling the option. It verified the displayed fitted PNGs and the blazer on desktop and mobile. The existing Studio browser suite also passed. The local screenshots are in `.millicent-data/phase7-7/` under `layered.png`, `mobile.png`, `no-shorts.png`, `no-shorts-conflict.png` and `no-shorts-replacement.png`. The private comparison is in `.millicent-data/phase7-7-repair/preview.png`.

Regression totals after the follow-up were 103 application tests and 128 Python tests. The earlier results and blazer observation below describe the original release.

## Controls

- **Options** lets you choose an occasion, aesthetic, temperature in Celsius, or any combination of no skirts, no shorts, no dresses, no crop tops and no outerwear. These are temporary settings. A blank request works. The option lists come from the existing occasion and aesthetic modules.
- **Style around** requires a specific saved garment. Worn items are marked. **Keep all pieces on the doll** sends the current selection for completion. An incompatible request preserves the existing look.
- The arrows browse a ranked batch of up to five. The counter reports the actual batch size. **Regenerate** keeps the request and skips up to 100 recent signatures. The available pool can run out.
- **Change** replaces one role on a complete look or removes outerwear. The generator reassesses the whole remaining outfit. A required piece cannot be replaced. Manual edits and Reset leave browsing mode. Last successful options remain available for the next generation.
- **Millicent’s Advice** opens the selected recommendation’s explanation. Save Outfit remains explicit. Sample mode is for manual planning only.

## Request and rendering path

1. Studio reads the existing local style profile at request time. It submits the structured settings to the same-origin `POST /api/outfits` handler. It sends no photos. The handler checks origin, content type and body size, and the adapter accepts a limited set of request fields. No request can raise the search budget or relax the preview requirement.
2. The server reads the current SQLite wardrobe through the repository, resolves existing fitting statuses in batches of eight, and calls Phase 7.6 with count five and required preview readiness. The generation service owns selection, diversity, constraints and complete scoring. There is no new inference or fitting task. The response carries signatures, explanations and ordered layer references with garment versions.
3. Before committing a selection, Studio checks roles, ownership against the loaded wardrobe, update times, current fitting status and exact revision URLs. It downloads each PNG and waits for decoding. The response is marked no-store, so the client keeps each checked PNG as its own in-memory data URL. The UI swaps all independent fits and selected IDs together. No generated images are written to the wardrobe or Lookbook.
4. The existing Avatar and fit controls remain responsible for masks, transforms, tuck, rise, outerwear opening and stacking. Unchanged pieces retain their prepared fits when editing. New manual choices use the existing fitting path. Saving records garment IDs as before.
5. A single active request prevents duplicate clicks. Changing wardrobe revisions, manual changes, Reset and unmount cancel outstanding work. There is a 45-second deadline. Missing layers trigger a search in the requested direction through the returned batch. A failed batch, missing garment, conflict or failed service leaves the prior selection in place. Errors, generation and image loading use the existing Studio status area.

## Browser evidence

Production Next.js, local Chrome via Playwright, isolated browser context, 1400 × 840 and 390 × 844. Both browser suites passed. Private screenshots and results are under `.millicent-data/phase7-7/`, excluded from Git.

|Flow|Observed result|Screenshot|
|---|---|---|
|Generate from 58 saved items|Five recommendations. A chocolate tank and tiered skirt appeared automatically. Compared each displayed PNG with its server asset byte for byte.|generated.png|
|Next, previous, regenerate|Navigation updated the doll, previous returned to the original, regeneration skipped prior signatures.|next.png|
|Restrictions and context|Separate no-skirt and no-dress runs excluded those items. College used minimalist, 25 °C and no outerwear. Evening party also rendered.|college.png, party.png|
|Required jeans, advice, top replacement|Every suggestion included the jeans. The advice matched the returned explanation. A new top preserved the other slots.|jeans.png, replacement.png|
|Outerwear, completion, narrow layout|Required a saved blazer, kept all pieces, changed the coat, then removed it while retaining the same base.|layered.png, options.png, mobile.png|
|Manual edit, reset, save, reload|The manually chosen camisole rendered over the retained bottom. Reset cleared selections. No automatic save. One explicit save and all 58 wardrobe IDs survived reload.|Browser assertions|
|Network and stale requests|Blocked the leading asset and verified ranked fallback. Blocked all PNGs, then the API, and verified unchanged layers each time. Delayed a response past Reset. Repeated clicks were disabled.|Browser assertions|
|Stored profile conflict|A browser profile excluding the required jeans produced a conflict and left both profile and outfit unchanged.|Browser assertions|
|Empty wardrobe, top only, bottom without fit|Separate local production process and isolated SQLite fixture displayed the appropriate limitation for each case. The source database opened read-only.|empty.png, incomplete.png, unavailable.png|

Run `node tests/studio-browser.mjs` with the production site on 3000 and the matching 58-item wardrobe. Run `node tests/studio-scarcity.mjs` with port 3177 free and the production build present. The second test creates private local fixtures under the evidence directory. Provide Playwright externally or set `STUDIO_PLAYWRIGHT` to its module URL and `STUDIO_BROWSER` to the Chrome executable. No runtime browser dependency was added.

## Regression checks

- `npm test` passed all 100 tests, including the five new integration tests and previous Phase 7.6 assertions. Python unittest discovery under `cv_service/tests` passed 125 tests. TypeScript no-emit, ESLint excluding private runtime data and the webpack production build passed.
- The read-only baseline comparison matched all 58 database rows including corrections, all 232 original and derived image hashes, both PNGs for each of 234 successful fitting records, the archived results and the recognition summary. The local worker reported loaded models. Studio, its linked assets and all 58 live fitted PNGs responded successfully.
- Rescoring archived labels reproduced 126/133 broad, 88/126 exact subtype and 19/21 colour. No fresh full recognition benchmark. All 78 unresolved records remain documented across 52 surface extraction, 21 recognition, two geometry, two landmark and one segmentation failure.
- No known hard-constraint violations in tested outputs. The generator remains bounded on large wardrobes. It can miss an alternative, and a failed image outside a loaded batch is discovered only when tried. An asset being ready does not guarantee visual fit. The tested cream blazer leaves shoulders exposed. This phase preserves existing fitting geometry. Human styling approval is pending.

## Changed files

|Files|Responsibility|
|---|---|
|`app/api/outfits/route.ts`, `lib/wardrobe-server/studio-outfits.ts`|Local endpoint and Phase 7.6 adapter|
|`lib/studio/prepare-look.ts`, `components/studio/useFitting.ts`|Preflight, image decoding and ready-fit handoff|
|`components/studio/Studio.tsx`, `components/studio/OutfitControls.tsx`, `components/studio/useStudioGeneration.ts`, `components/studio/Advice.tsx`, `app/studio/studio.css`|Controls, requests, selection, feedback and explanations|
|`package.json`, `tests/studio-generation.test.mjs`, `tests/studio-browser.mjs`, `tests/studio-scarcity.mjs`|Test entry point, integration and browser checks|
|`docs/phase-7-7.md`|Implementation and verification report|

The 12 pre-existing asset changes were excluded. The repository-wide future push policy remains unchanged. Scope ends before Phase 8.
