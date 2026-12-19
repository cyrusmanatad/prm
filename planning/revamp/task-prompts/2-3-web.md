# Task 2.3b: Next.js marketing foundation

Agent: Codex. Branch `revamp/2-web-foundation`, created from `revamp/2-app-foundation`. Another agent builds `apps/prm` at the same time from the same commit.

## Goal

A minimal Next.js app in `apps/web` that exports static files, builds alone and uses the shared `Button`. It is a shell for Phase 7, not a marketing page.

## Before you start

1. `git status --short` is empty, and `git rev-parse HEAD` equals `git rev-parse revamp/2-app-foundation`. If not, stop and report.
2. Run `pnpm install --frozen-lockfile`. If `pnpm` is missing, stop and ask; the root `README.md` explains the setup.
3. Read `packages/README.md` and C1 in `planning/revamp/architecture.md`. The Vue and Laravel rules in the root `AGENTS.md` do not describe this app; its safety rules and commit rules do apply.

## Files you own

Everything in `apps/web/` **except** `package.json`. Already there: `package.json`, `tsconfig.json`, `eslint.config.js`.

**Never change:** any root file, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, any `package.json`, `packages/`, `scripts/`, `.github/`, `.claude/`, `.agents/`, `planning/`, `src/`, `apps/prm/`. If you need a new dependency or a shared change, stop that part, finish the rest, and report exactly what you need and why.

## Build

- `next.config.ts` with:
    - `output: 'export'` and `transpilePackages: ['@weavdash/ui']`;
    - `agentRules: false` and `experimental.agentUpgrade: false`. Otherwise `next dev` writes its own `AGENTS.md`. If such a file appears, delete it and report it.
- `app/layout.tsx`: `lang="en"`, a title and a description that say this is a placeholder, and `robots` set to no index.
- `app/page.tsx`: one placeholder page with a heading and `Button` from `@weavdash/ui/button`.
- `app/not-found.tsx`: a plain not-found page.
- Server components only. No client component is needed.
- Plain semantic HTML. No styling system, design tokens, fonts or images; they come in Phase 3.
- `next-env.d.ts`, `.next/` and `out/` are generated and ignored by Git. If Next.js rewrites `tsconfig.json`, report what it changed.

## Tests

- **Vitest** (`test/`): render the page and the not-found page with `react-dom/server`, and check the heading and the shared button. Add `vitest.config.ts` only if it is needed.
- **Static export:** after the build, confirm that `out/index.html` and `out/404.html` exist and that `out/index.html` contains the heading, the button and the no-index tag. Report the commands. Do not add a server package to look at the export.

## Not in scope

Marketing copy, real pages, contact forms, analytics, cookies, API calls, route handlers, middleware, sign-in, images, styling, deployment, CI. Make no claim about the product on the page.

## Ports

Development 3200. It is fixed in `package.json`. Never use 3100, 3101 or 8000–8013.

## Done when

From the repository root, all of these pass:

```sh
pnpm install --frozen-lockfile
pnpm check:workspace && pnpm format:check
pnpm exec turbo run typecheck lint test build --filter @weavdash/web --force
git diff --name-only revamp/2-app-foundation HEAD   # only apps/web/, without package.json
```

Also open the dev server once and confirm that the page answers on port 3200.

Commit locally with a short imperative subject. **Do not push, open a pull request or merge.** Report: files, commands with results, anything you could not verify, and any shared change you need. Then stop.
