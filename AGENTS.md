<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Checkpoint commits

Automatically commit each meaningful, tested checkpoint before starting the next
one. Inspect Git status first, run the relevant checks and stage only the intended
changes. Use small, descriptive commits. Preserve unrelated user changes and keep
credentials, secrets, private photos, model caches and large generated outputs out
of Git. Do not commit a failing implementation as completed work.

Do not wait for confirmation to commit. Push only when the user explicitly asks.
Report the final commit hash and working-tree status.
