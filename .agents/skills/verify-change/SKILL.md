---
name: verify-change
description: Choose and run the WeavDash checks required for the current changes (formatting, types, PHP and PostgreSQL suites, browser journeys) and report exact results. Use before claiming work is complete, committing or opening a PR.
---

# Verify a WeavDash change

## 1. Scope

Run `git status --short` and `git diff --name-only <base>...` (usually `main`). Group changed files by area.

## 2. Required checks by area

Run npm and PHP commands from `src/`, and Compose commands from the repository root with `--env-file src/.env`. Paths without a root folder are relative to `src/`. Run pnpm commands from the repository root.

| Changed | Run |
|---|---|
| `resources/js/**`, `resources/css/**`, frontend tests | `npm run format:check:changed`, `npm run typecheck`, `npm test`, `npm run build` |
| Visible UI | Relevant specs: `COMPOSE_PROJECT_NAME=weavdash npm run test:browser -- <spec> --project=desktop --project=mobile`, plus visual inspection at desktop and mobile widths |
| `app/**`, `routes/**`, `config/**` PHP | `php -l <files>`, `vendor/bin/pint --test`, `php artisan test --compact`, then the relevant PostgreSQL acceptance classes |
| `routes/**`, `app/Http/**`, `app/Tenancy/**`, sessions or sign-in | Also `python3 src/scripts/check-api-surface.py` from the repository root (own Compose project `weavdash-api-check`, about four minutes) and the acceptance classes `Api*Test`, `Workspace*Test` and `SessionContextTest` |
| An answer of an open `/api/app` route, `contracts/**` | `python3 src/scripts/check-contracts.py` (own Compose project `weavdash-contracts`, about a minute once the images are built) and `pnpm check:contracts`, both from the repository root |
| `database/**` | `python3 scripts/check-postgres-schema.py`, migrate and grant (see below), RLS SQL suites, `phpunit -c phpunit.pgsql.xml`, relevant acceptance classes |
| Tenant, role, privacy or authorization logic | Acceptance or Integration coverage of a denied cross-workspace case, even if PHP-only |
| `composer.*`, `package*.json` | `composer validate --strict` and `composer audit`, or `node scripts/check-npm-audit.mjs` |
| Markdown in `src/` | `npm run format:check -- <changed .md paths relative to src/>`; list them with `git diff --name-only --relative --diff-filter=ACMR main -- '*.md'` and `git ls-files --others --exclude-standard -- '*.md'` (`format:check:changed` skips Markdown) |
| `apps/**`, `packages/**` | `pnpm format:check`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `pnpm check:workspace`; run all packages, because the apps compile `packages/ui` |
| `apps/prm/**`, `packages/ui/**` behaviour | Also `pnpm --filter @weavdash/prm test:browser` (own build on port 3101, no Compose stack); one browser suite at a time |
| `apps/web/**`, `packages/ui/**` | Also `node scripts/check-static-export.mjs` after `pnpm build` |
| Visible UI in `apps/**`, `packages/ui/**` | Also visual inspection at desktop and mobile widths, and keyboard use |
| Root `scripts/**`, `.claude/hooks/**` | `pnpm check:workspace` (runs `scripts/*.test.mjs`), `pnpm format:check` |
| Root `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `turbo.json`, `.prettierrc.json` | `pnpm install --frozen-lockfile`, `pnpm peers check`, `pnpm audit:check`, then every `apps/**`, `packages/**` check |
| `planning/**`, root docs | `pnpm check:links`; indexes updated |

## 3. PostgreSQL suites need a disposable database

The RLS fixtures install test-only helpers and the acceptance suite writes synthetic data. Before running them against the shared `weavdash` stack, confirm that its database holds no demo or presentation data the user wants to keep; otherwise use a separate Compose project (`-p <name>`) or ask. Commands (see the root README):

```sh
docker compose --env-file src/.env run --rm migrate
docker compose --env-file src/.env run --rm migrate php scripts/grant-runtime.php
docker compose --env-file src/.env exec -T postgres psql -U postgres -d weavdash -v ON_ERROR_STOP=1 < src/tests/Integration/rls-fixtures.sql
docker compose --env-file src/.env exec -T postgres psql -U postgres -d weavdash -v ON_ERROR_STOP=1 < src/tests/Integration/rls.sql
docker compose --env-file src/.env run --rm app vendor/bin/phpunit -c phpunit.pgsql.xml
docker compose --env-file src/.env run --rm -T acceptance vendor/bin/phpunit -c phpunit.acceptance.xml --filter '<TestClass>'
```

Only one session at a time should run Acceptance or Browser suites against a given stack.

## 4. Report

List each command with its pass/fail result and counts, and the revision tested. Name every required check you did not run and why. A failure is reported with its output, never summarized as passing. WebKit projects run in CI only.
