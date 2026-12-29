# Phase 7.5 | Context and personal style

Starting point `144afb9`. Evaluation takes a single explicit selection. No outfit generation, ranking, tracking, new interface, image processing or cloud service is involved.

## Checkpoints

### 7.5A · Define optional styling requests and versioned local preferences

The optional fields in `StylingRequest` include occasion or a custom definition, activity and intensity, time, setting, season, weather, formality, multiple canonical aesthetics, temporary preferences, constraints and an optional complete inventory for availability checks. `StyleFeedback` describes future signals only. No events are collected.

Use `styleProfileStore()` in the browser. Its read, update, remove and reset methods use the origin's localStorage under `millicent-style-profile`. Explicit version 1 records have separate preferences and constraints. New records are neutral. The earlier `millicent-closet-profile-v2` record supplies favourite colours, avoided colours and recognised favourite styles when the new record is absent. Free-text restrictions and rejection history are never interpreted. The legacy record and saved looks stay intact. Updates merge fields within sections. Reset records neutral values to prevent stale imports. Invalid data, unknown versions or storage errors interrupt the operation so a caller cannot silently bypass an exclusion. The caller should offer review or explicit reset.

Weather is an optional value. A future caller can await `WeatherProvider.read()` outside scoring, then supply its result as request.weather. `fixedWeather` returns isolated fixtures. No forecast service, location or credentials are required. Four tests and TypeScript passed.
