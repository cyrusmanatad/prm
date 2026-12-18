# Frontend rebuild: feasibility spike evidence

Results of Phase 1 spikes S1–S4 ([roadmap](roadmap.md#phase-1-decisions-baseline-and-feasibility)). Spike code stays on its own branch and is never merged; only findings are recorded here. Decisions R3 and R13 and the pinned dependency set stay open until gate G1.

| Spike | Status |
|---|---|
| S1 API routing | Done 2026-12-18; results below; waiting for G1 |
| S2 Workspace isolation | Not started; needs approval after S1 |
| S3 Contract generation | Not started; needs approval after S1 |
| S4 Dependency set | Approved; running separately (Codex) |

## S1: API routing
**Status:** results ready for the user's review at gate G1. **R3 stays conditional** until you decide it there. **Date:** 2026-12-18. **Scope:** [C6 spike S1](api-and-security.md#c6-laravel-integration), options A and C.

**Baseline:** application code at `a2c74b2`. The spike branch `revamp/1-spike-s1` starts at `bd109cc`, whose `src/` differs from `a2c74b2` only in `src/resources/js/AGENTS.md`. Spike code lives only on that branch and is never merged.

**Environment:** a disposable Compose project `weavdash-s1` on port 8010. It used generated throwaway credentials, synthetic `m1-browser-s1-*` accounts, the PHP development server, and real PostgreSQL, Redis and ClamAV. Staging and the shared `weavdash` stack were not used.

### What was built

| Option | Spike implementation |
|---|---|
| **A. Prefix rewriting** | `ApiAppPrefix`, a global middleware after `TrustProxies`. It removes `/api/app`, forces `Accept: application/json` and marks the request. A response guard then turns redirects into JSON `409 redirect_blocked`, refuses HTML (`404 not_an_api_route`), adds `code` to every error and sets `no-store`. Encoded, doubled and nested prefixes are refused before routing. Signed routes refuse requests that arrive through the prefix |
| **C. Shared route definitions** | `routes/web.php` is registered a second time under `/api/app`, with route names prefixed `api.` and a route middleware `ApiSurface` (same guard) placed before the `web` group. A fallback inside the prefix returns a JSON 404 with a code. The 23 path checks (14 files) go through a helper that reads the path relative to the matched registration (`decodedPath()` with the API prefix removed only when the route belongs to the API registration) |

Switches (`S1_API_OPTION`, `S1_PATH_FIX`, `S1_SIGNED_GUARD`, `S1_NO_INERTIA`, `UPLOADS_ENABLED`) select each configuration at container start.

**Sample:** sign-in, the owner authenticator check, workspace selection (own and foreign), lead list, create and update (including a stale version, unknown ID and validation failure), onboarding link exchange, upload and download, CSV export, partner invitation and revocation, the verification link, sign-out, and the D52 rows. Each ran on both surfaces against the running server, as guest, unverified, suspended, closing, MFA-pending, owner, admin, manager, member, viewer and revoked accounts. That gives 58 observed decisions per surface and configuration.

### Results

| C6 row | Option A | Option C (path checks replaced) | Evidence |
|---|---|---|---|
| Route resolution | **Pass.** One route table (219 routes), with prefixed paths rewritten before routing, so controller, constraints and parameters are the same objects. Unknown paths return JSON 404 with a code. Encoded (`/api%2Fapp/…`, `/api/app/%61pi/…`), doubled, nested, case-shifted and `//` prefixes return 404 | **Pass with a pre-routing refusal.** 436 routes. Every sampled route has the same action and constraints on both registrations. Unknown paths return JSON 404 with a code. Without the refusal, **`/api%2Fapp/workspaces` reaches the API registration (401)**, because Laravel matches routes on the decoded path, and `/API/app/…` gives a JSON 404 without a code. Adding A's refusals before routing (no rewriting) makes every prefix probe 404 with a code | `middleware-A.json`, `middleware-C.json`, `prefix` rows, `C-fixed-guard.json` |
| Middleware order | **Pass.** `… TrustProxies > … > RequestTelemetry > ApiAppPrefix`, before routing; route middleware identical because the route is the same | **Pass.** Every sampled route has identical route middleware on both registrations, with `ApiSurface` added first on the API one | `middleware-*.json` |
| Authentication, authorization | **Pass.** All 58 decisions match the web surface, except the intended signed-link refusal | **Pass with the replacement.** Same 58 decisions. **Without it:** owner-MFA and closure exemptions fail closed (owners cannot complete the authenticator check on `/api/app`; a closing account cannot open its closure page), the Professional check **fails open**, invitation revoke runs the wrong action (404) and the Brand page gets the wrong context (409) | `A.json`, `C-fixed.json`, `C-unfixed.json`, `path-checks-*.json` |
| CSRF (running server) | **Pass**, identical to web | **Pass**, identical to web | `csrf` rows (below) |
| Session changes | **Pass**, identical to web | **Pass**, identical to web | `session_change` rows |
| Rate limits | **Pass.** Alternating surfaces, sign-in is throttled at attempt 21 (limit 20) and password reset at 6 (limit 5): one shared counter. 40 alternating sign-outs give 40 × 200 (D52) | **Pass**, same numbers | `rate_limits` rows |
| Signed URLs | **Pass only with the guard.** The link works on the web surface. Through the prefix: 403 with the guard; **200 and the account verified without it**, because the signature is checked against the rewritten path | **Pass** without extra code: the signature covers the prefixed path, so 403 | `A-nosigguard.json` |
| RLS and tenancy | **Pass.** Runtime role `weavdash_app` without BYPASSRLS, 0 organizations visible without a context. Foreign workspace selection 403, unknown lead 404, stale version 409, role decisions as on web; Acceptance suite unchanged (cross-tenant tests in process) | **Pass**, same | Sample rows, suites |
| Files | **Pass.** Upload 201; with uploads disabled 422 on both surfaces; while the scan is pending, recipient and owner downloads are refused (403) on both surfaces; CSV `text/csv` with `attachment` on both | **Pass with the replacement**, including scan-pending refusal. Without it the upload switch is skipped on `/api/app`; a later check still refused the upload (403), so no file was accepted | `*-uploads-off.json`, `path-checks-*.json`, `scan-pending-*.json` |
| Errors, redirects | **Pass with the guard.** 0 redirects, 0 HTML and 0 errors without a code in 129 API responses. Without the guard, page routes (for example `GET /api/app/login`) return HTML and the bare root redirects | **Pass with the guard and the pre-routing refusal.** 0 redirects, 0 HTML and 0 errors without a code. Without the refusal, two JSON 404s for paths outside the registration had no code | `api_audit` rows |
| Vue unchanged | **Pass.** Every suite gives the same result as without the option (table below) | **Pass**, same | `suites-*` |
| Independence from Inertia | **Pass.** With `HandleInertiaRequests` removed, all 58 API decisions are unchanged | **Pass**, same | `A-noinertia.json`, `C-fixed-noinertia.json` |

**CSRF and session rows, identical on both surfaces in both options:**

| Request (signed-in, `POST /pipeline`) | Result |
|---|---|
| `Sec-Fetch-Site: cross-site`, no token | 419 |
| `Sec-Fetch-Site: cross-site`, valid token | 201 |
| No `Sec-Fetch-Site`, no token | 419 |
| No `Sec-Fetch-Site`, valid token | 201 |
| `same-site`, no token | 419 |
| `same-origin`, no token | 201 |
| Next write after the authenticator check replaced the session, using the refreshed token | 201 |
| Read with the cookie from before the check | 401 |
| Sign-out with the cookie from before the check | 200, and the new session also ends (401) |

**What must replace `HandleInertiaRequests` on the API surface:** `Referrer-Policy: no-referrer` (lost when it is removed; the guard does not set it), `Cache-Control: no-store, private` (the guard sets it), shared props (become `GET /session/context`, API-2), flash messages from `completed()` redirects (become the JSON payload and API-4 `next` steps), and `Inertia::encryptHistory`/`clearHistory` (not needed for JSON; the client clears its cache on sign-out).

### Other findings

- **Page routes on the API surface.** Routes that only render an Inertia page answer HTML even to a JSON request. Both options need the HTML guard and, later, the API-1 sweep test over the route list.
- **Telemetry under A.** `RequestTelemetry::terminate()` receives the original request, so slow or failed `/api/app` requests would be logged as route `unmatched`. Read from the code; not exercised.
- **Intended-return paths.** Owner MFA stores the request URI to return to. Under A it is the unprefixed path; under C it includes `/api/app`. React should use API-4 named steps instead of these paths.
- **Runtime grants after migration.** A fresh stack needs `scripts/grant-runtime.php` after migrating (as `check-clean-setup.py` does). Without it the runtime role cannot insert users and the browser fixtures fail.
- **Not exercised:** scan-pending denial (the scan finished before the download), the Google and invitation redirect steps (B4 gaps, not part of the sample), and the admin console.

### Existing suites

Each column ran on a fresh disposable database with the option switched on. Browser: Chromium desktop and mobile, `pipeline`, `onboarding` and `adversarial` specs, owner MFA off as in CI.

| Suite | No option (reference) | Option A | Option C |
|---|---|---|---|
| Unit and Feature | 71 passed, 821 assertions | Same | Same |
| RLS SQL | Passed | Passed | Passed |
| Integration (PostgreSQL) | 47 tests, 928 assertions | Same | Same |
| Acceptance (PostgreSQL) | 327 tests, 7,486 assertions, 3 skipped | Same | Same |
| Browser (3 specs × 2 viewports) | 14 passed | 14 passed | 14 passed |

The option C suites ran without the pre-routing refusal, which only answers paths starting with `/api`. **Runner problems, now fixed:** the first runs enforced owner MFA during the browser specs, skipped the RLS fixtures before Integration, and once started before PostgreSQL accepted connections. Those runs failed the same way with and without an option and are kept in `results/`.

### Recommendation for R3

Both options pass every C6 row, but only with these additions:

| Needed | A | C |
|---|---|---|
| Response guard: JSON or file only, codes on errors, `no-store` | Yes | Yes |
| Pre-routing refusal of encoded, doubled and nested prefixes | Yes (part of the rewrite) | Yes (same code, no rewrite) |
| Signed routes refuse the API surface | **Yes; without it a signed link works through the prefix** | No; the signature covers the prefix |
| Path checks replaced | No | **Yes**: 23 checks in 14 files, mechanical, through one helper. Not yet covered: the stored return URI in owner MFA and admin step-up, and the admin audit path in `PlatformAdministration` |
| Telemetry sees the matched route | Needs a change | No change |
| Removed when Vue retires | Yes (task 10b.2) | No; drop the web registration |

**Recommendation: go straight to option C, with the pre-routing refusal and response guard, and skip A.**
- A's security gap (signed links) comes from the rewriting itself, so every future path-sensitive feature would have to remember the hidden surface.
- C's failures without the replacement are visible and testable: the same probe found all four.
- The replacement turned out small and mechanical.
- C is already the planned permanent shape, so the transitional layer and its removal in 10b.2 are no longer needed.

Conditions if you choose C:
- Replace raw `$request->is()` and `segment()` in `app/` and `bootstrap/`, and add a CI search check that forbids them, as planned for R13's accessor.
- Keep the C6 sample as a permanent test against a running server.
- Add the API-1 route sweep before the first slice.

If you prefer A for the transition, it must ship with the signed-route guard and the telemetry change.

**R3 stays conditional.** You decide it at G1, together with S2–S4.

### Reproducing

On branch `revamp/1-spike-s1`: `python3 spike-s1/setup.py`, `spike-s1/dc.sh up -d --wait app`, migrate and grant, then `spike-s1/run-config.sh <label> S1_API_OPTION=A|C [S1_PATH_FIX=1] …`, `spike-s1/path-checks.py`, `spike-s1/suites.sh` and `spike-s1/suites2.sh`. Results are in `spike-s1/results/` on that branch; evidence file names in the tables refer to that folder.
