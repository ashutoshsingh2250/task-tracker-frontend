# AGENTS.md: Task Tracker frontend

This repository is the frontend of Task Tracker. It is cloned into `task-tracker/task-tracker-frontend/`, next to the root repository (docs and infra) and the backend repository (`task-tracker/task-tracker-backend/`).

Before any work, read:

1. `../AGENTS.md` (working rules; they apply here in full)
2. `../PROJECT_SPEC.md` (scope, stack, phases)
3. `../docs/DESIGN.md` (required before any UI work)

1. **Inherit root rules.** Before work, read `../AGENTS.md` and follow its Owner Workflow Decisions, Golden Rules, and Agent Efficiency & Guardrails.
2. **Check deferral first.** Phase 1 frontend screens and PWA work are deferred until deliverable 15 (Admin console) backend completion. Do not create Phase 1 screens or run `npm run api:pull` unless the owner explicitly authorizes it.
3. **Scope and stack.** Next.js (App Router, TypeScript, Tailwind CSS) and Serwist PWA. Never import from `../task-tracker-backend/`.
4. **Targeted reading.** For authorized frontend work, read only the active row in `../docs/PHASES.md`, relevant sections of `../PROJECT_SPEC.md` and `../docs/DECISIONS.md`, and `../docs/DESIGN.md` Sections 3, 6, 8, and 9. Never read `node_modules/`, `.next/`, or lockfiles.
5. **API client.** `lib/api/generated` comes from the pinned `openapi/` document; never edit generated code or the pin by hand. Update the pin only with `npm run api:pull`, when authorized.
6. **Verification gate.** Before marking frontend work done, run `npm run lint`, `npm run typecheck`, `npm run test`, and `npm run build`. Follow the two-attempt circuit breaker in `../AGENTS.md` if a command fails.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
