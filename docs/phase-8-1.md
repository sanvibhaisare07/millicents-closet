# Phase 8.1 — Styling requests and coat review

Base commit `5d4bf5d`. Scope ends at 8.1. Open [Studio](http://127.0.0.1:3000/studio), choose **Options**, type a request and check the short interpretation before generating. An empty field uses the original manual controls. Try “Two vintage looks for class tomorrow with no skirts or shorts”. **Style around** can disambiguate a matching garment. Explicitly clear a lock before asking to replace the locked piece. For browsing, regeneration and the Change menu, the active recommendation keeps its compiled request. A new submission is a standalone request. Review the visible settings and restate any extra restrictions without their own control.

## Fitting evidence

The two original screenshots were unavailable. The user identified a long coat and a puffer. Both possible long coats and the single padded zip-front coat were checked, plus a shorter tailored coat as a control. Exact screenshot identity and the original combinations remain unverified.

Local evidence lives under `.millicent-data/phase8-1/` and is excluded from Git. The per-ID ledger `audit-by-id.json` records source type, construction evidence, landmarks, severity and probable cause for all 58. The review used original images, cutouts and individual fitted layers in four contact sheets per pass (`before-review-` and `after-review-` with offsets 0, 16, 32 and 48). The coat sheets `before-coat-0.png`, `after-coat-0.png`, `before-coat-2.png` and `after-coat-2.png` also include masks. `fits.json` holds the pre-repair fitted hashes. Keep these records private.

| Audit entry | Observation and decision |
| --- | --- |
| 0, Beige Coat | Belted, sleeved trench. Paired lapels expose the layer underneath. No hole found in the main front through the hem near y=1174. A detached speck below the original mask did not reach the fitted layer. |
| 13, Chocolate Coat | Closed front with a V opening, full sleeves and opaque lower front to approximately y=1317. Shoulders covered in both inspected combinations. |
| 6, Ivory Coat | Padded, zipped puffer. Correct foreground mask, a continuous front and a tall collar. The old mesh measured shoulders on the upright band, stretching the collar. Geometry was the reproducible defect. |
| 40, Brown Coat | Short, tailored construction. Generic coat label, no reproducible shoulder opening. |
| 14 and 43 | Olive and white pieces labelled tank tops show short sleeves. Check classifications before changing geometry. |

The new coat mesh detects a continuous upright band followed by widening shoulders on short, low-cuff silhouettes. A V gap or broad shoulder line fails the band test. It uses the avatar neck and shoulder anchors independently. In the puffer trial the neckline width changed from 276 to 231 pixels, shoulder span from 376 to 378 pixels and maximum anisotropy from 3.048 to 1.962. Bust through hem stayed unchanged. The quilted body, zipper, visible sleeve volume and original raised cuffs remain intact. No invented fabric or new elbow correction. Existing validation still passed. The other three coat trials were pixel-identical. The cache recognises unaffected long and cuffed coats, and only the puffer needed a new fitted asset.

In generated separates and manual recompositions the cream tiered skirt extends below the long coats and can project past their edges. The top shows inside the lapel opening. Neither observation established a transparent coat hem or a missing sleeve. Fine slivers of the underlayer can remain near the trench arm gaps. The puffer covers the inner top while leaving it independently replaceable. A lighter layer revealed the same top. Existing tests also distinguish open and closed outerwear, including different coverage and layering assessments. There was no verified fully open coat photograph for a live open-front comparison.

The first pass recorded 35 with no observed issue, 9 intentional constructions, 10 to watch, 3 low severity and 1 moderate (the puffer). The review included shoulder and sleeve alignment, arm overlap, neckline, straps, cropped hems, waist transitions, stretching, transparency, lining and silhouette. Fine straps can soften at display size. The visual review included deeper measurements on the coats. Other combinations remain untested. The 78 historical unresolved cases remain open.

## How requests work

- `lib/styling/language/context.ts` normalises English, punctuation, selected misspellings and abbreviations. Specific multiword events take priority over component words. Existing occasion and aesthetic registries define valid values. Subjective cues are editable associations, such as cute with feminine and retro with vintage. Multiple style cues can coexist. Warmth can request extra layers without implying a temperature.
- Local dates use the supplied calendar day and validated time zone. Browser time is read at interpretation. Date arithmetic uses whole calendar days across month boundaries. Relative dates are shown in the interpretation. They never trigger a location lookup or weather forecast. Bare degrees mean Celsius, and Fahrenheit is converted. Explicit rain, time, setting and temperature feed the existing context model.
- `entities.ts` uses the fitting taxonomy, exact names among valid matches, colour families and swatches, pattern, fit, confirmed metadata and the current Studio slots. The saved Grey Jeans carry a secondary Denim Blue swatch. “My blue jeans” resolves to those jeans. Ivory Coat has a broad coat label, so use its saved name or selector if “puffer” is unconfirmed. Missing references, multiple equally plausible matches and absent selections require clarification. No IDs are generated from text.
- Exclusions apply to coordinated lists. “No skirts” is binding, “rather not wear skirts” lowers preference alignment, and “don't mind skirts” is neutral. “Only trousers” requires the subtype. Strict pattern exclusions reject unknown or unreliable evidence. Hard constraints from the manual form and stored profile are combined with the request. The normal generation preflight checks contradictions, availability, required pieces and role compatibility.
- `interpret.ts` exposes a synchronous provider contract and a versioned rules implementation. Results separate intent, compiled options, required and excluded IDs, preferences, constraints, date, missing or ambiguous evidence, conflicts, confidence and clarification. `describe.ts` supplies the human-readable preview. The parser accepts bounded text, never evaluates commands and sends only structured options to the existing endpoint. The service validates them again and restricts counts to one through five. Style and formality changes request a new ranking. Completion and replacement use the existing selection. Removal supports outerwear on a complete look. “Lighter” uses warmth. Explanation reuses the current generated recommendation.
- The browser applies ready layers atomically. Clarification stays in Options. A failed generation keeps the previous selection. Advice remains optional. No new persistence, model, external service, forecast provider, conversation history, fitting bypass or second recommender was introduced.

Supported language is deliberately bounded. Unrecognised modifiers can be missed alongside a recognised cue. Complex negation, unseen synonyms, unusual garment names and competing instructions can need rephrasing. A colour on a generic garment can act as an outfit preference. Use a specific wardrobe reference for a binding match. Subjective ranking depends on available evidence. A request for several suggestions can return fewer when the eligible inventory is small. Dates alone cannot determine appropriate weather. Review the interpretation before submitting.

## Evaluation and interpretation of results

Run `node --experimental-strip-types tests/language-evaluate.mjs`. The corpus contains 393 unique requests. Expected values were written separately from the parser and include combinations of labelled occasion phrases and request frames, plus hand-written edge cases. The ten-piece synthetic wardrobe has two cream tops, a puffer, a lighter vest, different bottoms, a dress and a corset. Counts are exact matches per request, including correctly absent fields. Negation and unsupported handling use their relevant subsets. End-to-end requires the labelled fields and an appropriate stop, explanation intent or a nonempty bounded set of complete Studio recommendations with expected locks, edits and tested exclusions. The evaluator uses the real Studio service with simulated ready assets. It measures structured behaviour. Subjective appeal and photographic quality were outside the scoring rubric.

The original 190 development and 172 evaluation requests scored 188/190 and 130/172 end-to-end on first execution. Repeated frames amplified mistakes. For example, “keep it retro” looked like a garment lock. “My family” leaked into an exclusion. Some labels also omitted an explicit outdoor setting. We corrected the labels, supplied length evidence for synthetic shirts, separated an evening party from a conflicting morning prompt and added a specific evening case. This second group became a 173-case regression suite.

A fresh 30-case holdout was introduced after commit `a51039d`. Its first pass returned 90 recommendations and 27/30 end-to-end. “Dress me” added an unwanted dress requirement, “jeans are fine” required jeans and “put together something” implied smart casual. These cases now have fixes. The last column below is a rerun on seen data. It should not be extrapolated to unseen conversational input.

| Measure | Development final | Regression final | Fresh first pass | Fresh rerun |
| --- | ---: | ---: | ---: | ---: |
| Intent | 190/190 | 173/173 | 30/30 | 30/30 |
| Occasion | 190/190 | 173/173 | 30/30 | 30/30 |
| Aesthetics | 190/190 | 173/173 | 30/30 | 30/30 |
| Hard constraints, IDs scored separately | 190/190 | 173/173 | 28/30 | 30/30 |
| Required IDs and unresolved references | 190/190 | 173/173 | 30/30 | 30/30 |
| Context and edits | 190/190 | 173/173 | 29/30 | 30/30 |
| Negation | 110/110 | 108/108 | 14/15 | 15/15 |
| Ambiguity | 190/190 | 173/173 | 30/30 | 30/30 |
| Unsupported inputs | 4/4 | 6/6 | 4/4 | 4/4 |
| End-to-end | 190/190 | 173/173 | 27/30 | 30/30 |

Final run generated 782 + 682 + 96 = 1,560 recommendations with zero detected violations of the independently checked fixture rules. This is a separate language evaluation from the prior 420 generation scenarios. Spot tests also exercise runtime input validation, confirmed pattern overrides, weak metadata, preference conflicts, limited counts, current selection and invalid changes.

## Live verification

The production build was exercised in headless Chrome with Playwright against the 58 saved garments. Run `node tests/language-browser.mjs` and `node tests/studio-browser.mjs` with Playwright available or `STUDIO_PLAYWRIGHT` set to its module URL and `STUDIO_BROWSER` set to Chrome. The suites use separate temporary browser profiles. The language suite clears previous manual fields between independent prompts and explicitly sets locks or checkboxes when testing them. The selected garments remain on the doll for edits.

- All 21 language browser checks passed. The ten brief prompts covered cute college, vintage without skirts or shorts, classy dinner, blue jeans, party without dresses, warm and comfortable, keep top and change trousers, lighter jacket, casual but put together, and the crop and sleeve restrictions. Extra checks covered browsing, partial completion, explanation without regeneration, the interview phrasing, both long coats, the puffer, manual layers and reset. Ambiguity, a missing item and a manual exclusion conflict left every displayed layer unchanged.
- Each generated first look and browsed alternative was checked against the fitted PNG bytes served for its actual wardrobe IDs. The lighter replacement kept the same top and bottom. All 24 existing Studio browser checks passed, including regeneration, explicit save, no shorts, stacked exclusions, persistent preferences, narrow viewport, manual editing, failed images and stale responses.
- Local captures under `.millicent-data/phase8-1/` include `request.png`, `vintage.png`, `clarification.png`, `lighter.png`, and `trench-`, `long-` and `puffer-` with `generated.png` and `manual.png` suffixes. The pass list is in `browser-results.json`.

| Regression | Result |
| --- | --- |
| Application suite including language and integration tests, `npm test` | 111 passed |
| Python discovery in `cv_service/tests` | 129 passed |
| TypeScript no emit, ESLint excluding ignored local data, production webpack build | Passed |
| Live previews and image bytes | 58/58 ready PNGs, 57 fitted hashes unchanged, only Ivory Coat refreshed |
| Existing local Phase 7.5 proof | 58 garment rows matched the aggregate digest, all 232 originals, processed images, masks and thumbnails matched |
| Local startup | The launcher timed out while warming up. Direct follow-up returned HTTP 200 for Studio and confirmed the worker enabled. No migrations pending. |
| Repository | 12 unrelated asset entries preserved outside the commits. No user media or private review files staged. |

## Files and follow-up

- Fitting and cache — `cv_service/fitting/bodice.py`, `cv_service/tests/test_stand_collar.py`, `lib/fitting/engine.json`, `lib/wardrobe-server/fitting.ts`, `tests/coat-audit.mjs`.
- Styling — `lib/styling/` files `request.ts`, `profile.ts`, `constraints.ts`, `context.ts`, `generation/input.ts`, `language/context.ts`, `language/entities.ts`, `language/interpret.ts`, `language/describe.ts`.
- Studio — `lib/wardrobe-server/studio-outfits.ts`, `components/studio/OutfitControls.tsx`, `components/studio/Studio.tsx`, `components/studio/useStudioGeneration.ts`, `app/studio/studio.css`.
- Verification — `package.json`, `tests/language.test.mjs`, `tests/language-cases.mjs`, `tests/language-evaluate.mjs`, `tests/language-browser.mjs` and this report.

Recommended next checkpoint after separate approval is to gather independently written requests and exact failing outfit combinations, then review uncertain sleeve labels and occlusion at the trench waist. No Phase 8.2 work started.
