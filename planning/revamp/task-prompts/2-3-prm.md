# Task 2.3a: React PRM foundation

Agent: Claude. Branch `revamp/2-prm-foundation`, created from `revamp/2-app-foundation`. Another agent builds `apps/web` at the same time from the same commit.

## Goal

A minimal React app in `apps/prm` that builds alone and uses the shared `Button`. It is a shell for later phases, not a product screen.

## Before you start

1. `git status --short` is empty, and `git rev-parse HEAD` equals `git rev-parse revamp/2-app-foundation`. If not, stop and report.
2. Run `pnpm install --frozen-lockfile`. If `pnpm` is missing, stop and ask; the root `README.md` explains the setup.
3. Read `packages/README.md` and C1–C5 in `planning/revamp/architecture.md`. The Vue and Laravel rules in the root `AGENTS.md` do not describe this app; its safety rules and commit rules do apply.

## Files you own

Everything in `apps/prm/` **except** `package.json`. Already there: `package.json`, `tsconfig.json`, `eslint.config.js`.

**Never change:** any root file, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, any `package.json`, `packages/`, `scripts/`, `.github/`, `.claude/`, `.agents/`, `planning/`, `src/`, `apps/web/`. If you need a new dependency or a shared change, stop that part, finish the rest, and report exactly what you need and why.

## Build

- `index.html` and `vite.config.ts` with the React plugin. Put the Vitest settings in the same file, so that Vitest does not pick up `e2e/`.
- `src/app/`: entry point, router, query client and error boundary. `src/routes/`: route files. Create no empty folders for later features.
- **TanStack Router:** routes written in code. The file-based generator needs a package that is not approved. Register the router type. Include a not-found screen.
- **TanStack Query:** one client with the defaults from C5: stale after 30 s, removed after 5 min, reads retry at most twice, writes never retry. There is no query yet.
- **Error boundary:** one around the whole app and one for routes. Show a short plain message and a way to reload. Never show the error text or stack to the user. An `error` is `unknown`; narrow it.
- **One placeholder route** at `/` with a heading and `Button` from `@weavdash/ui/button`.
- Plain semantic HTML. No styling system, design tokens or fonts; they come in Phase 3.

## Tests

- **Vitest** (`test/`): the query defaults, including the retry rule, and the route table.
- **Playwright** (`e2e/`, Chromium, against `pnpm preview`): the placeholder shows the shared button; an unknown address shows the not-found screen; an error thrown while rendering shows the error screen without its text. Trigger that error from the test, not through a route or switch that ships in the app.

## Not in scope

API calls or mocks, sign-in, sessions, workspace selection, the workspace header, product data or screens, forms, tables, drag and drop, styling, deployment, CI.

## Ports

Development 3100, preview 3101. They are fixed in `package.json`. Never use 3200 or 8000–8013.

## Done when

From the repository root, all of these pass:

```sh
pnpm install --frozen-lockfile
pnpm check:workspace && pnpm format:check
pnpm exec turbo run typecheck lint test build --filter @weavdash/prm --force
pnpm --filter @weavdash/prm test:browser
git diff --name-only revamp/2-app-foundation HEAD   # only apps/prm/, without package.json
```

Also open the dev server once and confirm that the page renders without console errors.

Commit locally with a short imperative subject. **Do not push, open a pull request or merge.** Report: files, commands with results, anything you could not verify, and any shared change you need. Then stop.
