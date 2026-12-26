# Task 5.1 evidence: backend for the first React screens

Date: 2026-12-26. Branch `revamp/5-1-api`, after merging `main` at `c4a43e34`, which contains the clean-up (cyrusmanatad/prm#229) and the dependency fix (cyrusmanatad/prm#230). The last commit changes documentation only. [Approved plan](task-5-1-plan.md), [behaviour as built](api-and-security.md#session-and-workspace-as-built-task-51).

## Scope

- **Clean-up without new behaviour** (`revamp/5-1-surface-prep`): one helper for path checks, one accessor for the workspace.
- **API** (`revamp/5-1-api`): the web routes registered a second time under `/api/app` with 12 open; error codes; the workspace header; session context, next step and entering a workspace; one lead by its address; a permanent check against a running server, also as the CI job `api-surface`.
- **Not changed:** the database schema and the Vue frontend.

Nothing was deployed.

## Commands and results

On the code of this branch after that merge, on fresh disposable databases, except the browser suite.

| Check | Result |
|---|---|
| `composer validate --strict` | Pass |
| `vendor/bin/pint --test` | Pass |
| Unit and Feature | 130 passed |
| RLS SQL | Pass |
| Integration (PostgreSQL) | 47 passed |
| Acceptance (PostgreSQL, runtime role) | 388 run, 385 passed, 3 skipped. The skipped ones need the isolated recovery broker |
| `python3 src/scripts/check-api-surface.py` | 185 checks passed |
| `node --test scripts/workflow-gates.test.mjs`, `node scripts/check-links.mjs`, secret scan | Pass |
| `composer audit` | Pass with `nesbot/carbon` 3.17.0 from `main` (cyrusmanatad/prm#232); checked on that branch, whose lock file is the same |
| `node scripts/check-npm-audit.mjs` | Pass |
| Browser suite, Chromium (84 tests per project) | Desktop 77 passed, 7 skipped; mobile 78 passed, 6 skipped; no failures or retries. The six privacy and owner-MFA tests that need extra setup passed in separate runs in both projects; the seventh desktop skip is a phone-width test |
| `npm run typecheck`, `npm test`, `npm run build` | Pass (314 component tests) |

The browser suite ran on 2026-12-25, before `main` was merged; the application code is the same, but five packages are newer. The hosted CI repeats it on the merged state.

The other suites ran just before `main` was merged a second time, which brought only that Carbon update and documentation. Its own suites passed on `main`, and the hosted CI runs everything on the combination.

## What the running-server check covers

It starts its own disposable Compose project with synthetic accounts and fixes the order of events with PostgreSQL locks, so the application contains no test hook.

| Group | Content |
|---|---|
| `sample` | Ten requests for each of 11 kinds of account, with the same expected decision on both surfaces |
| `csrf` | Site header and token combinations on both surfaces, and the first sign-in with the token from the context |
| `limits` | One sign-in limit shared by both surfaces; sign-out never limited |
| `links` | A signed verification link works on the web surface only |
| `prefixes` | Other spellings of the API prefix are refused |
| `isolation` | T1 to T6, T8 and T9, with 1,000 mixed requests in T5. T7 and T10 run in `WorkspaceHeaderTest` |
| `session` | Sign-out also ends a replaced session; sign-out works with Redis stopped |
| `cached` | Prefixes, and the sample for four kinds of account, again after `route:cache` |

`WorkspaceCoverageTest` does the same work in two sets of workspaces, one through each surface, while the session names the other set. It compares the rows of every table with a workspace column, and fails for a workspace route without a step.

## Negative controls

The running-server check detected four planted faults, and the acceptance suite two more.

| Planted fault | Detected |
|---|---|
| The workspace header is ignored | Yes |
| One path check reads the raw address | Yes |
| A signed verification route is opened on the API | Yes |
| Slow API requests save their session copy again | Yes, by the "T2 session" and T8 checks |
| One link guard is removed (acceptance suite) | Yes, by `ApiSessionValuesTest` |
| The lead controller reads the workspace from the session (acceptance suite) | Yes, by `WorkspaceCoverageTest`; row-level security refused the write |

## Review findings

The tenancy review and the separate security review found nothing Critical or High. The tenancy review found two Medium findings, both fixed. A second tenancy review of the fixes found nothing above Low. Two Low findings are left as they are, for the user to accept; the repository is public, so it records only their number. The table lists findings that are fully fixed.

| Finding | Severity | Resolution |
|---|---|---|
| M1: a slow API request saved its old copy of the session over newer contents | Medium | Fixed. An API request that did not change the session no longer saves its contents. Covered by the "T2 session" checks |
| M2: entering a first workspace opened and credited it before the authenticator step | Medium | Fixed. The next step is checked again after the workspace is created. Covered in `SessionContextTest` |
| Only thrown errors rolled a workspace request back | Low | Fixed. Returned errors and redirects roll back too. Covered in `WorkspaceHeaderTest` |
| The framework's default would have answered other origins on `api/*` | Low | Fixed with `config/cors.php`, which lists no path. Covered in `ApiSurfaceTest` |
| No test that a Partner invitation link stays on the web surface | Low | Test added in `ApiSessionValuesTest` |
| The check of a slow save did not cover a session row that appeared during the request, and had no PHPUnit test | Low | Fixed. Covered in `SessionLifecycleTest` |
| Two runs of the check script at the same moment could remove each other's disposable project | Low | Fixed with a lock per project name |

The last small fix refuses the API prefix behind the front controller's file name (`/index.php/api/app/...`). It is covered in `ApiSurfaceTest` and in the `prefixes` group.

## Open points

- **For the user to accept:** the two Low findings left as they are.
- `backend-gate` is not a required check on `main`, so its result, including `api-surface`, is checked by hand before a merge.
- Vue requests save their whole copy of the session, as before ([details](api-and-security.md#session-and-workspace-as-built-task-51)). Task 5.4 has to run session-changing steps alone; that does not cover open Vue tabs.
- One proposal about older behaviour of the web surface needs its own decision. It is not part of this task.
- Sorting the lead list and showing the last activity: approved on 2026-12-26 as a separate change before task 5.5.

**Not verified:** the hosted CI run of `api-surface`, WebKit, staging, and a production web server under real load (G3).
