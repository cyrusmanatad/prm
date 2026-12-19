# Shared design system (`packages/ui`)

Root [AGENTS.md](../../AGENTS.md) rules still apply. Package conventions: [packages/README.md](../../packages/README.md). Tokens and scope: [design D4](../../planning/revamp/design.md#d4-shared-design-system-weavdashui).

- **Works in both apps.** Vite and Next.js compile this source. Import no router, environment, data or auth code, and never an app. Links use `asChild`.
- **`"use client"` only on interactive files.** Static ones stay server-safe.
- **Shared controls only.** Data table, board, timeline, shells and session-aware parts belong to the app.
- **Exports:** one subpath per component in `package.json`; no root export.
- **Production standard from the first commit:** WCAG 2.2 AA, keyboard and focus behaviour, reduced motion, 44 px targets on touch and 36 px with a fine pointer.
- **Tokens, not values.** Purple is the default accent and burgundy optional, set by `data-appearance`. Vue is the reference for functions, not for looks.
- **No authorization logic, secrets or environment files.** Laravel decides who may do what; components only receive props. `/logout` is the only authentication route without a rate limit ([D52](../../planning/shared/decisions.md#d52--logout-is-exempt-from-route-throttling)).
- **No production screens before gate G2**, and none in this package at any time.
- **One writer at a time** for this package.
- **Dependencies:** `"catalog:"` or `"workspace:*"` only, with exact versions in `pnpm-workspace.yaml`. Only approved packages. One agent at a time writes the catalog and `pnpm-lock.yaml`; ask if that is not you.
- **Commands** (repository root): `pnpm --filter @weavdash/ui <script>` with `typecheck`, `lint` or `test`. A change here also needs `pnpm build`, which compiles it in both apps. Before completion, follow the `verify-change` skill.
