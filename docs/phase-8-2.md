# Phase 8.2 — Hybrid stylist

Started from `9b63856`. On [the local Studio](http://localhost:3000/studio), open **Options** and type a request. The original controls still work with an empty field. The doll, wardrobe, background, navigation and recommendation service are unchanged. This phase supports independent requests against the current outfit. It stores no conversation history.

## Architecture and boundaries

1. Options previews a local deterministic reading immediately. `advanced` normalises idioms, negation scope, event phrases and subjective goals, then compiles through the original 8.1 interpreter. Its dictionaries translate, for example, “quiet luxury” to classic and minimalist influences, or a meeting with a partner's parents to a possible family occasion. These are editable suggestions. No dress code or forecast is assumed. Shopping followed by dinner prompts for a priority. Indoor/outdoor changes can encourage removable layers. An optional one-accent preference scores existing palette evidence within the existing context component. It is soft and cannot guarantee a specific number of colours.
2. On submission, eligible fashion text can also go to the local `/api/stylist` route. The browser sends a bounded phrase only. No photo, wardrobe list, profile, garment IDs or session transcript is attached. User text can itself contain personal details. The same-origin POST verifies content type, origin, size and shape. The server passes a JSON string to one fixed loopback address with redirects disabled and a server-side bearer token. The Python service validates it again. Neither layer runs instructions from the phrase. The model has no file, shell, purchase or communication tools.
3. The actual model is the quantised **Marqo fashionSigLIP text encoder** running through ONNX Runtime on CPU. At startup it checks the existing tokenizer and weight hashes, then embeds a small bank of descriptions. Normalised text embeddings are scored against two descriptions per goal and an “other” class. A similarity below 0.79, margin below 0.018 or “other” leads to abstention. These heuristic thresholds have no probability calibration. This is an encoder-based classifier, with no generative chat model or free-form model explanations.
4. `StylistProvider` has identity, availability, an abortable suggestion call and an optional explanation hook. The browser checks transport capability. Health reports actual model readiness, and unavailable or busy inference returns 503. The model adapter checks exact fields, finite scores, identity, supported goals and timing before projecting a closed proposal. The browser independently validates the proposal. Goals and mapped aesthetic suggestions are the only authorised predictions. Intent, explicit and inferred occasion, formality, weather and layering are null in this adapter. Colour and garment preferences, exclusions, references, comfort, coverage, ambiguity, conflicts, clarification and unsupported fields must be empty lists. Richer adapters would require an explicit capability and validation change. The final interpretation fills those fields from application evidence.
5. Reconciliation preserves deterministic constraints, identified garments, ambiguity and manual controls. Conflicting style cues are recorded internally. Explicit settings take priority. A reliable new model suggestion outside the grammar needs an extra Generate click after review. Editing or cancelling invalidates pending interpretation. The application validates the compiled options and runs its usual search and ranking. The model cannot choose candidates. Vocabulary and IDs come from the local taxonomy, wardrobe intelligence, corrections, name, pattern, colour, fit and active layers. Matches tied on evidence use the existing Style around selector. Stored restrictions remain binding. Failed interpretations, unavailable pieces and failed previews preserve the current outfit.
6. The existing service assembles only ready layers. Millicent's Advice uses ranked evidence, actual garment names, known palettes, print contrast, removable outerwear and reliability. Alternative descriptions identify additions, removals and unchanged pieces compared with the first ranked suggestion. Some metadata is inferred. Advice avoids physical fit promises and reports approximate palette or style matches when supported. The underlying service explanation remains a fallback. Model failures do not affect these deterministic explanations.

## Model selection and operation

Hardware measured locally was a Ryzen 7 7730U with 16 logical processors, integrated Radeon graphics and approximately 15.3 GiB usable RAM. Both text encoders were already installed. No model weights or runtimes were downloaded. Tests used the existing CPU runtime with up to four threads by default. Two fresh Python processes ran the same 30 development phrases across 14 subjective goals and an “other” class. These phrases are separate from the frozen evaluation. Timings measure in-process inference and exclude Studio search, network and rendering. Working set deltas include prototype construction and runtime allocations. They describe this PC. Minimum hardware requirements have not been established.

| Candidate | Top goal | Warm median / p95 | Load incl. text bank | Working set before / after |
| --- | ---: | ---: | ---: | ---: |
| [Quantised CLIP text, MIT](https://huggingface.co/Xenova/clip-vit-base-patch32) | 21/30 | 44.25 / 50.60 ms | 2.25 s | 54.7 / 187.9 MiB |
| [Quantised fashionSigLIP text, Apache 2.0](https://huggingface.co/Marqo/marqo-fashionSigLIP) | 25/30 | 70.23 / 73.57 ms | 3.42 s | 54.6 / 328.6 MiB |

FashionSigLIP was preferred for accuracy at an acceptable local latency. Reproduce with `.venv/Scripts/python.exe -m cv_service.stylist_benchmark clip` and repeat with `fashion`. Model revisions and checksums are pinned in `cv_service/config.py`. Retain applicable licences and notices when distributing assets. No weights are included in Git.

A quantised [Qwen2.5 1.5B Instruct](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct) deployment could support broader English and JSON extraction, subject to validation, additional memory, startup and decoding costs. No Ollama, LM Studio CLI or llama-server was detected. There was no need to add a decoder or pay for an external provider for this narrow task. Cloud services would add network dependency, text disclosure and potentially per-request fees. Neither decoder nor cloud was benchmarked or installed. There are no provider charges for the selected path, only local resource costs.

Run the existing Next server and loopback vision service with the same server-only `MILLICENT_VISION_TOKEN` of at least 32 characters. The local service listens at `127.0.0.1:8010`. The existing `MILLICENT_MODEL_DIR` or data-root default must contain the verified fashion-siglip files. Set `MILLICENT_STYLIST=off` on both processes before starting to disable assistance. Missing or invalid files leave the wardrobe pipeline independent. The server has a 900 ms inference deadline, the browser allows 1,100 ms and races non-cooperative providers. Aborting stops waiting and applying the result. CPU work already executing can finish. No new secret is stored in the client or repository.

## Evaluation

The fixed data in `tests/stylist-held-out.mjs` was committed at `10a6155` before model selection. The evaluator checks the frozen Git blob, 340 unique texts and zero exact matches with the 393 earlier requests. The corpus uses 288 combinations of independently annotated phrases and frames plus 52 individual unsupported or free-form examples. Repeated frames amplify systematic errors and limit generalisation. These cases were authored for the project. They do not measure independent user satisfaction.

Run `node --experimental-strip-types tests/stylist-evaluate.mjs` with the local Python environment. The benchmark obtains a real prediction for each example in one model process, then replays those signals through the guarded provider. Production skips irrelevant, unsupported and conflicting requests. `--cache` reuses the ignored local signals for the same corpus. A fixed eleven-piece synthetic wardrobe and simulated ready fits let all paths use the existing Studio recommendation service without touching personal records. Fallback and malformed-provider cases are separately fault-injected in `tests/hybrid.test.mjs` and Chrome. The earlier 420 recommendation scenarios are historical reference data, not counted in this evaluation.

Scores count exact labelled matches, including expected absence. Resolution checks IDs and unresolved references. Negation includes examples with constraints or explicit negation labels. Details cover labelled inferred occasions, setting, formality, count, edits and preferences. End-to-end requires all measured fields plus the expected stop, explanation or an eligible, nonempty response with bounded count and checked locks and bans. The independent checks use known fixture IDs and properties. They cannot establish universal correctness. The baseline lacks the new subjective-goal field, so its strict end-to-end score penalises this even when a similar aesthetic was available. It is not a regression of the earlier evaluation.

| Metric | 8.1 | First rules | First hybrid | Final rules | Final hybrid |
| --- | ---: | ---: | ---: | ---: | ---: |
| Intent /340 | 298 | 335 | 337 | 338 | 340 |
| Occasion /340 | 292 | 332 | 332 | 340 | 340 |
| Aesthetics /340 | 209 | 336 | 338 | 338 | 340 |
| Subjective goal /148 | 0 | 144 | 146 | 146 | 148 |
| Hard constraints /340 | 320 | 334 | 334 | 340 | 340 |
| Negation /200 | 181 | 194 | 194 | 200 | 200 |
| Required IDs and unresolved references /340 | 337 | 339 | 339 | 340 | 340 |
| Ambiguity /340 | 320 | 337 | 337 | 339 | 339 |
| Unsupported /26 | 13 | 26 | 26 | 26 | 26 |
| Other labelled details /340 | 302 | 332 | 332 | 340 | 340 |
| End-to-end /340 | 98 | 292 | 294 | 337 | 339 |
| Returned looks | 949 | 1,166 | 1,176 | 1,306 | 1,316 |
| Missed required stops | 13 | 0 | 0 | 0 | 0 |
| Detected fixture violations / invented IDs | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |

**First-pass hybrid accuracy was 86.5%.** Rules alone scored 85.9%. On a per-request comparison, the first hybrid pass gained 196 end-to-end matches over the baseline and dropped none. Compared with the expanded rules, it gained two and dropped none. The model supplied two useful additional interpretations, for a model running errands and romance from a bygone era. The large change from 8.1 mainly came from phrase handling. The raw encoder identified just 85/148 subjective goals, with 340/340 valid projections and median/p95 inference of 69.82/74.90 ms. There is no free-form JSON generation. The application created and validated the structured projections. The first hybrid pass consulted 169 signals and accepted two novel suggestions. The final pass consulted 195 and accepted two. Treating the classifier as the sole interpreter would lose substantial information.

**After corrections**, including possessive phrases such as “my mood”, accented café, grouped bans and first-meeting language, 339/340 passed (99.7%). This is a seen-data regression result. The remaining example says “today” and “tmrw” in the same request. The system retained the shorts exclusion and requested the day, while the label expected immediate generation. The frozen expectation was left intact.

## Live Studio and regression checks

The production app ran on loopback with the real local wardrobe. Chrome was launched headlessly with separate Playwright profiles via `STUDIO_PLAYWRIGHT` and `STUDIO_BROWSER`. Use `node tests/stylist-browser.mjs`, `node tests/language-browser.mjs` and `node tests/studio-browser.mjs` on a configured local instance. The browser suites use the current 58-piece inventory, so fixture-specific assertions and names may need updating if that inventory changes.

- **20 Phase 8.2 checks.** Tested an expensive look without overdressing, a cute sophisticated college look, meeting his parents, off-duty model without shorts, feminine vintage without skirts, a Pinterest-inspired café request, a corset request, comfortable travel, mixed temperatures and one accent on neutrals. Verified actual structured requests, IDs, served fitted PNG bytes against displayed layers, previous selection on clarification, alternative navigation and specific evidence in Advice.
- **Wardrobe limitation.** No current entry has a confirmed Corset subtype. The corset request produced a clarification and left the outfit untouched. A separately selected Black Lace-Trim Top with a smart-casual request was kept across results. It was never relabelled. A synthetic confirmed corset was exercised in automated resolution and exclusion tests.
- **Model and failure handling.** A live response identified the local fashion encoder. “Romance from a bygone era” received a model-supplied romantic/vintage interpretation that needed review before dressing. Three of three browser fault scenarios (network failure, injected unrecognised ID field, delay beyond deadline) fell back to the rules and preserved both manual No skirts and spoken No shorts. Unit tests also cover provider unavailability, cancellation, an unresponsive provider, corrupt weights and malformed proposals. No technical diagnostics or secrets appear in Options.
- **45 earlier browser checks.** The 21 language and 24 manual Studio checks passed on the integrated build. These included independent layers, manual coat composition, automatic dressing, partial completion, changing a layer, regeneration, explicit save, failed images, persistent constraints and Reset. The new suite was repeated after a final preview wording adjustment.
- **Private evidence.** Local files in `.millicent-data/phase8-2/` include `request.png`, `advice-1.png`, `advice-2.png`, `cafe.png`, `unconfirmed.png`, `accent.png`, `confirm.png`, `stylist-results.json`, first-pass and rerun reports and isolated model timings. None are in Git.

| Check | Result |
| --- | --- |
| Application tests including seven hybrid tests | 118 passed |
| Python unittest discovery | 131 passed |
| Original parser evaluation | 393/393, 1,560 synthetic looks |
| TypeScript no emit, ESLint excluding ignored local data, production webpack build | Passed |
| Stored media | All 232 digests and the aggregate of 58 garment rows matched the historical local proof |
| Previews | 58/58 ready PNGs, 57 hashes unchanged since before 8.1, Ivory Coat using the validated 8.1 coat-v8 correction |
| Startup | Backup verified, no pending migrations. The launcher can time out during warm-up. Follow-up health and browser checks verified the actual services. |

No recognition or fitting code, doll artwork or wardrobe assets were changed. The puffer collar repair remains in place. The reported long-coat defects are still unconfirmed because the original screenshots were unavailable. The 78 historical unresolved cases remain open. All 12 unrelated working-tree asset entries were preserved.

## Scope and next checkpoint

The model is deliberately narrow. It does not reason over the whole wardrobe, infer arbitrary dress codes or hold a conversation. Unfamiliar modifiers, unusual colours, ambiguous dates and compound instructions can still be missed or require a clearer phrase. The learned suggestions improved two examples on this corpus. The test results do not establish broad conversational accuracy or the subjective appeal of any generated look. Alternative comparisons are against the first ranked look even if its image subsequently fails in the browser. No private user text is added to the evaluation corpus.

Modified files by area

- Local inference and benchmark — `cv_service/api.py`, `cv_service/stylist.py`, `cv_service/stylist_benchmark.py`, `cv_service/tests/test_stylist.py`.
- Language and styling — `lib/styling/language/provider.ts`, `lib/styling/language/hybrid.ts`, `lib/styling/request.ts`, `lib/styling/profile.ts`, `lib/styling/context.ts`.
- Studio — `app/api/stylist/route.ts`, `components/studio/OutfitControls.tsx`, `lib/wardrobe-server/studio-outfits.ts`, `lib/wardrobe-server/advice.ts`.
- Verification — `package.json`, `tests/hybrid.test.mjs`, `tests/stylist-held-out.mjs`, `tests/stylist-evaluate.mjs`, `tests/stylist-browser.mjs` and this report.

Recommended next checkpoint is to collect independently phrased, consented examples, measure ambiguous requests on a larger variety of wardrobes and define which restrictions could safely carry across turns. Phase 8.3 conversational memory has not started.
