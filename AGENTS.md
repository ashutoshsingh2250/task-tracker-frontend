# AGENTS.md: Task Tracker frontend

This repository is the frontend of Task Tracker. It is cloned into `task-tracker/task-tracker-frontend/`, next to the root repository (docs and infra) and the backend repository (`task-tracker/task-tracker-backend/`).

Before any work, read:

1. `../AGENTS.md` (working rules; they apply here in full)
2. `../PROJECT_SPEC.md` (scope, stack, phases)
3. `../docs/DESIGN.md` (required before any UI work)

The frontend talks to the backend only through the HTTP API. The API client in `lib/api/generated` is generated from the pinned document in `openapi/`. Update the pin with `npm run api:pull`, then run `npm run api:generate`. Never edit either by hand.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
