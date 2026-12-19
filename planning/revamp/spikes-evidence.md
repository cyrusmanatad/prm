# Frontend rebuild: feasibility spike evidence

Results of Phase 1 spikes S1–S4 ([roadmap](roadmap.md#phase-1-decisions-baseline-and-feasibility)). Spike code stays on its own branch and is never merged; only findings are recorded here. **Gate G1 was approved on 2026-12-19**: R3, R13 and the pinned set are decided in [D51](../shared/decisions.md#gate-g1-decision-2026-12-19). Statements below that they are open, conditional or proposed date from before it. Summary and recommendations: [Phase 1 feasibility report](phase-1-feasibility-report.md).

| Spike | Status |
|---|---|
| S1 API routing | Completed 2026-12-18 with [evidence limitations](#evidence-limitations). Original raw results [recovered later that day](#original-evidence-recovered); accepted at G1 |
| S1 recovery (option C foundation) | Passed 2026-12-18: [rebuilt and verified](#s1-recovery-option-c-foundation), including scan-pending refusal; local only |
| S2 Workspace isolation | Run 2026-12-18. Option 1: **FAIL** (T2). Option 2, original: **FAIL** (wrong-workspace one-time link). Option 2, remediated: **PASS**. [Results](#s2-workspace-isolation); accepted at G1 |
| S3 Contract generation | **Passed** 2026-12-19, on two calendar days and two computers. [Results](#s3-contract-generation); accepted at G1 |
| S4 Dependency set | Passed 2026-12-18; results below; accepted at G1 |

## S1: API routing
**Status:** completed, with [evidence limitations](#evidence-limitations); ready for the user's review at gate G1. **R3 stays conditional** until you decide it there. **Date:** 2026-12-18. **Scope:** [C6 spike S1](api-and-security.md#c6-laravel-integration), options A and C.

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
| Files | **Pass.** Upload 201; with uploads disabled 422 on both surfaces; refusal of downloads while the scan is pending: **UNCONFIRMED** ([why](#evidence-limitations)); CSV `text/csv` with `attachment` on both | **Pass with the replacement**; scan-pending refusal **UNCONFIRMED**. Without it the upload switch is skipped on `/api/app`; a later check still refused the upload (403), so no file was accepted | `*-uploads-off.json`, `path-checks-*.json`; `scan-pending-*.json` is cited but unavailable |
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
- **UNCONFIRMED:** scan-pending denial; see [Evidence limitations](#evidence-limitations).
- **Not exercised:** the Google and invitation redirect steps (B4 gaps, not part of the sample), and the admin console.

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

Both options pass the C6 rows as recorded, except scan-pending denial (**UNCONFIRMED**), and only with these additions:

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

These commands need the spike branch, which is local only ([recovered](#original-evidence-recovered)). `suites.sh` and `suites2.sh` delete that stack's database volumes first.

### Evidence limitations

> **Superseded in part on 2026-12-18:** the original evidence was found later. The text below is kept as written; read it with [the recovery](#original-evidence-recovered). "UNCONFIRMED" in the S1 tables above also dates from before it.

Added 2026-12-18, after the results above were merged in cyrusmanatad/prm#201. Nothing was rerun at that point. The [S1 recovery](#s1-recovery-option-c-foundation) later rebuilt option C and answered the scan-pending question for it.

- **Missing branch and raw results.** `revamp/1-spike-s1` was kept local, as its prompt required. On 2026-12-18 it was not on GitHub or in either checkout on the current development machine, and no `weavdash-s1` containers or volumes were there. The spike code, probe scripts and `spike-s1/results/` are therefore unavailable, and no result in this section can be rechecked against raw output. This report is the only record found.
- **Scan-pending denial: UNCONFIRMED.** The original report contradicted itself: its Files row said downloads were refused (403) while a scan was pending, and its "Not exercised" list said the scan finished before the download. Without `scan-pending-*.json` neither statement can be confirmed, so the result is withdrawn for both options.

**Effect on the option C recommendation:** none found, but C6 is not fully answered.
- Reading the code at `a2c74b2`, `OnboardingDocuments` refuses the download from the stored scan state (`UploadSafety::permits`), not from the request path. The gap therefore applies equally to A and C and does not favour either. This is a code reading, not a test result.
- The reasons for preferring C (signed links under A, path checks under C) do not depend on this row.
- C6 says S1 passes only if every row passes. Before R3 is final, either recover the raw result or run one targeted scan-pending check on the chosen option, or accept the gap explicitly at G1.

**Effect on S2 and S3:** the missing results block neither. The missing **code** matters, because both need a working `/api/app` route ([roadmap](roadmap.md#phase-1-decisions-baseline-and-feasibility)). Without the branch, a minimal route must be rebuilt first in a throwaway worktree. That would be new spike work and needs approval with S2 or S3.

### Original evidence recovered

The original branch (`revamp/1-spike-s1`, `b73fecb`) and its raw results were found on the computer where S1 ran. It stays local, with a private backup. Nothing was rerun.

- **Scan-pending denial, option A and original option C: supported by the recovered raw evidence.** With ClamAV paused, the upload answered 201 and both downloads 403, on both surfaces.
- **Limits:** that test did not capture the stored `pending` state, so the cause of the 403 is inferred. The option is known from the file label and the session log.
- **The contradiction above is explained, not removed:** the main probe downloaded after the scan had finished; a separate paused-scanner test was added later and the "Not exercised" list was not updated.
- **Stronger evidence** for option C remains the recovery build below. The R3 recommendation is unchanged.

Full comparison of both builds: [feasibility report](phase-1-feasibility-report.md#s1-api-routing).

## S1 recovery: option C foundation

**Status:** passed 2026-12-18. **R3 stays conditional** until G1. **Scope:** only what S2 and S3 need from option C; option A was not rebuilt. This is new code, so it does not inherit or restore the original S1 raw results.

- **Commit:** `44f7a40a66364750f7b4fe7a468ce312f481769a`, branch `revamp/1-spike-s1-recovery`, parent `a2c74b2`. **Local only; never merged.**
- **Report, raw results and scripts:** `spike-s1/` on that commit.
- **Environment:** disposable Compose project `weavdash-s1r`, port 8011, real PostgreSQL, Redis and ClamAV, synthetic accounts.

| Area | Result |
|---|---|
| Live checks on both surfaces | 322 of 322, and 74 of 74 repeated with cached routes |
| Audit of 397 API responses | 0 redirects, 0 HTML, 0 errors without a code, 0 without `no-store` |
| Route registration | 216 routes per surface with the same action, constraints, names and middleware; works with `route:cache` |
| Account states, roles, CSRF, session replacement, signed links, shared rate limits, D52 sign-out (also with Redis stopped) | Same decisions as the web surface; signed links are refused through the prefix |
| **Scan-pending download refusal (option C)** | **Confirmed.** With the scanner stopped, recipient and owner get 403 on both surfaces; released only after a clean rescan |
| Existing tests | Unit and Feature 71 passed; 7 security-related Acceptance classes 61 passed |
| Negative control (path helper broken) | Detected: the Professional check fails open, closure pages fail closed, invitation revoke runs the wrong action, as the original report described |

**Differences from the original report:**
- `route:cache` needs the bare `api.` names of unnamed routes cleared.
- With cached routes, dot segments (`/api/app/../…`) answered 405 without a code. They are now refused before routing. No private data was returned.
- A wrong method on a known API path answers 404, not 405.
- Some error codes are recognised from message text. That is acceptable only in a spike; permanent code must set them at the source.

**Nothing found contradicts the option C recommendation.**

**Not covered:** the full Integration, Acceptance, RLS and browser suites on this build, live calls to every route (API-1), the admin console, Google sign-in, owner-MFA and step-up return paths, a production web server, and concurrency (S2). No tenancy or security review of this code has been done.

**Transfer:** the branch is not on GitHub. A private Git bundle with instructions is in `~/weavdash-private-transfer/` on the development machine. It needs `a2c74b2`, which is on `main`. An import into a fresh clone of `main` was tested.

```text
sha256  76ed83ff78eac62e795a0dd67d1385b8018248cbf5a72d21ffdb726324cf456f  weavdash-s1-option-c-44f7a40.bundle

git fetch origin main
git bundle verify <path>/weavdash-s1-option-c-44f7a40.bundle
git fetch <path>/weavdash-s1-option-c-44f7a40.bundle refs/heads/revamp/1-spike-s1-recovery:refs/heads/revamp/1-spike-s1-recovery
git worktree add ../weavdash-spike-s1-recovery revamp/1-spike-s1-recovery
```

Then run `spike-s1/up.sh` and `spike-s1/verify.sh` in that worktree.

## S2: Workspace isolation

**Date:** 2026-12-18. **R13 stays proposed** until G1. **Scope:** [C7](api-and-security.md#workspace-isolation-under-concurrency), both options, on the option C foundation `44f7a40`. Spike branch `revamp/1-spike-s2` is local only and never merged; report and raw results are in `spike-s2/` at `18fd877`.

**Environment:** disposable Compose project `weavdash-s2`, port 8012, real PostgreSQL, 64 parallel PHP workers, synthetic accounts. PostgreSQL locks fix the order of events.

### Verdicts

**Confirmed** by the user on 2026-12-18.

| Build | Verdict |
|---|---|
| Option 1, header as a check | **FAIL**: T2 concurrency failure without global session locking |
| Option 2, header as the source, original implementation (`771d3d3`) | **FAIL**: confirmed wrong-workspace one-time link exposure |
| Option 2, remediated implementation (`1db4376`) | **PASS** against the executed S2 acceptance criteria |

The original failure stands; the remediated pass does not change it. The tolerance for wrong-workspace and cross-tenant access stays zero.

### Results

| Test | Option 1 | Option 2, remediated |
|---|---|---|
| T1, T3–T10 | Pass | Pass |
| T2 slow read during a switch | **Fail**: the session returns to A and the next read of B gets 409. No wrong data shown or written | Pass |
| T5, 1,000 mixed parallel requests | No row in or from the wrong workspace | Same; 600 of 600 writes in the named workspace |
| Expanded coverage: session on A, header on B, 46 reads, 10 kinds of write, 47 tables compared | Not run | 64 of 64 (original: 62 of 64) |
| Connection reuse (T10) | Pass | Pass, also after refusals, an exception and a rollback |
| Regression: 36 Acceptance tests; S1 probes for CSRF, sessions and account states | Pass | Pass |
| Negative controls | Detected: about 300 misplaced rows without the check | Detected, and one read left on the session is refused by RLS for writes |

**The original failure.** A one-time link created on the Vue surface in A waits in the session for the next page. Two API screens returned it in an answer for B. Only the same signed-in person, a member of both workspaces, could see it; no other account or database row was involved. The independent tenancy review found it, not T1–T10, which mostly use the pipeline. RLS cannot protect session data.

**The remediation.** The API never returns that session value; the create call already returns the link. Removing the fix makes the test fail again.

**Session lock.** Laravel's per-session lock makes option 1 pass T2, but parallel reads became 3 to 4 times slower (about 140 ms to 480–540 ms for eight) and every request, including sign-out, then depends on the cache ([D52](../shared/decisions.md#d52--logout-is-exempt-from-route-throttling)). Not recommended globally.

**Lost session values.** Without the lock, a running read can undo a switch or lose an invitation step; accepting is then refused clearly. After sign-in or an authenticator check, a late read can force a new sign-in, with or without the lock. Sign-out is never revived. The C7 rule that session-changing steps run alone is therefore needed.

### Recommendation for R13

**Proposal:** option 2 **including the link fix**, subject to G1.

- The fix is a mandatory part of the architecture, not a later improvement. Session data that belongs to a workspace must carry its workspace ID or stay off the API.
- The header selects the request context and authorizes nothing. Server-side membership validation, authorization, tenant isolation and RLS stay enforced.
- The expanded coverage becomes a permanent test together with T1–T10.

### Open before permanent work

The tenancy review found nothing critical or high. Besides the link:
- **Medium, while both frontends run:** selecting or creating a workspace through the API also moves open Vue tabs; an API request can use up a one-time link before the Vue page shows it.
- **Low:** check membership before suspension and before taking locks; limit the workspace ID in the URL to file routes; decide which workspace records a sign-in time; the join screen must show the workspace it sends.
- Remove the test hooks and switches, and add a CI check against new session reads of the workspace.

**Not covered:** Google sign-in, uploads, writes for campaigns, incentives, partner setup and payments with a different session workspace, a production web server, response times as a hint, rollback of a route that writes and then refuses, and the full suites. A small Python client stood in for React, so the client rules are proven possible, not implemented.

## S3: Contract generation

**Status:** **passed** 2026-12-19. **R7** stays approved in principle until G3. Spike branch `revamp/1-spike-s3` is local only (day one `c149f0c`, day two `6c3f7f7`); report and raw results are in `spike-s3/`.

| Criterion | Result |
|---|---|
| Identical on two calendar days, each on a new database | Pass: 2026-12-18 07:34 UTC and 2026-12-19 01:01 UTC, 34 of 34 byte-identical |
| Identical on the same day with other random IDs | Pass: four recordings on day one, three on day two |
| Strict schemas and complete manifest | Pass: 34 fixtures, 8 endpoints; a missing and an extra fixture are reported |
| Deliberate backend changes fail | Pass on both days: rename, remove, retype, add a field, change an error code |
| References between records, and no real or unstable values | Pass |

**Second day on another computer:** new images, new credentials and an empty database server, with the same pinned image digests and Node 24.18.0. Fixtures, schemas, normalisation and application code were not changed. Both computers use x86_64 and UTC+8. Details: [feasibility report](phase-1-feasibility-report.md#s3-recorded-contracts).

**Deviation:** the recorder seeds timestamps instead of replacing them, which hides less.

**For the API tasks:** some error codes come from message text; `/partner/leads` uses a second timestamp format; two count lists have no defined order; 403 and 404 answers have empty messages.

## S4: Dependency set
**Status:** passed; the pinned set is ready for the user's review at gate G1. **The set stays open** until you approve it there. **Date:** 2026-12-18. **Scope:** [C9 spike S4](architecture.md#c9-dependency-policy), [prompt](spike-prompts/s4-codex.md).

**Baseline and branch:** spike branch `revamp/1-spike-s4`, commit `532edfe`, whose parent is `a2c74b2`. All spike code is in `spike-s4/` on that branch; `src/`, CI, Compose and Docker were not touched. The full report is `planning/revamp/spikes-evidence-s4.md` on that branch; this section summarizes it and replaces its statement about `@hookform/resolvers` 5.x ([correction](#form-resolver-correction)).

**Environment:** Node 24.18.0, pnpm 11.29.1, Playwright Chromium 156 (Playwright 1.64.1, as in `src/package.json`), WSL2. No containers.

**Deviations from the prompt:**
- The prompt was written for Codex; the spike was run by Claude Code (Sonnet 4.6).
- The prompt said not to push the spike branch; `revamp/1-spike-s4` is on GitHub. It must still never be merged.
- The checks were not rerun during the 2026-12-18 recovery; the results below are the ones the spike recorded.

### What was built

A pnpm 11 workspace with Turborepo 2: `apps/prm` (Vite 8, React 19, TanStack Router, Query and Table, React Hook Form with Zod 4, dnd-kit, Mock Service Worker), `apps/web` (Next.js 16 static export), `packages/ui` (a shadcn/ui-style Button on Radix Slot, CVA and Tailwind 4, used by both apps), and the `eslint-config` and `typescript-config` packages. Exact versions come from the pnpm catalog, with one lockfile and `strict-peer-dependencies=true`. Install scripts are allowed by list (`allowBuilds` in `pnpm-workspace.yaml`; only `msw`).

### Results

| Pass criterion | Result |
|---|---|
| Frozen strict install, no peer overrides, no ignored errors | **Pass.** 612 packages, no peer warnings |
| Type check | **Pass** |
| Lint (ESLint 10, typescript-eslint 8) | **Pass.** No fallback to ESLint 9.39 needed |
| Unit tests (Vitest 4.1) | **Pass.** 10 of 10: Zod 4 schemas and MSW 2.15 node server |
| Vite build | **Pass.** 273 modules; 569 kB JS warning expected without code splitting |
| Next static export | **Pass.** `output: "export"`, shared `ui` package through `transpilePackages`, Tailwind through `@tailwindcss/postcss` |
| Keyboard drag (Playwright) | **Pass.** 3 of 3: render, Space–Arrow–Space drop into the second zone, Escape cancels |
| `pnpm audit` | No known vulnerabilities |

### Recommended pinned set for G1

Releases newer than seven days were not used.

| Area | Versions |
|---|---|
| Runtime | `react`, `react-dom` 19.3.1; `typescript` 6.0.3 |
| Build | `vite` 8.3.8; `@vitejs/plugin-react` 6.3.1; `next` 16.5.1; `turbo` 2.11.14 |
| Styling | `tailwindcss`, `@tailwindcss/vite`, `@tailwindcss/postcss` 4.3.3; `class-variance-authority` 0.7.1; `clsx` 2.1.1; `tailwind-merge` 3.7.3; `@radix-ui/react-slot` 1.5.3 |
| Data | `@tanstack/react-router` 1.171.0; `@tanstack/react-query` 5.108.7; `@tanstack/react-table` 8.21.3 |
| Forms | `react-hook-form` 7.93.0; `zod` 4.6.7; `@hookform/resolvers` 6.0.2 |
| Drag and drop | `@dnd-kit/core` 6.3.1 |
| Tests | `vitest` 4.1.12; `msw` 2.15.0; `@playwright/test` 1.64.1 |
| Lint | `eslint` 10.16.0; `typescript-eslint` 8.75.0 |
| Types | `@types/react` 19.3.3; `@types/react-dom` 19.3.0; `@types/node` 24.13.6 |

**Rejected:** TypeScript 6.1 (typescript-eslint 8.75 requires below 6.1); `next` 16.5.2–16.5.3, `@tanstack/react-query` 5.108.8, `typescript-eslint` 8.76.0, `turbo` 2.11.15–2.11.17 and `eslint` 10.17.0 (seven days old or less).

**Not selected:** `@hookform/resolvers` 5.x, which S4 did not test.

#### Form resolver correction

**Corrected 2026-12-18.** The spike report rejected `@hookform/resolvers` 5.x as incompatible with Zod 4. That is wrong for the last 5.x release:

| Version | Published | Declared `zod` peer range | Tested in S4 |
|---|---|---|---|
| 5.9.2 | 2026-10-17 | `^3.25.0 \|\| ^4.0.0` | No |
| 6.0.2 | 2026-10-28 | `^3.25.0 \|\| ^4.0.0` | Yes, with Zod 4.6.7 |

Source: npm registry, read 2026-12-18 with `npm view @hookform/resolvers@<version> peerDependencies` and `npm view @hookform/resolvers time`.

- **Tested choice:** 6.0.2 stays in the recommended set because it is the version S4 installed, type-checked and built in a sample form. The original S4 run did not exercise form validation through the resolver; the [follow-up](#follow-up-2026-12-18) did, and it passes.
- **Not a compatibility requirement:** Zod 4 does not force 6.x. A declared peer range is not a test, so 5.9.2 would need its own check before use.
- **S4 results:** unchanged. They were all obtained with 6.0.2.

#### Strict peer correction

**Corrected 2026-12-19, during task 2.1.** S4 set `strict-peer-dependencies=true` in `.npmrc`. pnpm 11.29.1 ignores that setting there, so S4's install **did not enforce** strict peers. A deliberate mismatch passed with only a warning when the setting was in `.npmrc`, and failed when it was in `pnpm-workspace.yaml`.

**The approved set is not affected.** The same versions were installed again in a scratch copy with the setting in `pnpm-workspace.yaml`: no peer problems, no overrides, 9 of 9 tasks and 10 unit tests pass. The workspace keeps the setting in `pnpm-workspace.yaml`.

### Findings for G1

- React 19 works with TanStack Table 8.21 and dnd-kit `core` 6 within their peer ranges.
- TypeScript stays on 6.0.x until typescript-eslint lifts its `<6.1.0` bound.
- pnpm 11 ignores the `pnpm` key in `package.json`; the build allowlist belongs in `pnpm-workspace.yaml`. C9 is updated.
- Next 16 has no `next lint --no-cache`; lint the marketing app with `eslint` directly.
- `@dnd-kit/core` does not export the `Coordinates` type; define it locally or import from `@dnd-kit/utilities`.
- The static export cannot use default `next/image` optimization; the marketing site needs a static image loader if it uses `next/image`.

### Not covered

- **Touch dragging on a physical device.** The [follow-up](#follow-up-2026-12-18) tested emulated touch in Chromium only.
- Server rendering, middleware and API routes in Next; out of scope for the static site.
- The original recorded Next build output has placeholder sizes and its raw logs were not kept. The [follow-up](#follow-up-2026-12-18) keeps raw logs and explains the task counts.

### Reproducing

On branch `revamp/1-spike-s4`, in `spike-s4/`: `pnpm install --frozen-lockfile`, then `pnpm turbo typecheck lint test build`, `pnpm exec playwright test` and `pnpm audit`.

### Follow-up (2026-12-18)

Run on `revamp/1-spike-s4` at commit `481b6cf` (parent `532edfe`), which is **local only**. Lockfile, catalog and peer settings are unchanged. Raw output is in `spike-s4/evidence/` on that commit.

| Check | Result |
|---|---|
| Touch dragging, original board | **Failed** (2 of 3 tests). Chromium cancels the pointer because the item does not set `touch-action: none` |
| Touch dragging after adding `touch-none` to the item | **Pass.** A control test without the class still fails to drag, which confirms the cause |
| Form validation in the browser (React Hook Form, resolvers 6.0.2, Zod 4.6.7) | **Pass**, 3 of 3 |
| All Playwright tests | **Pass**, 10 of 10 (3 form, 3 keyboard, 4 touch) |
| `turbo typecheck lint test build --force` | **Pass**, 9 of 9 tasks, none cached; 10 unit tests |
| `pnpm install --frozen-lockfile` | Exit 0, already up to date. Not a clean install |

**Task counts explained:** typecheck 3 and lint 3 (`ui`, `prm`, `web`), test 1 (`prm`), build 2 (`prm`, `web`). The original "3 tasks" was right; its list of four packages wrongly included `eslint-config`, which has no such task.

**For the first drag-and-drop slice:** `touch-none` also stops scrolling that starts on the item. Long lists need a drag handle, or a `TouchSensor` with a delay.

**Limits:** touch is emulated through the Chromium debugging protocol. No physical device, Safari or Firefox was tested.
