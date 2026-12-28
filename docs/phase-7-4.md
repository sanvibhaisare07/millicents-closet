# Phase 7.4 | Silhouette, proportion and layering

Starting commit `62830e1`. These pure styling functions evaluate an explicit Studio selection. They never alter a garment, compose a flat image, change fitting rules or save recommendations.

## Implementation checkpoints

### 7.4A · Describe independent shape traits and validate projected landmarks

The shared selection check accepts the four Studio slots, rejecting duplicate IDs, duplicate slots and conflicting one-pieces. Only overalls and dungarees allow a top underneath. The colour calculation retains its own visibility estimates.

`shapeFromIntelligence` reads effective schema 7.1 fields including corrections. Explicit inputs take precedence over fitting fallbacks. `describeShape` records cut, construction, detail, ease and volume separately. A fitted waist can coexist with a full sleeve or flared skirt. Unknown measurements remain null. Values for ease and volume use an ordinal 0–1 scale. They are descriptive estimates.

The adapter reads validated pairs of target landmarks on the current 780 × 2016 canvas. Shoulder, bust, waist, hip and hem spans are fractions of canvas width. Vertical positions are fractions of canvas height, measured from the top. Structure targets in pixels are a fallback. Mismatched versions, categories or IDs are ignored. These spans describe the projection only. Bounding boxes never determine fit. Confidence reflects field completeness times a quality prior, independent of aesthetic scoring. The first 17 styling tests and TypeScript passed.
