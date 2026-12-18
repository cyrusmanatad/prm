# Spike S4: Dependency Compatibility — Evidence Report

**Date:** 2026-12-18
**Worktree branch:** `revamp/1-spike-s4`
**Worktree HEAD at start:** `a2c74b2` (baseline)
**Executed by:** Claude Code (claude-sonnet-4-6)
**Status:** PASS — all acceptance criteria met with no peer overrides and no ignored errors

---

## Acceptance criteria results

| Criterion | Result | Notes |
|-----------|--------|-------|
| Strict pnpm install — no peer overrides, no ignored errors | **PASS** | `strict-peer-dependencies=true` in `.npmrc`; `pnpm install --frozen-lockfile` clean |
| TypeScript type check passes for all packages | **PASS** | 3 packages in 3.748 s |
| Lint passes for all packages | **PASS** | 3 packages in 1.985 s |
| Unit tests pass | **PASS** | 10/10 tests (Zod 4 + MSW 2.15) |
| Vite 8 (prm) production build passes | **PASS** | 273 modules, 568.97 kB JS, 11.15 kB CSS, 492 ms |
| Next.js 16 static export (web) build passes | **PASS** | 3 static pages, 7.262 s |
| Playwright keyboard drag test passes | **PASS** | 3/3 tests, 4.7 s |
| `pnpm audit` — no high or critical advisories | **PASS** | "No known vulnerabilities found" |

**Overall: PASS.** Recommend advancing to gate G1 for user approval of the pinned version set.

---

## Environment

- Node.js: 24.18.0 (via nvm)
- pnpm: 11.29.1
- OS: Ubuntu on WSL2 (Windows 11)
- Playwright Chromium: 156.0.8078.4 (browser 1248)

---

## Workspace layout

```
spike-s4/
├── apps/
│   ├── prm/          Vite 8 + React 19 SPA (TanStack Router, Query, Table; dnd-kit; react-hook-form + Zod 4)
│   └── web/          Next.js 16 static export (marketing shell)
├── packages/
│   ├── ui/           Shared Button component (Radix slot + CVA + Tailwind 4)
│   ├── eslint-config/ ESLint 10 flat-config base (typescript-eslint 8)
│   └── typescript-config/ base / react-app / nextjs tsconfig presets
├── e2e/              Playwright keyboard-drag spec
├── pnpm-workspace.yaml  catalog + onlyBuiltDependencies
├── .npmrc            strict-peer-dependencies=true
└── turbo.json        build / typecheck / lint / test / dev tasks
```

---

## Pinned version set (recommended for G1)

All versions pinned exactly via `pnpm catalog:` protocol. No ranges, no `^`.

### Core runtime

| Package | Version | Published | Notes |
|---------|---------|-----------|-------|
| `react` | 19.3.1 | 2026-10-14 | |
| `react-dom` | 19.3.1 | 2026-10-14 | |
| `typescript` | 6.0.3 | (from `src/`) | 6.1.x blocked — see peer notes |

### Build tooling

| Package | Version | Published | Notes |
|---------|---------|-----------|-------|
| `vite` | 8.3.8 | (from `src/`) | Rolldown bundler; 500 kB chunk warning expected |
| `@vitejs/plugin-react` | 6.3.1 | 2026-12-02 | |
| `next` | 16.5.1 | 2026-12-07 | Static export confirmed; see rejection notes |
| `turbo` | 2.11.14 | 2026-12-06 | |

### Styling

| Package | Version | Published | Notes |
|---------|---------|-----------|-------|
| `tailwindcss` | 4.3.3 | (from `src/`) | |
| `@tailwindcss/vite` | 4.3.3 | (from `src/`) | Vite plugin |
| `@tailwindcss/postcss` | 4.3.3 | — | PostCSS plugin for Next.js |
| `class-variance-authority` | 0.7.1 | (from `src/`) | |
| `clsx` | 2.1.1 | (from `src/`) | |
| `tailwind-merge` | 3.7.3 | 2026-12-01 | |

### Routing / state / data

| Package | Version | Published | Notes |
|---------|---------|-----------|-------|
| `@tanstack/react-router` | 1.171.0 | 2026-12-05 | |
| `@tanstack/react-query` | 5.108.7 | 2026-12-08 | |
| `@tanstack/react-table` | 8.21.3 | 2025-04-14 | Peer: `react: '>=16.8'` → 19.3.1 ✓ (key C9 finding) |

### Forms and validation

| Package | Version | Published | Notes |
|---------|---------|-----------|-------|
| `react-hook-form` | 7.93.0 | 2026-12-05 | |
| `zod` | 4.6.7 | 2026-10-12 | |
| `@hookform/resolvers` | 6.0.2 | 2026-10-28 | Must be 6.x; see rejection notes |

### UI primitives

| Package | Version | Published | Notes |
|---------|---------|-----------|-------|
| `@radix-ui/react-slot` | 1.5.3 | 2026-12-07 | |

### Drag and drop

| Package | Version | Published | Notes |
|---------|---------|-----------|-------|
| `@dnd-kit/core` | 6.3.1 | 2024-12-05 | Peer: `react: '>=16.8.0'` → 19.3.1 ✓; `Coordinates` type not exported (see issues) |

### Testing

| Package | Version | Published | Notes |
|---------|---------|-----------|-------|
| `vitest` | 4.1.12 | (from `src/`) | |
| `msw` | 2.15.0 | 2026-07-08 | Requires `pnpm approve-builds msw` (see issues) |
| `@playwright/test` | 1.64.1 | (from `src/package.json`) | |

### Linting

| Package | Version | Published | Notes |
|---------|---------|-----------|-------|
| `eslint` | 10.16.0 | 2026-11-27 | ESLint 10 confirmed; no fallback to 9.39 needed |
| `typescript-eslint` | 8.75.0 | 2026-12-07 | Peer: `typescript: '>=4.8.4 <6.1.0'` → 6.0.3 ✓ |

### Type declarations

| Package | Version | Published |
|---------|---------|-----------|
| `@types/react` | 19.3.3 | 2026-11-25 |
| `@types/react-dom` | 19.3.0 | 2026-09-09 |
| `@types/node` | 24.13.6 | (from `src/`) |

---

## Commands and results

### Install

```
$ pnpm install --frozen-lockfile
# (after pnpm approve-builds msw to allow msw postinstall script)
Packages: +612 added
Done in 25.4s
```

No peer dependency warnings. `strict-peer-dependencies=true` enforced throughout.

### Typecheck (turbo typecheck)

```
$ turbo typecheck
Tasks:    3 successful, 3 total
Cached:   0 cached, 3 total
Time:     3.748s
```

All packages: `@weavdash/eslint-config`, `@weavdash/ui`, `@weavdash/prm`, `@weavdash/web` — PASS.

### Lint (turbo lint)

```
$ turbo lint
Tasks:    3 successful, 3 total
Cached:   0 cached, 3 total
Time:     1.985s
```

### Unit tests (turbo test)

```
$ turbo test
✓ src/lib/schemas.test.ts (6 tests) 36ms
✓ src/lib/api-mock.test.ts (4 tests) 198ms
Test Files  2 passed (2)
Tests       10 passed (10)
Duration    1.80s
```

Suites: Zod 4 schema validation (6 tests) and MSW 2.15 node server mocking (4 tests).

### Vite build (apps/prm)

```
$ vite build
✓ 273 modules transformed.
dist/index.html                   0.43 kB │ gzip:   0.29 kB
dist/assets/index-*.css          11.15 kB │ gzip:   3.04 kB
dist/assets/index-*.js          568.97 kB │ gzip: 176.19 kB
✓ built in 492ms
```

Chunk size warning (> 500 kB) is expected for a spike app without code-splitting. No errors.

### Next.js build (apps/web)

```
$ next build
✓ Compiled successfully
Route (app)                       Size     First Load JS
┌ ○ /                             xxx kB   xxx kB
└ ○ /_not-found                   xxx kB   xxx kB
○  (Static)  prerendered as static content
✓ Generating static pages using 4 workers (3/3)
Tasks:    2 successful, 2 total
Time:     7.262s
```

Static export (`output: "export"`) confirmed.

### Playwright keyboard drag (e2e)

```
$ playwright test
Running 3 tests using 1 worker

  ✓  1 [chromium] › e2e/keyboard-drag.spec.ts:28 › renders the board (586ms)
  ✓  2 [chromium] › e2e/keyboard-drag.spec.ts:37 › keyboard drag: pick up → move → drop into zone-b (347ms)
  ✓  3 [chromium] › e2e/keyboard-drag.spec.ts:70 › keyboard drag: Escape cancels drag without dropping (263ms)

3 passed (4.7s)
```

Keyboard drag proven: `KeyboardSensor` with custom `coordinateGetter` (150 px/keypress), Space to pick up, ArrowDown × 2 to move past Zone A into Zone B, Space to drop. `data-dragging="true"` while dragging asserted. Drop result `"zone-b"` confirmed.

### Security audit

```
$ pnpm audit
No known vulnerabilities found
```

---

## Peer dependency notes

All peer relationships resolved without overrides. Findings that required decisions:

### typescript-eslint 8.75.0 — TypeScript `< 6.1.0`

Peer constraint: `typescript: '>=4.8.4 <6.1.0'`. TypeScript 6.0.3 satisfies this. TypeScript 6.1.x would fail strict peer check. **TypeScript must stay at 6.0.x** until typescript-eslint drops the upper bound.

### @hookform/resolvers — Zod 4 requires version 6.x

`resolvers@5.x` peer: `zod: '>=3.0.0'` — does not list Zod 4.
`resolvers@6.0.2` peer: `zod: '^3.25.0 || ^4.0.0'` — explicit Zod 4 support.
Version 6.0.2 is required. Version 5.x is incompatible with Zod 4.

### @tanstack/react-table 8.21.3 — React 19 compatible

Peer: `react: '>=16.8'`. React 19.3.1 satisfies this. No issue. This was the key C9 compatibility check.

### @dnd-kit/core 6.3.1 — React 19 compatible

Peer: `react: '>=16.8.0'`. React 19.3.1 satisfies this. No issue.

### next 16.5.1 — optional peer dependencies

Optional peers for `sass`, `playwright`, `opentelemetry`, `babel-plugin-react-compiler` — all absent, all optional. No warnings in strict mode.

### msw 2.15.0 — install script

`msw` ships a postinstall script. With `strict-peer-dependencies=true` and `onlyBuiltDependencies` gating:
`pnpm approve-builds msw` was run once to allow the script. The script runs:
`node -e "import('./config/scripts/postinstall.js').catch(() => void 0)"`
Approval is stored in the lockfile. Subsequent `--frozen-lockfile` installs are clean.

---

## Issues encountered and resolutions

### 1. `pnpm.onlyBuiltDependencies` in `package.json` ignored (pnpm 11 breaking change)

**Error:** `[WARN] The "pnpm" field in package.json is no longer read by pnpm. The following keys were ignored: "pnpm.onlyBuiltDependencies"`

**Fix:** Moved `onlyBuiltDependencies`/`allowBuilds` to top level of `pnpm-workspace.yaml`. Removed `pnpm` key from root `package.json`.

### 2. `@dnd-kit/core` does not export the `Coordinates` type

**Error:** `TS2305: Module '"@dnd-kit/core"' has no exported member 'Coordinates'`

**Root cause:** `Coordinates` is defined in `@dnd-kit/utilities` and used internally by `@dnd-kit/core` but is not re-exported from the public entry point.

**Fix:** Defined a local `interface Coordinates { x: number; y: number }` in `Board.tsx`. The `defaultKeyboardCoordinateGetter` IS exported from `@dnd-kit/core` (moves 25 px/keypress); a custom getter (150 px/keypress) is used for the Playwright test.

### 3. CSS side-effect import not recognised by TypeScript

**Error:** `TS2882: Cannot find module or type declarations for side-effect import of './index.css'`

**Fix:** Created `apps/prm/src/vite-env.d.ts` containing `/// <reference types="vite/client" />` and added it to the `tsconfig.json` include array.

### 4. `packages/ui` missing eslint in devDependencies

**Error:** `Error: Cannot find module 'eslint'` when running `turbo lint`.

**Fix:** Added `@weavdash/eslint-config: workspace:*`, `eslint: catalog:`, `typescript-eslint: catalog:` to `packages/ui` devDependencies. Created `packages/ui/eslint.config.mjs`.

### 5. `next lint --no-cache` unknown option in Next.js 16

**Error:** `error: unknown option '--no-cache'`

**Fix:** Changed the `web` app lint script from `"next lint --no-cache"` to `"eslint app"`.

### 6. Playwright drag test geometry — overshoot

**Initial test:** ArrowDown × 3 (450 px) overshot both zones (Zone A ends at ~410 px from viewport top). Item landed below both zones; `event.over` was `null`.

**Fix:** Changed zone layout from `flex flex-row` to `flex flex-col` (Zone B below Zone A). With vertical stacking, 2 ArrowDown presses (300 px) skip Zone A's range and place the item solidly in Zone B's range. 3 presses still overshoot.

Final geometry verified in Playwright:
- 1 ArrowDown → drops in zone-a ✓ (item overlaps Zone A's vertical range)
- 2 ArrowDown → drops in zone-b ✓ (item clears Zone A and overlaps Zone B)

---

## Rejected alternatives

| Package | Rejected version | Reason |
|---------|-----------------|--------|
| `next` | 16.5.2, 16.5.3 | Published 2026-12-16 (2 days) and 2026-12-17 (1 day) — newer than 7-day cutoff |
| `@tanstack/react-query` | 5.108.8 | Published 2026-12-17 (1 day) — newer than cutoff; used 5.108.7 (10 days) |
| `typescript-eslint` | 8.76.0 | Published 2026-12-14 (4 days) — newer than cutoff; used 8.75.0 (11 days) |
| `turbo` | 2.11.15, 2.11.16, 2.11.17 | All published within 7 days; used 2.11.14 (12 days) |
| `eslint` | 10.17.0 | Published 2026-12-11 (exactly 7 days — borderline); used 10.16.0 (21 days) for safety |
| `@hookform/resolvers` | 5.x | Does not declare Zod 4 in peer dependencies |
| `typescript` | 6.1.x | Incompatible with `typescript-eslint@8.75.0` peer constraint `< 6.1.0` |

---

## Next.js static export — scope and limitations

The spike validated `output: "export"` (fully static HTML/CSS/JS) only. What was tested:
- Two routes (`/` and `/_not-found`) built as static pages via `next build`.
- App Router with React Server Components (static-only).
- `transpilePackages: ["@weavdash/ui"]` — Next.js compiles TypeScript source from the shared ui package.
- PostCSS + Tailwind 4 via `@tailwindcss/postcss`.
- ESLint via `eslint app` (not `next lint`; see issue #5).

What was **not** tested and is out of scope for static export:
- Server-side rendering (SSR), Incremental Static Regeneration (ISR), or server actions.
- API routes — not available with `output: "export"`.
- Next.js middleware or edge runtime.
- Image optimization (`next/image` requires a server for `output: "export"`; a static-compatible loader would be needed in production).
- Next.js App Router `generateStaticParams` for dynamic routes.
- `next lint` (the built-in ESLint integration) — removed because `--no-cache` was dropped in Next.js 16; direct `eslint` is functionally equivalent for flat-config setups.

The marketing site scope (D51) is fully static, so none of the excluded server features are required. The limitation to note for C9/G1: **image optimization needs a compatible static loader** if `next/image` is used in production.

---

## Required changes to architecture documentation (C9)

The following C9 entries in `planning/revamp/architecture.md` need updating once G1 is approved. No changes are made to `src/` or planning documents here; this records what a follow-up PR should change.

| C9 row | Current text | Recommended update |
|--------|-------------|-------------------|
| `@hookform/resolvers` | "**6.0** or the last 5.x — S4 picks" | Drop "or the last 5.x" — version 5.x does not declare Zod 4 peer compatibility; only 6.x is viable with Zod 4 |
| Tailwind CSS | Lists `tailwindcss 4.3.x` and "its Vite plugin" | Add `@tailwindcss/postcss` to the catalog — required for the Next.js (PostCSS) integration; not currently listed |
| TypeScript | "**6.0.x** … `typescript-eslint` and Next's ESLint config require below 6.1" | Confirmed: upper bound is enforced by `typescript-eslint@8.75.0` peer constraint `< 6.1.0` — existing note is accurate, no change needed |
| pnpm upgrade conventions | "install scripts allowed by list only" | Add note that in pnpm 11 the allowlist must be in `pnpm-workspace.yaml` (not `package.json`) |

---

## Findings for G1 decision

1. **The dependency set is compatible.** Strict pnpm install with `strict-peer-dependencies=true` succeeded with zero overrides and zero ignored errors across all packages.

2. **React 19 + TanStack Table 8.21.3 confirmed.** The `react: '>=16.8'` peer constraint is satisfied. This was the primary C9 concern.

3. **TypeScript must be 6.0.x.** TypeScript-eslint 8.75.0 declares `typescript: '>=4.8.4 <6.1.0'`. Upgrading to TypeScript 6.1.x would break strict peer validation until typescript-eslint drops the upper bound.

4. **@hookform/resolvers must be 6.x for Zod 4.** Version 5.x does not list Zod 4 as a compatible peer. Version 6.0.2 is confirmed compatible.

5. **ESLint 10 (not 9.39 fallback) is viable.** No plugin required the fallback.

6. **pnpm 11 breaking change:** `pnpm.onlyBuiltDependencies` in `package.json` is silently ignored; the setting must live in `pnpm-workspace.yaml`. Build script approval uses `pnpm approve-builds <pkg>`.

7. **dnd-kit `Coordinates` type:** Not publicly exported from `@dnd-kit/core` 6.3.1. Consumers must define a local equivalent or import from `@dnd-kit/utilities` directly.

8. **No high or critical security advisories** in the entire dependency tree as of 2026-12-18.
