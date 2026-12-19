# Marketing site (`apps/web`)

Root [AGENTS.md](../../AGENTS.md) rules still apply. Package conventions: [packages/README.md](../../packages/README.md).

- **No site pages before the user starts Phase 7** ([roadmap](../../planning/revamp/roadmap.md#phase-7-marketing-website)). Until then this app holds only a placeholder.
- **Static export only.** There is no Next.js server at run time, so nothing may depend on one.
- **Laravel decides.** Authorization, tenancy and sign-in stay in Laravel; this site holds no session or workspace data. `/logout` is the only authentication route without a rate limit ([D52](../../planning/shared/decisions.md#d52--logout-is-exempt-from-route-throttling)).
- **No secrets and no environment files.** Everything in `NEXT_PUBLIC_*` is public.
- **Imports:** never import an app. Shared controls come from `@weavdash/ui/<name>`. Add `"use client"` only to interactive files.
- **Vue is the reference for functions, not for looks.** Take the design from [design](../../planning/revamp/design.md), and invent no figures or claims.
- **Dependencies:** `"catalog:"` or `"workspace:*"` only, with exact versions in `pnpm-workspace.yaml`. Only approved packages. One agent at a time writes the catalog and `pnpm-lock.yaml`; ask if that is not you.
- **Commands** (repository root): `pnpm --filter @weavdash/web <script>` with `dev` (port 3200), `typecheck`, `lint`, `test` or `build`; after a build, `node scripts/check-static-export.mjs`. Before completion, follow the `verify-change` skill.
