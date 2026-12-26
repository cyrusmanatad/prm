# Task 5.1: backend for the first React screens

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task by task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status: Approved by the user on 2026-12-24**, with all six recommendations below. Level 3. The approval covers the code and tests below on local branches; each push, pull request, merge and any staging change still needs its own approval.

**Goal:** give the React app a JSON address, `/api/app`, for signing in, choosing a workspace and working with leads, without changing how the Vue application behaves.

**Architecture:** the routes in `routes/web.php` are registered a second time under `/api/app` (R3, option C). On that surface each request names its workspace in a header (R13, remediated option 2); the membership check, authorization and row-level security decide access exactly as today. Only the routes of this slice are open; every other route answers 404 until its own wave.

**Tech stack:** Laravel 13.46, PHP 8.5, PostgreSQL 16 with forced RLS, Redis, PHPUnit, Python 3 standard library for the running-server checks. No new package and no database migration.

**Spec:** [C6 and C7](api-and-security.md), the [R3](phase-1-feasibility-report.md#recommendation-for-r3) and [R13](phase-1-feasibility-report.md#recommendation-for-r13) conditions, the [gates due before merge](phase-1-feasibility-report.md#remaining-validation-and-proposed-gates), the [open S2 findings](spikes-evidence.md#open-before-permanent-work) and the [G1](../shared/decisions.md#gate-g1-decision-2026-12-19) and [G2](../shared/decisions.md#gate-g2-decision-2026-12-24) decisions.

## Decisions

**Confirmed (2026-12-24):** the user approved every recommendation in this table.

| # | Question | Recommendation | Why |
|---|---|---|---|
| Q1 | Open all routes on `/api/app` at once, or only those the first screens need? | **Only the 12 below.** Each later wave opens its own, with its tests | Uploads, payments, campaigns and rewards were never tested with a differing session workspace. A closed route cannot be misused |
| Q2 | What is the workspace header called? | **`X-Workspace-Id`**, as in the spike | G1 left the name open |
| Q3 | Should choosing a workspace in React also move open Vue tabs? | **No.** React keeps its own choice. Only opening a Vue page from React sets the workspace there, just before the page opens | Answers the first Medium finding of S2: today a choice through the API would silently move other tabs |
| Q4 | Which workspace is credited with a sign-in? A Brand sees this as "last signed in" | **The first workspace the person enters**, recorded by the enter step | Otherwise the first background request decides, and two workspaces could be credited |
| Q5 | Add an address that returns one lead? | **Yes, `GET /pipeline/{entry}`** | You approved the lead as a full page. Today one lead comes only together with the whole list. This is an addition to API-1 to API-6 |
| Q6 | One pull request or two? | **Two.** First the internal clean-up without any new address, then the API | The first is easy to review and changes no behaviour. The API part must be tested as one build |

**For you to know:** `backend-gate` is not a required check on `main`, so GitHub would not stop a merge when these tests fail. Making it required now would also block merges on the known WebKit timeouts. Until that is solved, I check the backend result by hand before asking you to merge.

## Global constraints

- `src/database` stays untouched. Runtime role stays `weavdash_app`.
- The header selects context and **authorizes nothing**. Zero tolerance for a wrong-workspace or cross-tenant read or write.
- A missing or malformed header is refused, never defaulted.
- Vue behaviour, messages, redirects, limits and session handling stay the same. Baseline suites keep their results.
- `/logout` stays unthrottled ([D52](../shared/decisions.md#d52--logout-is-exempt-from-route-throttling)); no other route loses its limit, and both surfaces share one counter.
- Every answer on `/api/app` is JSON or a file, with `Cache-Control: no-store, private` and `Referrer-Policy: no-referrer`. Every error carries a `code`.
- Spike code is a reference, never merged or cherry-picked. Never start from `771d3d3`. No test hook, option or environment switch in application code.
- Tests run on a disposable Compose project with synthetic accounts, never on staging or the shared `weavdash` stack.
- No security finding with open details goes into this public repository.

## Routes opened by this task

| Route on `/api/app` | Workspace header | Notes |
|---|---|---|
| `POST /login` | No | Existing. The `/{portal}/login` forms stay on the web surface |
| `POST /logout` | No | Existing, unthrottled |
| `GET /session/context` | Optional | New, API only |
| `POST /account/authenticator/verify`, `POST /account/authenticator/recover` | No | Existing. Setting up an authenticator stays in Vue until Wave 1 |
| `POST /workspace/enter` | No | New, API only. Replaces the state-changing `GET /portal/enter` (API-5a) |
| `POST /workspace/select` | No | Existing. Used only just before opening a Vue page (Q3) |
| `GET /pipeline`, `POST /pipeline`, `PATCH /pipeline/{entry}`, `POST /pipeline/{entry}/stage` | **Required** | Existing |
| `GET /pipeline/{entry}` | **Required** | New, API only (Q5) |

That is 12 routes. Registration, recovery, email verification, authenticator setup, Google, invitations and creating a workspace stay on Vue pages; `next` tells the client which one is needed.

## Interfaces used across tasks

| Name | Signature or values | Task |
|---|---|---|
| `App\Http\ApiPath` | `PREFIX = 'api/app'`; `matched(Request): bool`; `of(Request): string`; `is(Request, string ...$patterns): bool`; `segment(Request, int): ?string` | 1 |
| `App\Tenancy\ActiveWorkspace` | `HEADER = 'X-Workspace-Id'`; `QUERY = 'workspace_id'`; `id(Request): ?string`; `resolve(Request): string`; `isMember(int $userId, string $orgId): bool` | 2, 6 |
| `App\Http\ErrorCode` | String enum, below; `static for(Throwable, int $status): self` | 3 |
| `App\Exceptions\CodedHttpException` | extends `HttpException`; `__construct(int $status, public readonly ErrorCode $errorCode, string $message)` | 3 |
| `App\Exceptions\CodedValidationException` | extends `ValidationException`; `public ErrorCode $errorCode`; `static conflict(string $field, string $message, ErrorCode $code = ErrorCode::VersionConflict): self`, status 409 | 3 |
| `App\Http\ApiRoutes` | `OPEN`: list of `'METHOD uri'`; `__construct(?array $open = self::OPEN)`, `null` opens all, used by tests through the container only; `allows(Route): bool` | 4 |
| `App\Enums\NextStep` | `sign_in`, `verify_email`, `authenticator_setup`, `authenticator_check`, `account_closure`, `google_link`, `brand_request`, `invitation`, `choose_workspace`, `app` | 7 |
| `App\Services\SessionSteps` | `next(Request): NextStep` | 7 |

**Error codes.** The C6 list, plus `server_error` (500) and `unavailable` (503), which C6 does not name. `plan_inactive` stays reserved: PostgreSQL reports an inactive plan and a used-up quota with the same state, so this slice answers `quota_exceeded` for both, and the context carries the plan state.

## Review focus

Inputs the spec implies that are most likely to hurt a person. Each has a test in the task named.

1. A request that writes and then fails must leave nothing behind (Task 6).
2. Entering twice at the same moment after registration creates one workspace, and both answers succeed (Task 7).
3. A setup key started in Vue must not be completed through `/api/app`: its recovery codes would never be shown (Task 7).
4. A one-time link made in Vue still appears there after React requests in between (Task 5).
5. A person removed from the workspace they had open gets a clear answer and their other workspaces, not a dead end (Task 7).

---

## Pull request 1: clean-up without new behaviour

Branch `revamp/5-1-surface-prep`.

### Task 1: one helper for path checks

**Files:** create `src/app/Http/ApiPath.php`, `src/tests/Unit/SurfaceUsageTest.php`, `src/tests/Feature/ApiPathTest.php`. Modify the files with path checks (25 lines in 16 files): `Appearance`, `EnforceOwnerMfa`, `EnforcePrivacyClosure`, `UploadRestrictions`, `WorkspaceContext`, the controllers `Crm`, `Home`, `InvoiceDraft`, `LeadRegistration`, `Onboarding`, `OutreachTemplate`, `Portal`, `PublicPresence`, the audit path in `PlatformAdministration`, and `bootstrap/app.php`.

- [ ] **Step 1: write the failing usage test**, in the style of `SessionRotationUsageTest`. It searches `app/` and `bootstrap/` for `(\$request|request\(\))->(is|segment|segments|path|decodedPath|routeIs)\(` and asserts that only these files match: `Http/ApiPath.php`, `Http/Middleware/RequestTelemetry.php` (`up`) and `bootstrap/app.php` (one line, `api/*`).
- [ ] **Step 2: write the failing helper test.** With a route marked `api_surface` and path `/api/app/professional/leads`: `ApiPath::is($r, 'professional/*')` is true and `segment($r, 1)` is `professional`. With an unmarked route and the same text: both see `api`. A path cannot claim the surface by its text.
- [ ] **Step 3: run both**, `php artisan test --filter 'SurfaceUsageTest|ApiPathTest'`. Expected: FAIL.
- [ ] **Step 4: implement `ApiPath`.** `matched()` reads the route action `api_surface`; `of()` removes the prefix only when `matched()`.
- [ ] **Step 5: replace every check** with `ApiPath::is`, `ApiPath::segment` or `ApiPath::of`. Patterns stay the same.
- [ ] **Step 6: run** Unit, Feature, Integration and Acceptance. Expected: the same results as `main`. Commit.

### Task 2: one accessor for the workspace

**Files:** create `src/app/Tenancy/ActiveWorkspace.php`; extend `SurfaceUsageTest`; modify the readers of `active_org_id` (75 lines in 24 files).

- [ ] **Step 1: add the failing usage test.** `active_org_id` may appear only in `Tenancy/ActiveWorkspace.php`, `WorkspaceController`, `PortalController` and `PartnerJoinController`. The three controllers may only `put` and `forget` it.
- [ ] **Step 2: implement `ActiveWorkspace::id()`** to return the session value, and replace every read, including those in the three controllers.
- [ ] **Step 3: run** the same suites as Task 1. Expected: unchanged. Commit.
- [ ] **Step 4: tenancy review** of the pull request with `tenancy-reviewer`. No open finding above Low.

---

## Pull request 2: the API

Branch `revamp/5-1-api`, from `main` after pull request 1. Nothing here merges before Task 9 passes on the finished build.

### Task 3: error codes set at the source (API-3)

**Files:** create `ErrorCode`, `CodedHttpException`, `CodedValidationException`, `src/app/Http/Middleware/EnsureVerified.php` (alias `verified`), `src/tests/Feature/ErrorCodeTest.php`. Modify `EnforceOwnerMfa`, `EnforcePrivacyClosure`, `EnforceAccountAccess`, `WorkspaceContext`, `TenantContext`, `Pipeline`, `bootstrap/app.php`.

| Source | Code |
|---|---|
| `EnforceOwnerMfa` | `owner_mfa_required` |
| `EnforcePrivacyClosure` | `account_closing` |
| `EnforceAccountAccess` | `account_suspended` |
| `EnsureVerified` | `email_unverified` |
| `WorkspaceContext::SUSPENDED` | `workspace_suspended` |
| `TenantContext` membership refusal | `membership_revoked` |
| `Pipeline::checkVersion` | `version_conflict` |
| `Pipeline::delete` with onboarding history | `conflict` |
| PostgreSQL `P0004` | `quota_exceeded` |
| `MailBudgetExceeded` | `mail_paused` |
| Anything else, by status | 401 `unauthenticated`, 403 `forbidden`, 404 and 405 `not_found`, 409 `conflict`, 419 `csrf_expired`, 422 `validation_failed`, 429 `rate_limited`, 503 `unavailable`, other 5xx `server_error` |

- [ ] **Step 1: write the failing test**: a data set with one row per line of the table, asserting `ErrorCode::for($exception, $status)`.
- [ ] **Step 2: implement.** Messages, statuses and web payloads stay the same; `code` is added to the body only where `ApiPath::matched()`. No code is derived from message text.
- [ ] **Step 3: run** Unit, Feature and Acceptance. Expected: web answers unchanged. Commit.

Refusals in modules that are not open yet get their status code's default. Their own codes follow with their wave.

### Task 4: the `/api/app` surface (API-1, R3)

**Files:** create `ApiRoutes`, `src/routes/api-app.php` (API-only routes), `src/app/Http/Middleware/ApiSurface.php`, `src/app/Http/Middleware/RefuseApiPrefixVariants.php`, `src/tests/Feature/ApiSurfaceTest.php`, `src/tests/Acceptance/ApiRouteSweepTest.php`. Modify `bootstrap/app.php`.

**Registration.** In `withRouting(then:)`: a group with prefix `api/app`, name prefix `api.`, action `api_surface`, middleware `[ApiSurface::class, 'app-api']`, which loads `routes/web.php`, then `routes/api-app.php`, then a JSON 404 fallback for any method. Clear route names that are exactly `api.`, or `route:cache` refuses them.

**Middleware group `app-api`** is derived from the final `web` group: the same list without `HandleInertiaRequests` and `ShareErrorsFromSession`. It is not written out by hand, so a middleware added to `web` later also protects the API.

**`ApiSurface`**, in this order: refuse a route that `ApiRoutes` does not allow, before the session starts, with 404 `not_found`; force `Accept: application/json` and drop `X-Inertia*` headers; on the way out turn a redirect into 409 `conflict`, turn HTML into 404 `not_found`, set the two headers, and keep cookies whenever it replaces an answer.

**`RefuseApiPrefixVariants`** runs before routing and answers 404 `not_found` for an encoded, doubled, nested or case-shifted prefix, `//`, dot segments, and an encoded slash, backslash or percent sign (`%2F`, `%5C`, `%25`) anywhere after the prefix. This settles the point G1 left open: no route parameter needs them. It rewrites nothing. It also applies the guard to errors raised outside a route.

- [ ] **Step 1: write the failing surface test**: each prefix variant above gives 404 with a code; a wrong method gives 404 with a code; `POST /api/app/login` while signed in gives 409 `conflict`, not a redirect; an answer replaced by the guard keeps its cookies.
- [ ] **Step 2: write the failing sweep**, over every registered route:
  - both registrations have the same action, constraints and route middleware, and `app-api` equals `web` minus the two named classes;
  - every route **not** in `ApiRoutes::OPEN` gives 404 `not_found`, signed in and signed out;
  - `ApiRoutes::OPEN` holds exactly the 12 routes above, and each entry matches a real route;
  - with `new ApiRoutes(null)` bound in the test, no route answers with a redirect, HTML, an error without a code, or without `no-store`;
  - every state-changing open route has the throttle of its web twin; only `logout` has none on purpose. The existing `/pipeline` writes and `/workspace/select` have no throttle today; the test lists them so that a new one cannot be added unnoticed.
- [ ] **Step 3: run.** Expected: FAIL. **Step 4: implement.** **Step 5: run again**, then repeat the sweep in a container after `php artisan route:cache`, and clear it with `route:clear`. Expected: PASS both times. Commit.

### Task 5: session values that belong to a workspace stay in Vue

**Files:** create `src/app/Http/Middleware/KeepWebFlash.php`, `src/tests/Acceptance/ApiSessionValuesTest.php`, `src/tests/Unit/SessionKeysTest.php`. Modify `OnboardingController`, `PublicPresenceController`, `PortalController`, `AuthenticatorController`, `SessionController`.

**Rule (R13, condition 1):** a session value that belongs to a workspace carries its workspace ID or never leaves through the API. `issued_link`, `partner_invite_url` and `account_recovery_codes` are never returned on `/api/app`.

- [ ] **Step 1: write the failing test** with all routes opened: the session holds a link issued in A, the header names B, and also A. `GET /api/app/partner/onboarding`, `/partner/media-kit` and `/brand` return no link in either case. Then the web page in A still shows it once.
- [ ] **Step 2: write the failing flash test**: a flashed link survives five requests to `/api/app` and appears on the next Vue page.
- [ ] **Step 3: write the key list test**: every key written with `session()->put` or `with` in `app/` is on a list that says `account`, `browser` or `workspace`. A new key fails until it is classified.
- [ ] **Step 4: implement.** `KeepWebFlash` runs in `app-api` after `StartSession` and calls `reflash()`. The guards in the controllers use `ApiPath::matched()`. `Inertia::clearHistory()` runs on the web surface only.
- [ ] **Step 5: run.** Expected: PASS. Remove one guard, see the first test fail, restore it. Commit.

This settles the second Medium finding of S2 for normal use. Two answers saved at the same moment can still lose a value; it fails safe, and the client rules of task 5.4 cover it.

### Task 6: the workspace header (API-6, R13)

**Files:** modify `ActiveWorkspace`, `WorkspaceContext`, `TenantContext` (only if Step 5 needs it). Create `src/tests/Acceptance/WorkspaceHeaderTest.php`, `src/tests/Acceptance/WorkspaceCoverageTest.php`.

**Rules on `/api/app`:**

| Case | Answer |
|---|---|
| Header missing, empty, not a lower-case UUID, or sent twice | 422 `workspace_required` |
| Workspace unknown, foreign, or membership revoked | 403 `membership_revoked`, the same text for all three |
| Suspended, and the person is a member | 403 `workspace_suspended` |
| `workspace_id` in the URL of a file route (marked `api_file`), GET only | Accepted, same checks |
| `workspace_id` in the URL of any other route | Ignored; the header is still required |
| Header and URL both given and different | 422 `workspace_mismatch` |

`resolve()` checks membership **first**, in its own short read as the account, before suspension is looked up and before any lock is taken on the named workspace. That closes two Low findings of S2. `TenantContext` still locks the membership and stays the deciding check. Outside `WorkspaceContext`, `ActiveWorkspace::id()` returns null on the API, never the session's value. Answers carry `X-Workspace-Id`. `WorkspaceContext` records no sign-in on the API (Q4).

- [ ] **Step 1: write the failing header tests**: one per row; T7 (revoked and demoted, before and during a write, with the existing `probe` helper); T10 (one connection across workspaces and accounts, after refusals, an exception and a rollback, checking backend PID, actor, workspace and transaction level each time).
- [ ] **Step 2: write the failing coverage test**, with all routes opened, session on A and header on B:
  - every workspace `GET` route gives the answer a session on B gives on the web surface;
  - every workspace write route changes only rows of B, compared over **every** table with an `org_id` column, read from the catalog. This includes uploads and campaign, incentive, partner setup and payment writes, which S2 did not cover;
  - a record of A is refused under B;
  - a route without a case in the test fails it.
- [ ] **Step 3: write the failing rollback test**: a test-only route in the workspace group inserts a lead and then aborts with 409; and one that inserts and then fails validation. Expected on the API: no row.
- [ ] **Step 4: implement the header rules.** **Step 5: implement the rollback:** on the API, when the answer carries an exception, roll the workspace transaction back and still return that answer.
- [ ] **Step 6: run.** Expected: PASS. As a control, make one controller read the session again and see the coverage test fail. Commit.

This task does not alter the web surface.

### Task 7: context, next step and entering a workspace (API-2, API-4, API-5a)

**Files:** create `NextStep`, `SessionSteps`, `src/app/Http/Controllers/SessionContextController.php` (`show`, `enter`), `src/tests/Acceptance/SessionContextTest.php`. Modify `SessionController`, `AuthenticatorController`, `EnforceOwnerMfa` and `EnforcePrivacyClosure` (both let `session/context` pass), `routes/api-app.php`.

**Order of steps:** verify email → authenticator → account closure → Google link → Brand request → invitation → choose workspace → app. C7 names closure before the authenticator, but `EnforceOwnerMfa` refuses the closure page until the authenticator check is done, so the C7 order would send a closing owner in a circle. This plan follows the code, and C7 is corrected with it.

**`GET /session/context`** needs a signed-in account, otherwise 401 `unauthenticated`:

```json
{
  "user": {"id": 1, "name": "", "email": "", "emailVerified": true, "appearance": "purple"},
  "next": "app",
  "workspace": {"id": "", "name": "", "kind": "creator", "experience": "partner", "role": "owner", "plan": null},
  "workspaceProblem": null,
  "workspaces": [{"id": "", "name": "", "kind": "", "experience": "", "role": ""}],
  "features": {"google": false, "uploads": true, "unscannedUploads": false},
  "platformAccess": false
}
```

- Until email, authenticator and closure are settled, `workspace` is null and `workspaces` is empty, so the context shows no more than Vue does today.
- Without a header, `workspace` is null and `next` is `choose_workspace`. A malformed header is refused. A lost or suspended workspace gives 200 with `workspace: null` and `workspaceProblem` set to `membership_revoked` or `workspace_suspended`.
- `plan` is `PilotEntitlements::state()` for a Professional workspace and null otherwise, as today.

**`POST /workspace/enter`** `{workspace_id?: uuid}`, throttled `30,1,workspace-enter:`. It creates the workspace promised at registration if one is waiting, takes the named workspace or the only one, checks membership, and credits the sign-in once. It returns `{workspace, next}` and never writes `active_org_id`. With several workspaces and none named: `workspace: null`, `next: choose_workspace`.

**`next`** is added on the API to the answers of sign-in, sign-out, the authenticator check and the recovery code. Web answers do not change.

- [ ] **Step 1: write the failing tests**:
  - one per step, and one with every step pending at once, solved in order;
  - no workspace data before the authenticator check;
  - entering B leaves the session of open Vue tabs on A;
  - the sign-in is credited to the entered workspace, once, and not to one named by an earlier read;
  - two parallel first entries after registration create one workspace and both answer 200;
  - with a setup key pending from Vue, `POST /api/app/account/authenticator/verify` on an account without an authenticator is refused, enrols nothing and returns no recovery codes;
  - after removal from the open workspace, the context names the problem and lists the others.
- [ ] **Step 2: run**, expected FAIL. **Step 3: implement.** **Step 4: run**, expected PASS. Commit.

### Task 8: leads for the slice

**Files:** modify `Pipeline` (order of `counts` and `stageCounts`), `PipelineController::show`, `routes/api-app.php`, `PortalController` (one timestamp format). Create `src/tests/Acceptance/ApiLeadsTest.php`.

- [ ] **Step 1: write the failing tests**:
  - `GET /pipeline/{entry}` returns `{workspace: {id, name}, canWrite, entry}`, where `entry` is `Pipeline::detail()`; an unknown lead and a lead of another workspace both give 404 `not_found`;
  - `counts` and `stageCounts` come in `PipelineStage` order;
  - `accepted_at` in `relationships` is ISO 8601, like every other time;
  - owner, admin, manager and member can create, edit and move; a viewer reads and gets 403 `forbidden` on each write;
  - a stale version gives 409 `version_conflict` and changes nothing; a used-up plan gives 422 `quota_exceeded`;
  - registering a new lead with an unavailable Brand gives 422 and saves no lead.
- [ ] **Step 2: run**, expected FAIL. **Step 3: implement.** **Step 4: run**, plus the Vue pipeline tests, expected PASS. Commit.

Not included, to decide before task 5.5: sorting the lead list and showing the last activity. The prototype shows both; `GET /pipeline` offers neither ([status](status.md)).

### Task 9: permanent checks against a running server, and the final build

**Files:** create `src/scripts/check-api-surface.py`, `compose.api-check.yaml` (own port, `PHP_CLI_SERVER_WORKERS: 16`). Modify `.github/workflows/backend.yml` (new job `api-surface`, 20 minutes, added to `EXPECTED` and `MAY_SKIP` of `backend-gate`), `scripts/workflow-gates.test.mjs` if it lists the jobs, and `verify-change`.

The script starts its own disposable project, creates synthetic accounts, runs the groups below and removes only what it started.

| Group | Content |
|---|---|
| C6 sample | The open routes on both surfaces for guest, unverified, suspended, closing, authenticator pending, owner, admin, manager, member, viewer and revoked accounts: same decision on both |
| CSRF | The seven rows of S1, including the first sign-in with the cookie from `GET /session/context` |
| Limits | Sign-in refused at attempt 21 when alternating surfaces; 40 alternating sign-outs all succeed |
| Signed links | A verification link works on the web surface only |
| Isolation | T1 to T6, T8 and T9 for the header, with T5 at 1,000 mixed requests. T7 and T10 run in PHPUnit |
| Session | Sign-out also ends a replaced session, also with Redis stopped |
| Cached routes | C6 sample and prefix refusals again after `route:cache` |

**Order of events without a hook in the application:** the script holds PostgreSQL locks from its own control connection. The membership row stops a request after its session was read; the workspace's advisory lock (`pilot:<id>`) stops a lead write inside its transaction; a lock on `pipeline_entries` stops a read. No sleeps.

- [ ] **Step 1: write the script and run it.** Expected: every group passes with 0 rows in a wrong workspace.
- [ ] **Step 2: run the negative controls** on a throwaway copy: header ignored, one path check broken, one link guard removed. Expected: each is detected.
- [ ] **Step 3: run everything on the final commit:** `composer validate --strict`, `composer audit`, `vendor/bin/pint --test`, Unit and Feature, RLS SQL, Integration, Acceptance, the browser suite in Chromium desktop and mobile, `npm run typecheck`, `npm test`, and `pnpm check:workspace`. Compare with the [baseline](baseline-evidence.md). A new failure is fixed, not rerun away.
- [ ] **Step 4: tenancy review and security review** of the whole branch. No open Critical, High or Medium finding. Low findings are fixed or listed for you to accept.
- [ ] **Step 5: records:** evidence in `planning/revamp/task-5-1-evidence.md`, updates to `status.md`, `api-and-security.md` (decisions Q1 to Q5, step order, codes), `src/app/AGENTS.md` (path helper, accessor, how to open a route) and the indexes.

## Requirements and where they are met

| Requirement | Task |
|---|---|
| R3.1 path checks and search check | 1 |
| R3.2 prefix variants, encoded slashes | 4 |
| R3.3 response guard, codes, `no-store`, cookies | 3, 4 |
| R3.4 `route:cache` on and off | 4, 9 |
| R3.5 permanent sample and route sweep | 4, 9 |
| R3.6 and R13.7 reviews, no hooks or switches | 9 |
| R13.1 one-time link and general rule | 5 |
| R13.2 header authorizes nothing | 6 |
| R13.3 missing or malformed refused; URL on file routes only | 6 |
| R13.4 one accessor and search check | 2 |
| R13.5 T1–T10 and expanded coverage in CI | 6, 9 |
| R13.6 session-changing steps run alone in the client | Client part: 5.4. Server part: 5, 7 |
| Gate: rollback of a route that writes and then refuses | 6 |
| Gate: uploads and other writes with a different session workspace | 6; the routes stay closed as well |
| Gate: full suites on one build | 9 |
| API-1 to API-4, API-5a, API-6 | 4, 7, 3, 7, 7, 6 |

## Not part of this task

Recorded contracts in CI (5.2), the React client and screens (5.3 to 5.8), a production web server under real load (G3), any staging or production change, and the open routes of later waves.

**Rolling back:** there is no data change. Emptying `ApiRoutes::OPEN` closes the whole surface; reverting pull request 2 removes it. The Vue application does not depend on either.

## How to carry it out

**Recommended: one agent works through the tasks in order**, with an independent tenancy review after pull request 1 and independent tenancy and security reviews at the end. The tasks build on the same few files, so splitting them between agents would mostly create conflicts.
