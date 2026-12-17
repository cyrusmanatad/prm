# Backend Conventions (`src/app`)

Applies to PHP under `src/app` and `src/routes`. Root [AGENTS.md](../../AGENTS.md) rules still apply.

- **Tenant work runs inside `TenantContext`.** Workspace routes sit in the `WorkspaceContext` route group in `routes/web.php`; queued tenant jobs use `Jobs/Middleware/TenantJobContext`. `TenantContext` must own the outermost transaction, so do not open a transaction before it. Never connect as `weavdash_migrator` at runtime.
- **Services own data access and authorization.** Put domain logic in `app/Services`, using the query builder, raw SQL and `app_*` SQL functions. Check roles in the service, as `InvoiceDrafts::authorize()` does with `app_has_membership(?::uuid, ARRAY[...])`. Do not add Eloquent models, Policies or Gates without an approved decision.
- **RLS is a second line, not the only check.** Keep explicit authorization and `abort_unless` checks even when RLS would hide rows.
- **Validation** is mostly inline `$request->validate()` in controllers. Follow the surrounding controller; only `Auth/LoginRequest` and `Auth/RegisterRequest` are Form Requests.
- **Routes:** add throttling to state-changing and public routes (`throttle:<n>,1,<key>:`), and constrain IDs with `whereUuid` or `whereIn`.
- **Sessions:** a deleted `sessions` row ends the session, and only a sign-in creates a signed-in row (`RevocableSessionHandler`). After an authenticator check, step-up, export verification or opening an onboarding link, and after its transaction commits, call `SessionRotation::rotate($request)`, never `session()->regenerate()`. Sign-in itself uses `regenerate(destroy: true)`. Choosing a workspace keeps the session. See `SessionLifecycleTest`.
- **Inertia props** are shared in `Http/Middleware/HandleInertiaRequests` and `WorkspaceContext`. Never expose another workspace's data or private contact details in props.
- **Atomicity:** inside `TenantContext` the request is already one transaction. Elsewhere, wrap multi-step writes in `DB::transaction`. Use idempotency keys where a request can repeat, following existing receipts tables.
- **Checks:** `php -l` and `vendor/bin/pint --test` on changed files, then the relevant PostgreSQL acceptance tests (see [`src/tests/AGENTS.md`](../tests/AGENTS.md)).
