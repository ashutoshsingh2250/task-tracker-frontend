# Task Tracker frontend

Next.js PWA for Task Tracker. Clone it into `task-tracker/task-tracker-frontend/`, next to the root repository. The full local setup is in the root repository's `README.md`. Working rules are in `../AGENTS.md`, and the visual direction is in `../docs/DESIGN.md`.

## Setup

```bash
npm install
npm run hooks:install   # once per clone: enables the gitleaks pre-commit hook in .githooks/
```

The pre-commit hook scans staged changes with the same pinned gitleaks image as CI. Docker must be running when you commit; if it is not, the hook stops the commit and says so.

## Commands

```bash
npm run dev          # Next.js dev server on :3000
npm run lint
npm run typecheck
npm run test         # Vitest
npm run test:e2e     # Playwright
npm run build
```
