# Frontend rebuild: target architecture

Source: the plan approved on 2026-12-15. Section codes (B4, C6 and so on) are kept so references work across files; [status](status.md) maps them.

## C1. Repository

```text
weavdash/
├── apps/
│   ├── prm/                 React + Vite SPA
│   ├── web/                 Next.js marketing site
│   └── prototype/           From Phase 4; removed at gate G3
├── packages/
│   ├── ui/                  Tokens, fonts, logo, shadcn components
│   ├── eslint-config/
│   └── typescript-config/
├── contracts/               Recorded synthetic API responses (fixtures/), their manifest and,
│                            until task 5.4 moves them to apps/prm, the client schemas
├── e2e/                     Playwright journeys for apps/prm
├── deploy/                  Nginx and Dockerfiles for the two frontends
├── src/                     Laravel + frozen Vue (renamed backend/ after cutover)
├── planning/  docs/  mockup/  .github/  AGENTS.md  CLAUDE.md
├── package.json  pnpm-workspace.yaml  pnpm-lock.yaml  turbo.json
```

```mermaid
flowchart TD
  TS[typescript-config] --> UI[packages/ui]
  ES[eslint-config] --> UI
  UI --> PRM[apps/prm]
  UI --> WEB[apps/web]
  UI --> PROTO[apps/prototype]
  FIX[contracts/fixtures] -. tests only .-> PRM
  API[Laravel in src/] -- records --> FIX
  PRM -- "/api/app, runtime" --> API
```

**Changes to your proposed structure, and why:**

| Proposed | Decision |
|---|---|
| `packages/design-tokens` | Folded into `ui`. Both consumers use `ui`, and Laravel emails cannot import either |
| `packages/api-client`, `types` | Kept inside `apps/prm`, the only API consumer. Extract when a second one appears |
| `packages/utils` | Not created. Such packages collect unrelated code |
| `backend/` | Same destination, later (R4) |

**Rules**
- Names are `@weavdash/*`. Apps never import apps; packages never import apps. ESLint enforces this.
- `ui` exports source through explicit subpaths (`@weavdash/ui/button`) with no root barrel. Vite compiles it; Next uses `transpilePackages`.
- Shared versions use a pnpm catalog with one lockfile. `src/` is outside the workspace and keeps npm, so Vue never joins the new installs, builds or tests.
- Versions and upgrade rules are in C9.
- Turbo tasks: `build`, `typecheck`, `lint`, `test`, `dev`. Hash environment variables explicitly. Start with the GitHub Actions cache, no remote cache service.
- Environment: only public values in `VITE_*` and `NEXT_PUBLIC_*`, validated at build. No secrets in either frontend.
- A new app needs its own deployment or audience. A new package needs two real consumers.

## C2. PRM application structure

```text
apps/prm/src/
├── app/           providers, router, query client, error boundary
├── routes/        thin route files: params, loader, guard, lazy screen
├── features/<domain>/
│   ├── api/       schemas, query options, mutations
│   ├── components/  screens/  lib/
│   └── index.ts   the only import surface for other features
├── components/    shells and app-level composites (DataTable, RecordHeader)
└── lib/           http, session, errors, money, dates
```

Features import other features only through `index.ts`. Business rules stay in Laravel: the client reads flags such as `canWrite` and never re-derives them.

## C3. Library choices

| Need | Choice | Reason in this product |
|---|---|---|
| Routing | TanStack Router | Filters, cursors, tabs and selected records live in URLs on nearly every screen, so typed and validated search parameters remove a class of bugs. Includes nested layouts, guards, loaders and code splitting |
| Server data | TanStack Query | Nearly all state is server state with versions and conflicts |
| Forms | React Hook Form + Zod | Large forms: media kit, incentives, setup, invoices |
| Tables | TanStack Table, server-driven | Sort, selection, bulk actions and column visibility. Only the shared `DataTable` imports it, so a later major upgrade stays in one place |
| Components | shadcn/ui on Radix | Radix covers focus and keyboard behaviour |
| Board drag | dnd-kit | Native drag has no keyboard or touch support. Prefer the stable core package over the 0.x React one |
| Rich text | Tiptap | Same formatting limits; the server already sanitizes it |
| Toasts, icons, QR | Sonner, Lucide, `uqr` | QR stays local because it encodes a secret |
| Deferred | Charts, virtualisation, date library, i18n, Storybook, Zustand | No current need. Lists are paged at 20–25 rows and the only charts are bars |

**Redux Toolkit/RTK Query:** rejected. It would add a global store for data Laravel owns and duplicate TanStack Query. **Zustand:** no requirement found. Reconsider only for state shared by distant components that is neither server data nor URL state.

## C4. State ownership

| State | Owner | Example |
|---|---|---|
| Server | TanStack Query | Leads, partner roster |
| URL | Router search parameters | `?stage=pitched&due=true&q=acme` |
| Form | React Hook Form | Incentive draft |
| Local | `useState`, `useReducer` | Open menu, drag position |
| Context | React Context | Session snapshot, accent, confirmation dialog |
| Browser storage | Interface preferences only | Sidebar collapsed. Never business data, tokens or query cache |

## C5. Data fetching

```ts
// features/leads/api/queries.ts
export const leadKeys = {
  all: (ws: string) => ['ws', ws, 'leads'] as const,
  list: (ws: string, f: LeadFilters) => [...leadKeys.all(ws), 'list', f] as const,
  detail: (ws: string, id: string) => [...leadKeys.all(ws), 'detail', id] as const,
};
```

- **Key roots:** `['session']`, `['user', id]`, `['ws', orgId]`, `['admin', grantVersion]`.
- **Defaults:** stale after 30 s, removed after 5 min, refetch on focus and reconnect, 20 s timeout (uploads longer). Reference data may stay fresh for 5 min; entitlements and security data refetch each time.
- **Retries:** reads retry twice on network or 502–504 errors. Never retry 4xx. Never auto-retry writes, except finance and public submissions, which reuse the same idempotency key.
- **Cancellation:** pass the query `AbortSignal` to `fetch`.
- **Writes:** send `version`; on success invalidate the affected keys. Optimistic updates only for moving a lead and completing a reminder, with rollback.
- **Conflict (409):** keep the user's input, load the latest record, and offer "Review latest". Never overwrite silently.
- **Invalidation examples:**
  - Lead stage change → leads, home, Brand sharing.
  - Logged reply → leads, automation, reminders.
  - Payment allocation → payments, invoices, home.
- **Never prefetch:** follow-up draft download (it changes state), payout reveal, or any file.
- **Loading:** route loaders call `ensureQueryData`; skeletons appear after 150 ms.
- **Lists:** one adapter maps the four backend formats to `{items, page|cursor, total?}`. Page with a "Show more" button that follows the cursor, not infinite scroll.

**Confirmed (2026-12-19): requirements for the HTTP client.** They apply when the client is built, not in task 2.3.

- **Network errors:** the client raises its own typed error for them. A programming error must not cause a retry. The 2.3 placeholder treats every `TypeError` as a network failure, so this rule must change with the client.
- **Offline writes:** fail immediately by default. TanStack Query's default holds the write and sends it on reconnect.
- **Writes:** no automatic retry by default.
- **Cancellation and timeout:** pass the request's cancel signal, and apply the approved 20 s timeout.
- **Diagnostics:** each request has an ID, and production errors can be diagnosed without showing details to the user.

**Assumption / Open:** whether a read retries after a timeout. The 2.3 placeholder does not retry.

## C8. Forms, tables, errors, performance

- **Forms:** shared field components link label, hint and error. Zod checks format only; Laravel 422 errors map to fields, with a focused summary for the rest. All editors get the same unsaved-changes guard.
- **Multistep:** use steps only where order matters (Brand request, partner setup, new incentive). Sections elsewhere.
- **Money:** minor-unit strings with BigInt, never floats or cross-currency sums. Port the tested logic in `features/pipeline/money.ts` and `features/finance/amounts.ts`.
- **Dates:** one helper and one display format. Incentive dates stay UTC calendar days; schedules keep their named timezone.
- **Tables:** one `DataTable` for filters in the URL, sort, selection, bulk bar, row menu and column choice. It becomes a record list on phones.
- **Errors:** boundaries at app, shell and route level. Distinct screens for no access, not found, paused, offline and unexpected, each with a request ID.
- **Destructive actions:** keep the confirmed rule: name the record and consequence, focus Cancel first, prevent double submit.
- **Performance budgets (proposed):** first signed-in load at most 200 KB of compressed JavaScript, route chunks at most 80 KB, and editor, board and admin loaded on demand. Largest content within 2.5 s on simulated mid-range mobile. The slice measures these and G3 confirms or adjusts them.
- **Redirects (R8):** one table maps every old and emailed URL to its new route. It covers all GET pages in `routes/web.php`, the links built in mail and services, and older aliases such as `/pipeline` and `/crm`. Tests check each row for path, query and `#fragment` preservation, signed links, signed-out visitors returning after sign-in, wrong workspace type, and no loops or external targets. A test fails if a page route exists without a row.

## C9. Dependency policy

**Rule:** choose the newest line that is supported by everything around it and has had several months of use. A major less than six months old needs a passed spike and a stated benefit.

| Package | Choose | Newest | Reason |
|---|---|---|---|
| Node | 24 | – | Already used in CI and Docker |
| React | 19.x | 19.3 | Mature; supported by every library below |
| Next.js | 16.x | 16.5 | Major is 14 months old; supports React 19 |
| Vite, React plugin | 8.x, 6.x | same | Nine months old; Vite 8 already runs in this repository |
| TypeScript | **6.0.x** | 7.0 (Jul 2026) | `typescript-eslint` and Next's ESLint config require below 6.1. Already used here |
| ESLint, typescript-eslint | 10.x, 8.x | same | Peer ranges agree. S4 confirmed ESLint 10 works; no fallback to 9.39 required |
| Tailwind CSS | 4.3.x | same | Already used here; its Vite plugin supports Vite 8. Next.js uses `@tailwindcss/postcss` (PostCSS plugin) |
| shadcn/ui | CLI pinned, components copied in | CLI 4 | Generated code is ours; updates are reviewed diffs |
| TanStack Router, Query | 1.x, 5.x | same | Long-lived majors |
| TanStack Table | **8.21** | 9 (Aug 2026) | Version 9 changes little for server-driven tables. S4 checks 8 with React 19 and leaves React Compiler off |
| React Hook Form, Zod | 7.x, 4.x | same | Mature |
| `@hookform/resolvers` | **6.0** | 7 (Oct 2026) | 7 had 21 releases in about six weeks; 6 is nearly as new. S4 tested 6.0.2 with Zod 4, so it is the tested choice, not a compatibility requirement: 5.9.2 declares the same Zod range but was not tested ([correction](spikes-evidence.md#form-resolver-correction)) |
| Vitest | **4.1** | 5 (Sep 2026) | Already used here; still patched; supports Vite 8 |
| Mock Service Worker | **2.15** | 3 (Sep 2026) | Too new; version 2 meets our needs |
| Playwright | Same version as the existing suite | 1.66 | Both suites share browser builds |
| pnpm | **11.x** | 12 (Aug 2026) | 11 still receives releases, latest on 10 December |
| Turborepo | 2.x | same | Mature |
| dnd-kit | `core` 6.x | React package 0.x | Pre-1.0 package avoided. S4 checks touch and keyboard |

**Spike S4: compatibility — PASS (2026-12-18).** In a throwaway folder, install the exact set with strict peer checks, then run type check, lint, test and build for a small Vite app and a static Next app that share one `ui` package. Passed with no peer overrides, no ignored errors and working keyboard drag. Evidence: [S4 results](spikes-evidence.md#s4-dependency-set). Touch dragging passed later in emulated Chromium, only with `touch-action: none` on the item; no physical device was tested ([follow-up](spikes-evidence.md#follow-up-2026-12-18)).

**Approved at gate G1 (2026-12-19):** exactly the [versions S4 tested](phase-1-feasibility-report.md#recommended-versions). Any other package is pinned and validated when it is introduced.

**Upgrade conventions**
- pnpm settings, including strict peers, live in `pnpm-workspace.yaml`. pnpm 11 ignores them in `.npmrc`.
- Exact versions in the pnpm catalog; one lockfile; frozen installs in CI; install scripts allowed by list only (allowlist in `pnpm-workspace.yaml`, not `package.json` — pnpm 11 ignores the `pnpm` key in `package.json`).
- New releases wait seven days unless they fix a security issue.
- Patches are grouped monthly. Minor updates need green CI. Each major gets its own pull request, changelog review and rollback note.
- React, Next, Vite, TypeScript and ESLint never change during a module wave.
- The existing npm audit rule (fail on high or critical, with dated exceptions) extends to pnpm.
- State libraries: no Redux Toolkit or Zustand without a recorded requirement and your approval.
