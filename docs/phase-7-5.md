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
