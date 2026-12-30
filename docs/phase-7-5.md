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
