# Phase 7.5 | Context and personal style

Starting point `144afb9`. Evaluation takes a single explicit selection. No outfit generation, ranking, tracking, new interface, image processing or cloud service is involved.

## Checkpoints

### 7.5A · Define optional styling requests and versioned local preferences

The optional fields in `StylingRequest` include occasion or a custom definition, activity and intensity, time, setting, season, weather, formality, multiple canonical aesthetics, temporary preferences, constraints and an optional complete inventory for availability checks. `StyleFeedback` describes future signals only. No events are collected.

Use `styleProfileStore()` in the browser. Its read, update, remove and reset methods use the origin's localStorage under `millicent-style-profile`. Explicit version 1 records have separate preferences and constraints. New records are neutral. The earlier `millicent-closet-profile-v2` record supplies favourite colours, avoided colours and recognised favourite styles when the new record is absent. Free-text restrictions and rejection history are never interpreted. The legacy record and saved looks stay intact. Updates merge fields within sections. Reset records neutral values to prevent stale imports. Invalid data, unknown versions or storage errors interrupt the operation so a caller cannot silently bypass an exclusion. The caller should offer review or explicit reset.

Weather is an optional value. A future caller can await `WeatherProvider.read()` outside scoring, then supply its result as request.weather. `fixedWeather` returns isolated fixtures. No forecast service, location or credentials are required. Four tests and TypeScript passed.

### 7.5B · Enforce independent exclusions and report unresolved requirements

Request preferences override the same soft profile fields for one evaluation. Constraint lists are unioned and exclusion switches stay active. A hard violation makes a candidate ineligible. Otherwise a missing required property or weak observation returns uncertain. Consumers should check both status and requiresResolution. A hard-versus-soft conflict calls for clarification even if the candidate itself complies. Check conflicts for field, optional garment ID, reason and action. Inventory is optional and only used for availability diagnostics. A required ID missing from a candidate is different from one absent from the entire wardrobe.

Checks cover exact IDs, categories, taxonomy-aware subtype phrases, effective colour swatches, cropped tops, sleeves, coverage, explicit seasons and optional strict aesthetic cues. Two matching canonical cues satisfy a required style. A model quality estimate below 0.5 signals uncertainty. No-midriff uses the base hem and waistband, with asymmetric cuts left uncertain. The schema adapter now passes through existing styling evidence. Eight tests and TypeScript passed.

### 7.5C · Evaluate occasion ranges, mixed aesthetics and manual weather

The 27 presets in `occasions` cover college, lectures, library, outing, shopping, coffee, brunch, dinner, date, houseParty, eveningParty, clubbing, concert, collegeFestival, campus, presentation, interview, meeting, internship, formal, semiFormal, family, festive, vacation, travel, outdoor and home. A custom occasion supplies name, activity, formality range and optional aesthetic hints. Activity can be overridden independently.

The eight ordered levels are lounge, very casual, casual, smart casual, business casual, semi-formal, formal and evening. Per-subtype ranges can be configured. Otherwise the estimated garment range uses existing tags, construction, material appearance, print, ease and length. The outfit uses the mean endpoints and a small structured outerwear adjustment. Each level outside the target costs 24 points from 94. More formal means one step above the preferred centre, with smart casual as the default reference. Event evidence also includes appropriate construction, occasion tags and optional aesthetic hints. Explicit aesthetics reuse all 16 canonical 7.4 contexts and average supported matches.

Temperature uses feels-like first. The default comfort interval is 18–25 °C. Above is hot, below is cool and over seven degrees below is cold. Humidity and wind can adjust the estimate when feels-like is absent. Active use raises the comfort estimate. Warmth uses upper layers, estimated thickness, sleeve and lower coverage. Removable layers count less in mixed indoor and outdoor conditions. Wind and rain checks abstain indoors. No water resistance, fabric composition, thermal performance or physical comfort is guaranteed. Actual weather supersedes generic seasonal evidence. Calendar month is never used. Regional seasonal tags are optional, with separate transitional and monsoon cues. Unknown seasons abstain. Twelve tests and TypeScript passed.

### 7.5D · Expose contextual scores and eligibility alongside existing styling results

Both `evaluateStyling` and `evaluateWardrobeStyling` accept request, profile, contextWeights and formalityRanges. The pre-existing overall score stays purely aesthetic. Contextual suitability has its own overall, scores, confidence, evidence and conflicts under `contextual`. This keeps the silhouette context bonus from being added twice. Phase 7.4's optional single context remains available. Use request.aesthetics for new multi-style requests. Preview readiness, physical feasibility and warnings remain separate. A consumer must check `mayRecommend`, eligibility and unresolved conflicts first. No score or preview availability changes a hard decision.

Default relative context weights are occasion 22, formality 14, aesthetic 14, weather 18, season 6, comfort 12, practicality 10 and personal alignment 18. Occasion includes its own formality, so the standalone formality weight applies when occasion is unavailable or disabled. Null components abstain. An empty request with no user preferences returns null contextual suitability while retaining the normal style evaluation. Contextual confidence reflects input quality and relevant missing fields. It is an estimate, not a probability.

Personal alignment averages observed votes per preference field. Colours use the existing effective swatches and perceptual distances. Neutral or colourful area uses equal garment contributions with within-garment coverage. Silhouette and cut, subtypes, lengths, rises, sleeve and neck construction, category and pattern preferences use observed matches. Fit, movement, travel, coverage and layer count contribute separately to comfort and practicality. The response includes a structured compromise when weather evidence conflicts with the selected layers. Sixteen context tests, all 76 application tests, TypeScript and lint passed.

### 7.5E · Check incompatible required slots and contextual evidence quality

Two different required IDs cannot occupy one Studio slot. A required one-piece and bottom also conflict. When inventory is supplied, direct conflicts involving required garments can be identified before those pieces are selected. Preference confidence now reflects swatch and pattern reliability when those fields matter, without changing taste scores. Eighteen contextual tests and TypeScript passed.

### 7.5F · Exercise 300 fixed context and profile comparisons

C001–C270 compare ten fixed looks across all 27 occasion definitions. C271–C300 isolate weather, indoor transitions, personal tastes, exclusions, mixed aesthetics, inventory gaps, uncertain recognition and failed previews. These are controlled inputs. No case is chosen for its score. Tests assert unique inputs, valid bounds, stable ordering and explanations, immutable selection and profile data, and that a failed or uncertain constraint never yields a recommendation flag. All 19 contextual tests passed.

### 7.5G · Build an offline comparison report with paired wardrobe requests

Open `.millicent-data/phase7-5/review.html` privately. The 300 controlled C cases use illustrative diagrams. W001A–W039B repeat each of the same 39 wardrobe selections under two requests, with thumbnails of all 58 saved pieces. The sheet embeds local thumbnails for offline viewing. It is excluded from Git. Use the selector for constraints and trade-offs, search, enlarge an image or expand the evidence. All human reviews start Unreviewed. Export judgements before closing. No feedback is tracked.

Verified 378 cards, 174 thumbnail placements, 58 distinct images, filters, search, the export payload and the rendered desktop layout. The first review exposed a weak interview assessment for W001B, documented below. The full application suite passed 79 tests. TypeScript and lint passed.

### 7.5H · Explain formality gaps and respect explicit dress codes

W001B initially described a tank top, denim shorts and denim jacket as suitable for an interview even though the entire estimated formality interval fell below the target. The evaluator now states when the whole range falls short. A short hem contributes a soft coverage cue only for a dressier work request with an existing formality gap. An explicit casual dress code removes that condition. No category is banned. W001B changed from 73 to 65 while W001A retained 78. A focused test verifies the override. All 80 application tests, TypeScript and lint passed. The review was regenerated and rechecked.

## How to call the service

```ts
import { evaluateWardrobeStyling } from "./lib/styling/evaluate.ts";
import { styleProfileStore } from "./lib/styling/profile.ts";
import { fixedWeather } from "./lib/styling/request.ts";

const store = styleProfileStore();
const request = {
  occasion: "college",
  setting: "mixed",
  aesthetics: ["feminine", "streetwear"],
  weather: await fixedWeather({ temperatureC: 32, humidityPercent: 75 }).read(),
  preferences: { comfort: ["movement"] },
  constraints: { excludedSubtypes: ["skirt"] },
} as const;
const evaluation = evaluateWardrobeStyling(selection, { request, profile: store.read() });
```

Pass the already selected layers as an array of objects containing `intelligence` plus optional `fitting` and `warnings`. Use `evaluateStyling` with direct structured ShapeInput records for offline cases. Use `evaluateContext` for the contextual axis alone. There is no browser storage access inside those functions. Only invoke the store in a browser or pass a storage adapter. For an explicit edit use `store.update({ preferences: { rises: ["high"] } })`, then `store.remove("preferences", "rises")` to clear that field. `store.reset()` changes only this profile. The review does not read a real personal profile.

### Request and response contract

| Input | Meaning |
| --- | --- |
| occasion, activity, activityLevel, time, setting | Preset or custom occasion, intended task, low/moderate/high movement, day part and indoor/outdoor/air-conditioned/mixed setting |
| weather, season | Optional temperatureC, feelsLikeC, humidityPercent, windKph, rain, qualitative conditions and season |
| aesthetics, formality | Canonical style list and an explicit level or more formal |
| preferences | Soft colours and palette, patterns, favourite/disliked categories, subtypes, silhouettes, lengths, rises, sleeves, necklines, formality, layering, comfortC, coverage and comfort |
| constraints | Required or excluded IDs, slots and subtypes, excluded colours, noCrops, noSleeveless, coverage, required seasons and aesthetics |
| inventory | Optional complete list of ShapeInput records solely for availability and shortage diagnostics |

Absent context does not change the underlying style score. Use the nested contextual fields for suitability, applicable evidence and missing properties. A context score can still be high when a hard rule blocks the candidate. Check eligibility before using scores. A conflict type distinguishes a contradiction, hard-vs-soft disagreement, unavailable ID, insufficient options, uncertain evidence, a selection violation or a contextual compromise. The entry includes an action. Never treat a compromise warning as permission to drop a required layer.

## Evaluation

| Collection | Cases | Eligible | Ineligible | Uncertain | Numerical score | No score |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Controlled studies | 300 | 289 | 8 | 3 | 288 | 12 |
| Saved garment comparisons | 78 | 68 | 9 | 1 | 70 | 8 |
| Total | 378 | 357 | 17 | 4 | 358 | 20 |

There were 38 flagged cases including trade-offs. Eligibility counts describe the hard rules only. The score abstains if there is no applicable soft evaluation, including some constraints-only requests.

| Example | Context suitability | Interpretation |
| --- | ---: | --- |
| C002 / C162 | 94 / 48 | Hoodie and sweatpants at college and at an interview |
| C271 / C272 | 89 / 29 | Cropped tank and shorts in hot and cold outdoor conditions |
| C281 / C282 | 95 / 33 | Same blouse and jeans with two explicit taste profiles |
| C290 | — | A required ID is also excluded. The contradiction needs resolution. |
| C297 | — | Low-confidence lower garment identity cannot establish a no-skirt requirement. |
| W001A / W001B | 78 / 65 | Same three wardrobe items against college and interview presets |

These paired cases check sensitivity and handling of missing evidence. They cannot establish universal fashion accuracy. All review choices remain unreviewed until a person records a judgement.

## Regression and reproduction

- All 125 Python tests, 80 application tests including 20 Phase 7.5 tests, TypeScript, lint and the production build passed. Existing colour, silhouette, layer selection and outfit composition tests remain enabled.
- The 58 complete wardrobe rows including corrections matched the starting snapshot. All 232 originals, cutouts, thumbnails and masks matched their SHA-256 digests. The local worker confirmed its models loaded and all 58 live previews returned PNGs after startup.
- No successful garment was re-fitted. The archived 312 records and recognition report matched their starting hashes. All 234 successful fitted files and 234 preview PNGs matched the previous archive byte for byte and retained their initial hashes. The 78 unresolved cases remain 52 surface extraction, 21 recognition, two geometry, two landmark and one segmentation failure.
- Re-scoring stored predictions against the existing labels reproduced the full recognition report. Broad recognition was 126/133 (94.7%), subtype 88/126 (69.8%) and colour 19/21 (90.5%). This is an archive regression check, not a fresh model benchmark.

From the repository root with the local worker dependencies installed, run the following. The full report expects the matching Phase 7.4 archive and the local wardrobe at http://127.0.0.1:3000. The fixtures-only command works offline without a wardrobe.

```powershell
.venv/Scripts/python.exe -m unittest discover -s cv_service/tests
npm test
node_modules/.bin/tsc.cmd --noEmit
npm run lint -- --ignore-pattern '.millicent-data/**'
npm run build
node --experimental-strip-types tests/context-review.mjs --fixtures-only
node --experimental-strip-types tests/context-review.mjs
```

## Files and next checkpoint

| Files | Responsibility |
| --- | --- |
| `lib/styling/request.ts`, `lib/styling/profile.ts` | Contracts, deterministic weather provider, profile persistence and validation |
| `lib/styling/evidence.ts`, `lib/styling/shape.ts`, `lib/styling/constraints.ts` | Effective appearance, coverage and hard rules |
| `lib/styling/occasion.ts`, `lib/styling/climate.ts`, `lib/styling/context.ts`, `lib/styling/evaluate.ts` | Component scores and combined response |
| `tests/context.test.mjs`, `tests/context-cases.mjs`, `package.json` | Test integration and controlled dataset |
| `tests/context-review.mjs`, `tests/review-page.mjs`, `docs/phase-7-5.md` | Offline review generator, shared report layout and implementation report |

These estimates cannot determine exact garment construction, a personal comfort threshold or a venue's actual dress code. Partial metadata can leave a high score supported by very few factors. Subtype checks use canonical labels and phrases. Availability can only be diagnosed against the supplied inventory. Browser storage is local to the origin and browser profile, and clearing site data removes it. No preference interface was added.

Next, review uncertain and conflicting cases with real users. For a future candidate selection system, apply structural checks and hard constraints first and preserve uncertainty, feasibility and preview warnings independently. Phase 7.5 stops at evaluation.
