# React PRM (`apps/prm`)

Root [AGENTS.md](../../AGENTS.md) rules still apply. Package conventions: [packages/README.md](../../packages/README.md). Structure and libraries: [architecture](../../planning/revamp/architecture.md#c2-prm-application-structure).

- **No production screens before gate G2** ([roadmap](../../planning/revamp/roadmap.md)). Until then this app holds only the foundation.
- **Laravel decides.** Authorization, tenancy and business rules stay on the server. Read flags such as `canWrite`; never re-derive them. Hiding a control is not protection.
- **Sign-out:** `/logout` is the only authentication route without a rate limit ([D52](../../planning/shared/decisions.md#d52--logout-is-exempt-from-route-throttling)). Expect limits on every other one, and never ask to remove them.
- **No secrets and no environment files.** Everything in `VITE_*` is public. Keep business data, tokens and the query cache out of browser storage.
- **Requests** go through `src/lib/http` and never through `fetch`. Take the scope once with `useWorkspace().scope`, then use `workspaceQuery` for reads, `api.write` for writes and `scopedCache` in write callbacks. Give the scope's workspace and generation as the `key` of the screens inside a workspace.
- **Errors** are always an `ApiError`: decide by `code`, never by text. The session already reacts to lost sessions, workspaces and tokens. After a write with `isOutcomeUnknown`, load the record again and never repeat it by itself.
- **Session steps** (sign-in, authenticator, entering a workspace, sign-out) are methods of `Session`. Never wrap them in `useMutation`: it keeps passwords and codes in memory.
- **Imports:** never import an app, including the prototype. Shared controls come from `@weavdash/ui/<name>`. A feature imports another feature only through its `index.ts`.
- **Vue is the reference for functions, not for looks.** Check behaviour in `src/resources/js`; take the design from [design](../../planning/revamp/design.md).
- **Dependencies:** `"catalog:"` or `"workspace:*"` only, with exact versions in `pnpm-workspace.yaml`. Only approved packages. One agent at a time writes the catalog and `pnpm-lock.yaml`; ask if that is not you.
- **Commands** (repository root): `pnpm --filter @weavdash/prm <script>` with `dev` (port 3100), `typecheck`, `lint`, `test`, `build` or `test:browser` (builds first, port 3101; one browser suite at a time). Before completion, follow the `verify-change` skill.
