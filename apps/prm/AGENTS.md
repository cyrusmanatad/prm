# React PRM (`apps/prm`)

Root [AGENTS.md](../../AGENTS.md) rules still apply. Package conventions: [packages/README.md](../../packages/README.md). Structure and libraries: [architecture](../../planning/revamp/architecture.md#c2-prm-application-structure).

- **Scope:** only the screens of the approved phase in the [roadmap](../../planning/revamp/roadmap.md).
- **Addresses:** `/w/$workspaceId/...` for everything inside a workspace. Links name the workspace, and switching means going to another address; the frame opens it. Filters and order belong in the address, validated with a Zod schema that drops wrong values.
- **Places:** `routes/` holds thin route files that load their screen lazily from `features/<domain>/screens/`. API schemas are in `features/<domain>/api/schemas.ts` and `lib/contracts/`, query keys and queries in `features/<domain>/api/queries.ts`. Money, dates and counts are written by `lib/format.ts`; results of actions are shown with `showMessage` of `components/messages/`.
- **API schemas** are listed in [`contracts/answers.ts`](../../contracts/answers.ts) and checked against Laravel's recorded answers with `pnpm check:contracts`. They never change a value. Node reads them too, so they import each other with `.ts`.
- **Laravel decides.** Authorization, tenancy and business rules stay on the server. Read flags such as `canWrite`; never re-derive them. Hiding a control is not protection.
- **Sign-out:** `/logout` is the only authentication route without a rate limit ([D52](../../planning/shared/decisions.md#d52--logout-is-exempt-from-route-throttling)). Expect limits on every other one, and never ask to remove them.
- **No secrets and no environment files.** Everything in `VITE_*` is public. Keep business data, tokens and the query cache out of browser storage.
- **Requests** go through `src/lib/http` and never through `fetch`. Take the scope once with `useWorkspace().scope`, then use `workspaceQuery` for reads, `api.write` for writes and `scopedCache` in write callbacks. The frame draws all screens anew for a new generation of the scope. Only `useKeepForm` keeps a page with an open form, and only when nothing but the role changed; that page must wait for its data again and must not save until then.
- **Errors** are always an `ApiError`: decide by `code`, never by text. The session already reacts to lost sessions, workspaces and tokens. After a write with `isOutcomeUnknown`, load the record again and never repeat it by itself.
- **Session steps** (sign-in, authenticator, entering a workspace, sign-out) are methods of `Session`. Never wrap them in `useMutation`: it keeps passwords and codes in memory.
- **Imports:** never import an app, including the prototype. Shared controls come from `@weavdash/ui/<name>`. A feature imports another feature only through its `index.ts`.
- **Vue is the reference for functions, not for looks.** Check behaviour in `src/resources/js`; take the design from [design](../../planning/revamp/design.md).
- **Dependencies:** `"catalog:"` or `"workspace:*"` only, with exact versions in `pnpm-workspace.yaml`. Only approved packages. One agent at a time writes the catalog and `pnpm-lock.yaml`; ask if that is not you.
- **Browser tests** import `test` and `expect` from `e2e/support/api.ts`. It answers with the recorded answers (`api.on('GET /pipeline', 'get-pipeline/success')`) and fails on a request that no test prepared and on console errors. They run in Chromium and WebKit, on desktop and phone.
- **Commands** (repository root): `pnpm --filter @weavdash/prm <script>` with `dev` (port 3100), `typecheck`, `lint`, `test`, `build` or `test:browser` (builds first, port 3101; set `PRM_TEST_PORT` in a second checkout). Before completion, follow the `verify-change` skill.
