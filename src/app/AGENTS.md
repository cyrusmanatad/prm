# Backend Conventions (`src/app`)

Applies to PHP under `src/app` and `src/routes`. Root [AGENTS.md](../../AGENTS.md) rules still apply.

- **Tenant work runs inside `TenantContext`.** Workspace routes sit in the `WorkspaceContext` route group in `routes/web.php`; queued tenant jobs use `Jobs/Middleware/TenantJobContext`. `TenantContext` must own the outermost transaction, so do not open a transaction before it. Never connect as `weavdash_migrator` at runtime.
- **Services own data access and authorization.** Put domain logic in `app/Services`, using the query builder, raw SQL and `app_*` SQL functions. Check roles in the service, as `InvoiceDrafts::authorize()` does with `app_has_membership(?::uuid, ARRAY[...])`. Do not add Eloquent models, Policies or Gates without an approved decision.
- **RLS is a second line, not the only check.** Keep explicit authorization and `abort_unless` checks even when RLS would hide rows.
- **Validation** is mostly inline `$request->validate()` in controllers. Follow the surrounding controller; only `Auth/LoginRequest` and `Auth/RegisterRequest` are Form Requests.
- **Routes:** add throttling to state-changing and public routes (`throttle:<n>,1,<key>:`), and constrain IDs with `whereUuid` or `whereIn`.
- **Two surfaces:** every route in `routes/web.php` is registered again under `/api/app` for the React application; `routes/api-app.php` holds the API-only routes. Never read the request path directly: use `ApiPath::is`, `segment` or `of`, and `ApiPath::matched` to ask whether the request is on the API.
- **Workspace of a request:** read it with `ActiveWorkspace::id($request)`, never from the session. On the web surface it is the selected workspace; on the API it is the one named by `X-Workspace-Id`, and null until its membership was checked (`WorkspaceContext` does this). It selects context and authorizes nothing.
- **Opening an API route:** all are closed until listed in `Http/ApiRoutes::OPEN`. Open only what the current wave needs, together with:
    - the entry in `ApiRouteSweepTest::OPEN` (and `API_ONLY` or `UNLIMITED` where it applies); a route that changes something needs a throttle;
    - a step in `WorkspaceCoverageTest` for a workspace route, and acceptance tests for its roles, refusals and codes;
    - `'api_file' => true` as route action for a file download that names its workspace in the URL;
    - its scenarios in `ContractRecorderTest` and `contracts/manifest.json`, a client schema, and a run of `python3 src/scripts/check-contracts.py --write`;
    - a run of `python3 src/scripts/check-api-surface.py` from the repository root.
- **Changing an API answer** changes a contract: record it with `check-contracts.py --write`, run `pnpm check:contracts` and commit the fixtures with the client change. Never edit a fixture. Removing or retyping a field needs a compatibility note.
- **API answers:** JSON or a file, never a page or redirect. Name a refusal with `CodedHttpException` or `CodedValidationException` and an `ErrorCode`. In workspace routes, any error or redirect rolls back what the request wrote.
- **Sessions on the API:** a request that does not change the session does not save its contents (`KeepWebSession`). Classify each new session key in `SessionKeysTest`; a value that belongs to a workspace must carry its workspace ID or never leave through the API.
- **Sessions:** a deleted `sessions` row ends the session, and only a sign-in creates a signed-in row (`RevocableSessionHandler`). After an authenticator check, step-up, export verification or opening an onboarding link, and after its transaction commits, call `SessionRotation::rotate($request)`, never `session()->regenerate()`. Sign-in itself uses `regenerate(destroy: true)`. Choosing a workspace keeps the session. See `SessionLifecycleTest`.
- **Inertia props** are shared in `Http/Middleware/HandleInertiaRequests` and `WorkspaceContext`. Never expose another workspace's data or private contact details in props.
- **Atomicity:** inside `TenantContext` the request is already one transaction. Elsewhere, wrap multi-step writes in `DB::transaction`. Use idempotency keys where a request can repeat, following existing receipts tables.
- **Checks:** `php -l` and `vendor/bin/pint --test` on changed files, then the relevant PostgreSQL acceptance tests (see [`src/tests/AGENTS.md`](../tests/AGENTS.md)).
