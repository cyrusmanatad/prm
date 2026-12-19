# Phase 1 feasibility report

**Status:** complete. **Gate G1 was approved on 2026-12-19**, with R3, R13, the pinned set and the proposed gates; the binding record is [D51](../shared/decisions.md#gate-g1-decision-2026-12-19). The recommendations below are kept as they were reviewed. Approval accepts feasibility, not a permanent implementation. Details and raw-result references: [spikes-evidence](spikes-evidence.md).

**How to read it.** *Confirmed* means observed in a recorded run. *Inferred* means concluded from code or indirect evidence. *Assumed* and *untested* are stated as such. All spikes used synthetic data on disposable local stacks, never staging.

## Verdicts

| Spike | Verdict | Recommendation |
|---|---|---|
| **S1** API routing | **Both options feasible, each only with named additions.** Option A has one evidence limit (stored scan state not captured) | Option C for R3, with conditions |
| **S2** workspace isolation, option 1 | **FAIL: T2 concurrency failure without global session locking** | Reject |
| **S2** option 2, original (`771d3d3`) | **FAIL: confirmed wrong-workspace one-time link exposure** | Reject; never build on it |
| **S2** option 2, remediated (`1db4376`) | **PASS against the executed S2 acceptance criteria** | Option 2 for R13, with the fix as a mandatory part |
| **S3** recorded contracts | **PASS, all six criteria**, on two calendar days and two computers | Continue with R7; final decision stays at G3 |
| **S4** dependency set | **PASS**; touch dragging needed one change, then passed in emulation | Approve the pinned set |

**G1 recommendation: approve, with the conditions in [R3](#recommendation-for-r3), [R13](#recommendation-for-r13) and the [implementation gates](#remaining-validation-and-proposed-gates).** No spike found a reason to stop the rebuild. The spikes prove the approach is feasible. They do not prove the permanent code, which does not exist and has had no review.

## S1: API routing

Option C was built twice: in the original spike and in a reconstruction that S2 and S3 used. Option A was built once. With their additions (listed under [R3](#recommendation-for-r3)), both gave the same decisions as the web surface, shared its rate limits and returned no redirects or HTML in the sampled calls.

### Correction after the original evidence was recovered

On 2026-12-18 the original branch `revamp/1-spike-s1` (`b73fecb`) and its raw results were found on the computer where S1 ran. Nothing was rerun. The branch stays local, with a private backup of the code, raw results and 30 suite logs.

| Earlier statement in [spikes-evidence](spikes-evidence.md#evidence-limitations) | Now |
|---|---|
| The original branch and raw results are missing | **Recovered**, including the suite logs. The statement was true for the other development machine |
| Scan-pending denial is UNCONFIRMED for option A | **Supported by recovered raw evidence**, with the limits below |
| Scan-pending denial is confirmed for option C on the recovery build | Unchanged. This is the stronger evidence |

**What the recovered files show.** With ClamAV paused, an upload answered 201, and the recipient's and the owner's downloads answered 403, on both surfaces, under option A and under option C. The same kind of download answered 200 in the main probe, where the scanner was running.

**Limits that remain:**
- The original test recorded response codes only. It **did not capture the stored `pending` state**, so that the scan state caused the 403 is inferred.
- The result file names the configuration only by its label. That option A was active comes from the session log of that run.
- It did not test a rescan or the release of the file afterwards. The recovery build tested all of this, for option C only.

**The contradiction in the original report stands as a record.** Its Files row said downloads were refused while a scan was pending; its "Not exercised" list said the scan had finished before the download. Both describe real runs: the main probe downloaded after the scan had finished, and a separate test with ClamAV paused was added later. The list was not updated. Withdrawing the result while the raw files were missing was correct.

**Effect on R3:** none on the recommendation. Option C stays recommended, for the reasons already recorded. `44f7a40` stays the foundation of S2 and S3; the original code does not replace it.

### Original and reconstruction compared

Two independent builds of option C exist: the original (`b73fecb`) and the reconstruction (`44f7a40`). No contradiction affecting R3 was found between their recorded results. The differences below come from reading both versions and their reports; permanent code must choose deliberately:

| Topic | Original | Reconstruction | Consider for permanent code |
|---|---|---|---|
| Recognising the API surface | Route prefix text | Marker on the route registration | Marker |
| Dot segments in the path | Not handled | Refused before routing | Refuse |
| Encoded slash, backslash or percent after the prefix | Refused | Not refused as such | **Open:** decide and test |
| Prefix refusal | Optional switch under C | Always on | Always on |
| Errors raised outside a route | Not guarded under C | Guarded | Guard |
| Cookies when the guard replaces a response | Lost | Kept | Keep, or a sign-in could lose its session |
| `route:cache` | Not tested | Works once the bare `api.` names are cleared | Clear the names and test with cached routes |
| Error codes | One per status | Specific, partly from message text | Specific, set at the source (API-3) |
| Path checks | 23 replaced | 22 replaced; `api/*` kept on purpose | Follow the reconstruction, with a CI search check |
| Switches read by application code | Yes | No | None |

**Coverage is complementary, not additive.** The full Integration and Acceptance suites, RLS SQL and three browser specs ran only on the original option C, without its prefix refusal. Cached routes, the stored scan state and sign-out without Redis were tested only on the reconstruction. Neither build has both, so the permanent code needs the full set. Tenancy and security review of option C is still required.

## S2: workspace isolation

Three verdicts, accepted by you on 2026-12-18. None replaces another.

| Build | What was confirmed |
|---|---|
| **Option 1**, header checked against the session: **FAIL** | A slow read that started before a switch puts the session back on the old workspace; the next read gets 409. No wrong data was shown or written. A per-session lock fixes T2, but made parallel reads 3 to 4 times slower and ties every request, including sign-out, to the cache |
| **Option 2, original**, header decides: **FAIL** | Two API screens returned a one-time link created in workspace A in an answer for workspace B. Only the same person, a member of both, could see it. T1–T10 missed it; the independent tenancy review found it. RLS cannot protect session data |
| **Option 2, remediated**: **PASS** | T1–T10 pass; 600 of 600 writes in the named workspace under mixed load; 64 of 64 in the expanded coverage (46 reads, 10 kinds of write, 47 tables). Removing the fix makes the test fail again |

**The remediation is mandatory**, not a later improvement: workspace-specific session data must carry its workspace ID or stay off the API. The tolerance for wrong-workspace and cross-tenant access stays zero.

## S3: recorded contracts

**PASS.** Local commit `6c3f7f7` on `revamp/1-spike-s3`; fixtures, schemas, normalisation and application code are unchanged since day one (`c149f0c`).

| # | Criterion | Result |
|---|---|---|
| 1 | Identical on two calendar days, each on a new database | **Pass.** 2026-12-18 07:34 UTC and 2026-12-19 01:01 UTC; 34 of 34 byte-identical |
| 2 | Identical on the same day with other random IDs | **Pass**, again on day two |
| 3 | Strict schemas, complete manifest | **Pass.** 34 fixtures, 8 endpoints, 0 problems; a missing and an extra fixture are both reported |
| 4 | Deliberate backend changes fail | **Pass, 5 of 5:** rename, remove, retype, add a field, change an error code. Each fails both the comparison and the schemas; the unchanged control passes |
| 5 | References between records | **Pass** |
| 6 | No real or unstable values | **Pass** |

**Cross-machine result.** The two days ran on different computers, the second with new images, new credentials and an empty database server. Three unchanged day-two recordings, each on its own new database, all matched day one.

| Part | Role | Day one | Day two |
|---|---|---|---|
| PHP, Laravel | Produce the fixtures | 8.5.11, 13.46.0 | Same |
| PostgreSQL, Redis | Produce the fixtures | 16.15, 7.4.11 | Same versions and image digests |
| ClamAV | Runs, but the recorder uploads no files | Pinned digest | Same digest; signatures of 2026-12-18 |
| Python | Normalises | 3.12.3 | Same |
| Node | Checks schemas only | 24.18.0 | 24.18.0, isolated; the installed 24.15.0 was not changed |
| Docker, Compose | Runs the stack | 29.8.1, 5.5.1 | Same |

Before day two, Node 24.15.0 and 24.18.0 gave identical results on the day-one fixtures and on four deliberately broken copies.

**Script limit, handled.** `day.sh` deletes its new recording after the comparison, and its checksum step reads only the committed files. The comparison itself is the proof. One extra recording was kept and matched the day-one checksums, 34 of 34. The permanent check should keep its output when it fails.

**What this does not show:** another CPU type, time zone or database locale (both computers use x86_64 and UTC+8); unseeded timestamps (the recorder seeds them instead of replacing them); endpoints other than leads; or the check running in CI.

**For the API tasks:** set error codes at the source, not from message text; unify the two timestamp formats; add an order to `counts` and `stageCounts`; give 403 and 404 a client text. `rate_limited` and `workspace_mismatch` have no fixture yet, and mocks (lifecycle step 5) were not built.

## S4: dependency set

**PASS** (`532edfe`, follow-up `481b6cf`). Not rerun since 2026-12-18.

| Finding | Status |
|---|---|
| Strict install without peer overrides; type check, lint, tests, Vite build and Next static export | Confirmed |
| React 19 with TanStack Table 8.21 and dnd-kit 6; ESLint 10 with typescript-eslint 8 | Confirmed |
| Keyboard dragging | Confirmed, 3 of 3 |
| **Touch dragging** | **Failed as first built** (2 of 3 tests). Passes with `touch-action: none` on the item, in emulated Chromium only |
| Form validation through React Hook Form, resolvers 6.0.2 and Zod 4 | Confirmed, 3 of 3 |
| `pnpm audit` | No known vulnerabilities on 2026-12-18; repeat at installation |

**Strict peers, corrected 2026-12-19:** S4's setting had no effect in pnpm 11. The set passed again with the check really enforced ([correction](spikes-evidence.md#strict-peer-correction)).

**Correction kept on record:** the first report wrongly called `@hookform/resolvers` 5.x incompatible with Zod 4. Version 6.0.2 is the tested choice, not a requirement.

### Recommended versions

| Area | Versions |
|---|---|
| Runtime | Node 24.18.0; pnpm 11.29.1; `react`, `react-dom` 19.3.1; `typescript` 6.0.3 |
| Build | `vite` 8.3.8; `@vitejs/plugin-react` 6.3.1; `next` 16.5.1; `turbo` 2.11.14 |
| Styling | `tailwindcss`, `@tailwindcss/vite`, `@tailwindcss/postcss` 4.3.3; `class-variance-authority` 0.7.1; `clsx` 2.1.1; `tailwind-merge` 3.7.3; `@radix-ui/react-slot` 1.5.3 |
| Data, forms | `@tanstack/react-router` 1.171.0; `@tanstack/react-query` 5.108.7; `@tanstack/react-table` 8.21.3; `react-hook-form` 7.93.0; `zod` 4.6.7; `@hookform/resolvers` 6.0.2 |
| Drag and drop | `@dnd-kit/core` 6.3.1 |
| Tests, lint | `vitest` 4.1.12; `msw` 2.15.0; `@playwright/test` 1.64.1; `eslint` 10.16.0; `typescript-eslint` 8.75.0 |
| Types | `@types/react` 19.3.3; `@types/react-dom` 19.3.0; `@types/node` 24.13.6 |

**Not covered:** packages the [architecture](architecture.md#c3-library-choices) plans but S4 did not test, such as Tiptap, Sonner, Lucide, `uqr`, further Radix components, the shadcn CLI, Testing Library, axe and Prettier. Pin and validate each when it is introduced.

Keep TypeScript on 6.0.x while typescript-eslint requires below 6.1. Newer releases follow the seven-day rule in [C9](architecture.md#c9-dependency-policy).

## Recommendation for R3

**Adopt option C: one route definition, registered for web and for `/api/app`. Skip option A as a transition.**

Why: under A a signed link works through the hidden prefix unless a guard is remembered; C's failures are visible and testable, the replacement is small, and C is already the planned final shape.

**Conditions, all mandatory:**
1. Replace every path check that depends on the surface, and add a CI search check against new ones. Without this the Professional check **fails open**.
2. Refuse encoded, doubled and nested prefixes and dot segments before routing. Decide and test encoded slashes after the prefix.
3. Guard every response, including errors outside a route: JSON or file, a code on each error, `no-store`, cookies kept.
4. Test with `route:cache` on and off.
5. Keep the C6 sample as a permanent running-server test, and add the API-1 sweep over all routes.
6. Pass tenancy and security review before merge.

**Rejected:** A (above); B, separate route files, not built: about 200 duplicated routes that can drift apart.

## Recommendation for R13

**Adopt option 2: on `/api/app`, the request header names the workspace.** The web surface keeps its session behaviour.

**Conditions, all mandatory:**
1. The one-time link remediation and its general rule are part of the design.
2. The header selects context and **authorizes nothing**. Server-side membership, authorization, tenancy and RLS stay enforced.
3. A missing or malformed header is refused, never defaulted. The workspace ID in a URL is accepted on file routes only.
4. One accessor reads the workspace, with a CI check against new session reads.
5. T1–T10 and the expanded coverage run permanently in CI.
6. Session-changing steps run alone in the client (C7).
7. Remove all spike hooks and switches; pass tenancy and security review before merge.

**Rejected:** option 1 (T2), a global session lock (cost and cache dependence) and the original option 2. The header name `X-Workspace-Id` is an assumption to confirm in the API-6 plan.

## Outstanding risks

| Risk | Kind | Status |
|---|---|---|
| Option C and R13 code had no security review; option C had no tenancy review. R13's tenancy review read the original build, not a permanent one | Security, tenancy | Open; blocks merging task 5.1 |
| Workspace data kept in the session can cross workspaces on a screen nobody tested | Tenancy | Confirmed once and fixed in the spike; the general rule and sweep reduce it |
| Selecting or creating a workspace through the API also moves open Vue tabs | Coexistence | Found in review (medium); needs a decision in the API-6 plan |
| An API request can use up a one-time link before the Vue page shows it | Coexistence | Found in review (medium); same plan |
| Lost session values: an invitation step can vanish, or a late read can force a new sign-in | Coexistence | Confirmed; fails safe. Depends on client rules that are not built |
| Low tenancy findings: order of membership and suspension checks, locks, sign-in time, join screen | Tenancy | Open; [list](spikes-evidence.md#open-before-permanent-work) |
| Two surfaces for one route table: a fix or limit tested on one only | Coexistence | Reduced by shared definitions and by running tests on both |
| Dependency releases and advisories after 2026-12-18 | Supply chain | Residual; audit at installation |

## Remaining validation and proposed gates

| Not yet tested | Proposed gate |
|---|---|
| Audit and clean frozen install of the pinned set, in CI | Task 2.1 |
| Level 3 plan for option C and R13, including the open coexistence decisions | Your approval, before task 5.1 starts |
| Full Unit, Integration, Acceptance, RLS and browser suites on one build that has **all** R3 and R13 conditions | Before task 5.1 merges |
| API-1 sweep over every route; cached routes; encoded slashes | Before task 5.1 merges |
| Uploads, and campaign, incentive, partner setup and payment writes, with a different session workspace | Before 5.1 merges if the route is exposed; otherwise before its wave |
| Rollback of a route that writes and then refuses | Before task 5.1 merges |
| Contract check in CI, with `workspace_mismatch` and a break on each side | Task 5.2 and G3 |
| Client rules in the real React app (a Python client stood in) | Tasks 5.3, 5.4 and 5.8 |
| A production web server with real concurrency; response times as a hint | G3 |
| Google sign-in; owner-MFA and step-up return addresses | Task 5.4 for MFA; Wave 1 for Google; Wave 5 for step-up |
| Touch dragging on a physical device, Safari and Firefox; drag handle or delay | Before the first board slice (Wave 1) |
| Admin console on the API surface | Wave 5 |

## G1 approval criteria

| # | Criterion | State |
|---|---|---|
| 1 | Baseline recorded, failures labelled | Met: [baseline](baseline-evidence.md) |
| 2 | Every C6 row answered for options A and C | Met, with the [option A scan-state limit](#correction-after-the-original-evidence-was-recovered) |
| 3 | T1–T10 run for both options; session race reproduced | Met |
| 4 | Two contract runs on different days identical; a deliberate change fails | Met 2026-12-19 |
| 5 | Strict install and all checks pass; exact versions listed | Met |
| 6 | Failures, contradictions and limits recorded, none hidden | Met, for your review |
| 7 | No unresolved security failure in a recommended option | Met in the spike code; the permanent code needs its own proof |
| 8 | **You decide R3**, including its conditions | **Approved 2026-12-19**: option C, all six conditions |
| 9 | **You decide R13**, including the mandatory remediation | **Approved 2026-12-19**: remediated option 2, all seven conditions |
| 10 | **You approve the pinned set** | **Approved 2026-12-19**, tested versions only |
| 11 | **You accept the risks and the proposed gates**, or change them | **Approved 2026-12-19**; no security requirement is waived |

Technical blockers for G1: none found. Approving G1 does not approve R7 as final (G3), R9 (G2), R12 (G3), any staging or production change, or merging spike code.

## Recommended next phase

1. **Record the decision** in D51, C6, C7, C9 and the roadmap. Done with the G1 approval.
2. **Phase 2, monorepo foundation**, tasks 2.1–2.5, with the approved versions. No Laravel or Vue change.
3. **In parallel, a written Level 3 plan for task 5.1.** Planning only; code waits for G2.
4. **Phase 3, design system**, then **Phase 4, prototype**, then gate G2.
5. **Phase 5, Lead Management slice.** Suggested order inside 5.1, each step separately reviewable:
   1. Replace path checks on the current web surface, with no change in behaviour.
   2. Register the API surface with prefix refusal, response guard and route sweep.
   3. Set error codes at the source (API-3).
   4. Add the workspace accessor, header and one-time link rule (API-6), with T1–T10 and the expanded coverage.
   5. Add session context, next steps and workspace entry (API-2, API-4, API-5a).
   6. Run the contract check in CI (5.2), then start the client tasks.
6. **Gate G3.**
