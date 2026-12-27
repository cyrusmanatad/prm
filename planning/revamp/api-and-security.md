# Frontend rebuild: Laravel integration, authentication and tenancy

Source: the plan approved on 2026-12-15. Section codes (B4, C6 and so on) are kept so references work across files; [status](status.md) maps them.

**Decided at gate G1 (2026-12-19):** R3 is option C and R13 is the remediated option 2, each with mandatory conditions: [R3](phase-1-feasibility-report.md#recommendation-for-r3), [R13](phase-1-feasibility-report.md#recommendation-for-r13), [decision record](../shared/decisions.md#gate-g1-decision-2026-12-19). The comparisons and spike definitions below are kept as the basis for those decisions.

**Decided for task 5.1 (Confirmed, 2026-12-24):** the user approved these six recommendations of the [plan](task-5-1-plan.md). Q1 to Q5 define the API; Q6 splits the work into two pull requests. Results: [evidence](task-5-1-evidence.md).

| # | Decision |
|---|---|
| Q1 | Only the 12 routes the first screens need are open on `/api/app`. Every other route answers 404 until its wave opens it with tests |
| Q2 | The workspace header is `X-Workspace-Id` |
| Q3 | Choosing a workspace in React does not move open Vue tabs. Only `POST /workspace/select`, used just before opening a Vue page, sets the workspace there |
| Q4 | A sign-in is credited to the first workspace the person enters, by `POST /workspace/enter`. Reading through the API credits nothing |
| Q5 | `GET /pipeline/{entry}` returns one lead. This is an addition to API-1 to API-6 |

## C6. Laravel integration

**The client contract is fixed; the routing mechanism is not.** React calls `/api/app/...`, always receives JSON or a file, and never sees a redirect. How Laravel registers those routes can change later without touching React.

**Options compared**

| | A. Prefix rewriting | B. Explicit separate routes | C. Shared route definitions |
|---|---|---|---|
| How | Early middleware removes `/api/app`, forces JSON and reuses existing routes | New route file pointing at the same controllers | One definition file registered twice, for web and for API, each with its own middleware |
| Migration cost | Lowest | Highest: about 200 routes duplicated | Medium: path checks must be replaced first |
| Path checks | Unchanged | Break | Break unless replaced |
| Security risk | One route table and one set of throttles. The real URL is hidden from code reading the original request | Drift: a limit or constraint added to one copy only | Low once checks no longer use paths |
| Maintainability | Implicit and surprising in logs and debugging | Clear but repetitive | Clear, single source |
| After Vue retires | Must be removed or kept as a permanent oddity | Already final | Drop the web registration; nothing else changes |

**Path-based checks are the deciding issue.** The code has about 25. Under B or C without changes they misbehave like this:

| Check | Effect if the path gains a prefix |
|---|---|
| `UploadRestrictions` (`onboarding/form/*/documents`) | **Fails open:** uploads accepted while disabled |
| `WorkspaceContext` (`professional/*`) | **Fails open:** the experience check is skipped, leaving only later checks |
| `PortalController::revoke` (`partner-invitations/*`) | **Wrong action:** an invitation is treated as a partnership |
| `PortalController` (`brand`) | **Wrong context:** Brand page handled as Partner |
| `EnforceOwnerMfa`, `EnforcePrivacyClosure` exemptions | **Fails closed:** users locked out of the pages that unblock them |
| `HomeController` (`segment(1)`), `bootstrap/app.php` messages | Wrong result or message |

**Decision (G1, 2026-12-19):** option C from the start; option A is not built, not even as a transition.

**Original recommendation, superseded.** Use A for the transition if S1 passes, and C as the permanent shape, reached when Vue is removed (task 10b.2). Moving to C means replacing each path check with a route name or route attribute, with tests. If S1 rejects A, go straight to C. B is the last resort.

**Spike S1: API routing.** Runs in a throwaway worktree with a disposable Compose project, and covers A and C on the same sample: sign-in, MFA challenge, workspace select, lead list/create/update, onboarding upload, CSV and document download, partner invitation revoke, verification link.

| Area | Must be shown |
|---|---|
| Route resolution | All routes resolve to the same controller, constraints and parameters with and without the prefix; unknown paths return JSON 404; encoded, doubled and nested prefixes are rejected |
| Middleware order | Recorded order is identical to the web surface; rewriting happens before routing and after trusted-proxy handling |
| Authentication, authorization | Guest, unverified, suspended, closing, MFA-pending and each role get the same decision on both surfaces |
| CSRF | Against a **running server**: cross-site refused, missing token refused when `Sec-Fetch-Site` is absent, same-origin accepted |
| Rate limits | Both surfaces share one counter, so alternating between them does not double the allowance. Sign-out stays unthrottled on both surfaces (D52), and no other route loses its limit |
| Session changes | After sign-in and an authenticator check replace the session, the next write on each surface succeeds with the refreshed token, and sign-out with the token from before the change behaves as on the web surface |
| Signed URLs | Verification links still validate; a signed path cannot be used through the prefix |
| RLS and tenancy | Existing cross-tenant denials pass through `/api/app`; runtime role still `weavdash_app` |
| Files | Upload, scan-pending denial, download headers and the disabled-upload switch |
| Errors, redirects | Every non-2xx is JSON with a code; no 3xx leaves the surface |
| Vue | Existing PHP and browser suites give the baseline result |
| Independence from Inertia | With Inertia removed in the spike, sampled endpoints still pass; a list of what must be replaced is produced, including `no-store` and referrer headers now set by `HandleInertiaRequests` |

**S1 passes** only if every row passes, no existing test changes its result, and no check fails open. One failed security row rejects that option. You review the written result before R3 is decided.

**Additive backend work**, delivered when a slice needs it

| ID | Change | Needed by |
|---|---|---|
| API-1 | `/api/app` surface, plus a sweep test over the route list: JSON or file, never HTML or a redirect | Slice |
| API-2 | `GET /session/context`: user, verification, MFA and closure state, active workspace (id, kind, experience, role), workspaces, plan state, feature flags, accent, operator capabilities, pending step | Slice |
| API-3 | `code` on every error, beside the existing `message`, `errors` and `X-Request-Id` | Slice |
| API-4 | `next` returned from `completed()` on this surface, as a named step rather than a URL | Slice |
| API-5a | JSON workspace entry. State-changing GETs become POSTs here | Slice |
| API-5b | JSON for join and accept, invitation preparation, Google settings/connect, Auth page context, kit enquiry | Its wave |
| API-6 | Workspace header, per C7 | Slice |
| API-7 | Removed: `/partner/leads` already returns this ([baseline](baseline-evidence.md#runtime-checks)) | – |
| API-8 | Admin step-up, capabilities and overview | Wave 5 |

**Initial codes:** `unauthenticated`, `email_unverified`, `owner_mfa_required`, `admin_step_up_required`, `account_closing`, `account_suspended`, `workspace_suspended`, `membership_revoked`, `workspace_required`, `workspace_mismatch`, `plan_inactive`, `forbidden`, `not_found`, `version_conflict`, `conflict`, `csrf_expired`, `quota_exceeded`, `validation_failed`, `rate_limited`, `mail_paused`.

### Error codes as built (task 5.1)

`App\Http\ErrorCode` holds the initial codes plus `unavailable` (503) and `server_error` (other 5xx). A code is set where the refusal happens and never read from message text. The web surface keeps its bodies without a code.

| Code | Set by |
|---|---|
| `email_unverified`, `owner_mfa_required`, `account_closing`, `account_suspended` | The matching middleware, 403 |
| `workspace_required` | Header missing or malformed, 422 |
| `workspace_mismatch` | File route whose header and `workspace_id` in the URL differ, 422 |
| `membership_revoked` | Unknown, foreign or revoked workspace, 403 with the same text for each |
| `workspace_suspended` | Suspended workspace, for its members only, 403 |
| `version_conflict` | Stale lead version, 409 |
| `quota_exceeded` | PostgreSQL state `P0004`: a used-up quota **or** an inactive plan |
| `mail_paused` | Mail limit reached |
| By status | 401 `unauthenticated`, 403 `forbidden`, 404 and 405 `not_found`, 409 `conflict`, 419 `csrf_expired`, 429 `rate_limited`, 503 `unavailable`, other 5xx `server_error`, any other error `validation_failed` |

`plan_inactive` is reserved, because PostgreSQL does not tell the two cases apart; the session context carries the plan state. `admin_step_up_required` is not used until Wave 5. Modules that are not open yet get their own codes with their wave.

None of this needs a schema change. `/api/app` is private to our app; `/api/v1` stays reserved for a future external API.

**Contract lifecycle.** Fixtures are generated, never edited.

| Step | Rule |
|---|---|
| 1. Generate | A recorder in the PostgreSQL acceptance suite calls `/api/app` as the real runtime role and writes `contracts/fixtures/<endpoint>/<scenario>.json` with status, selected headers and body |
| 2. Deterministic data | Fixed synthetic seed and ordering. Because some times and IDs come from PostgreSQL, the recorder replaces UUIDs, timestamps, tokens and request IDs with stable values of the **same format**, keeping references between records intact |
| 3. Verify backend | CI regenerates everything on a clean database and fails if `contracts/` differs from what is committed |
| 4. Verify frontend | Zod schemas parse every fixture in strict mode, so unknown, missing or retyped fields fail |
| 5. Mock | Mock Service Worker may load only these fixtures. Lint blocks hand-written response bodies. Tests may vary a fixture only through a helper that re-parses it with the schema |
| 6. Coverage | A manifest lists each endpoint used by the app with its required scenarios. CI fails if the app calls an endpoint missing from it |
| 7. Review | Fixture changes appear in the pull request. Any removal or type change needs a compatibility note and the frontend change |
| 8. Live check | End-to-end tests keep schema parsing on against real Laravel |

Steps 3 and 4 run when **either** side changes, so stale fixtures cannot pass unnoticed.

### Contracts as built (task 5.2)

Steps 1 to 4 and 7 are built for all 12 open endpoints ([evidence](task-5-2-evidence.md)). Steps 5, 6 and 8 need code that calls the API, so they come with tasks 5.4 to 5.6.

| Part | Place |
|---|---|
| Recorder and its replacement rules | `src/tests/Acceptance/ContractRecorderTest.php`, `src/tests/Support/ContractRecording.php` |
| Recorded answers, never edited | `contracts/fixtures/<endpoint>/<scenario>.json` with request and response |
| Required scenarios: status, error code, form fields, and `sameAs` for answers that must not differ | `contracts/manifest.json`, kept by hand |
| Client schemas and types | `apps/prm/src/lib/contracts/` and `apps/prm/src/features/<domain>/api/schemas.ts`, listed by endpoint in `contracts/answers.ts` |
| Step 3 | `python3 src/scripts/check-contracts.py`; `--write` accepts an intended change |
| Step 4 | `pnpm check:contracts`, optionally with the folder of another recording |

- **CI:** the job `contracts` in `backend.yml` records again on an empty database, compares, and checks the schemas against the new recording. The `workspace` job checks the schemas against the committed answers. A change below `contracts/` starts both workflows, because the classifier has no rule for it.
- **Strict and tolerant:** the schemas ignore unknown fields, as the client does in production. The check also requires that a parsed answer equals the recorded one, so an unknown field fails there. A schema must therefore not change a value.
- **Times** are seeded, not replaced, as in spike S3. The recorder refuses any other time, address, token or real email address.
- **`workspace_mismatch`** cannot occur yet: only file routes accept a second workspace, and none is open. A test fails when the first one opens without that scenario.
- **Place of the schemas:** in the app since task 5.4, as C1 and C2 say. A classifier rule keeps a change of them starting both workflows.

**Required scenarios per endpoint, where they apply:** success, empty, read-only role, signed out, MFA required, forbidden, not found, validation failed, version conflict, quota exceeded, rate limited, workspace mismatch.

**Conventions**
- **Lists:** new or revised endpoints return `{items, page: {kind: "cursor"|"number", next?, number?, size, total?}}`. Others pass through the client adapter until their wave.
- **Record versions:** `version` in, new `version` out. A stale write is 409 `version_conflict`.
- **API compatibility:** `/api/app` has no version number, but the backend must support the current **and previous** frontend release, because they deploy separately. Add first, migrate the client, remove later.
- **Runtime:** production parsing ignores unknown fields. A failed parse shows the error state and reports route and field names only.

OpenAPI stays deferred until an external consumer exists (FUT-05). Spike S3 proves steps 1–4 on the leads endpoints, including two runs on different days giving identical files.

**Client module:** one `http()` wrapper handles the base path, CSRF header, workspace header, timeout, parsing and error normalisation into `ApiError {status, code, message, fieldErrors, requestId, retryAfter}`. No Axios.

## C7. Authentication, authorization and tenancy

- **Session:** keep Laravel's HttpOnly, SameSite=Lax, host-only cookie. The marketing domain never receives it. No address answers other origins: `config/cors.php` lists no path, because the framework's default would open `api/*`. Since `a2c74b2` the stored session is encrypted, and its ID is replaced at sign-in and after authenticator checks, so the client must read the current `XSRF-TOKEN` cookie for each request rather than keep a copy.
- **Sign-out:** `/logout` stays exempt from route throttling under [D52](../shared/decisions.md#d52--logout-is-exempt-from-route-throttling). The exception covers that route only and must not spread to other authentication routes on the `/api/app` surface.
- **CSRF:** Laravel accepts a same-origin `Sec-Fetch-Site` header or a valid token. Send `X-XSRF-TOKEN` as well, for browsers without the header. On 419, refresh the session once and then ask the user to retry.
- **Start-up:** load `/session/context`, then route by `next`: verify email → authenticator → account closure → Google link → Brand request → invitation → choose workspace → app.
  - **Corrected in task 5.1:** the approved plan of 2026-12-15 put closure before the authenticator. `EnforceOwnerMfa` refuses the closure page until the authenticator check is done, so that order would send a closing owner in a circle.
  - The values are `sign_in`, `verify_email`, `authenticator_setup`, `authenticator_check`, `account_closure`, `google_link`, `brand_request`, `invitation`, `choose_workspace` and `app`. `next` guides the client and grants nothing.
- **Guards:** layout routes check the session snapshot. Navigation shows only what role and capability allow. Guards are for usability; Laravel decides.

### Session and workspace as built (task 5.1)

- **Context:** `GET /session/context` shows no workspace until email, authenticator and closure are settled. After that, a lost or suspended workspace gives 200 with `workspace: null` and `workspaceProblem`; a malformed header is refused.
- **Entering:** `POST /workspace/enter` creates the workspace promised at registration, then checks the next step again. If the new ownership makes an authenticator necessary, it answers `workspace: null` with that step, and opens and credits nothing. It never changes the workspace of open Vue tabs.
- **Workspace requests:** membership is checked before suspension is looked up and before any lock on the named workspace. `TenantContext` still locks the membership and decides. An error or redirect rolls back everything the request wrote.
- **Saving the session:** an API request that did not change the session records its activity but does not save the contents (`KeepWebSession`, `RevocableSessionHandler::keepContents`). A slow read therefore cannot bring back a workspace, one-time link or sign-in marker that another request replaced or used up.
- **Values for Vue pages:** flashed values do not expire through API requests, and `issued_link`, `partner_invite_url` and `account_recovery_codes` never leave through the API.
- **What remains:** every Vue request, also a plain read, still saves its whole copy of the session, and so does an API request that changes it. The last save wins, so a slow Vue read can undo a step taken through the API. Access is not affected: every request checks the membership of the workspace it uses. The rule below that session-changing steps run alone stays necessary for React, but it does not cover open Vue tabs. Saving only changed sessions on the web surface too would close this. **Proposal**, because it changes the Vue application.

### Workspace isolation under concurrency

**What the code guaranteed before the rebuild (source-verified; the web surface still works this way)**
- Each request reads the workspace once from its own session copy. `WorkspaceContext` then opens one transaction, sets the actor and workspace for that transaction only, and locks the active membership row.
- A running transaction therefore stays in one workspace even if another tab switches. Membership changes wait for it, or it is refused. `ConcurrentMembershipTest` covers both orders.
- RLS limits every query to that workspace.

**What it does not guarantee**

| Risk | Cause in the code | Effect |
|---|---|---|
| Write to an unintended workspace | A tab showing A sends a write after another tab selected B | Valid write in B by an authorized user: wrong place, not a data leak |
| A switch is undone | A slower request that started before the switch can answer after it | Browser may go back to workspace A |
| Lost session values | Every web request, including reads, saves the whole session; the last save wins. On the API only requests that change it do ([as built](#session-and-workspace-as-built-task-51)) | Invitation, Google or MFA progress can vanish. MFA fails safe: the user is asked again |
| Aborted write still commits | Aborting `fetch` does not stop PHP or PostgreSQL | The client believes nothing happened |
| Late data in the wrong cache | A response for A arrives after the switch | Old workspace data on screen |

**Options**

| | 1. Header as a check | 2. Header as the source (R13) |
|---|---|---|
| Behaviour | Request refused if header and session disagree | `/api/app` uses the header's workspace; the existing membership lock still decides access |
| Two tabs, two workspaces | Not possible; the second tab must reload | Works safely |
| Undone switch | Detected, not prevented | Harmless: the session no longer decides |
| Other session values racing | Remains | Remains; needs the flow rules below |
| RLS and `TenantContext` | No change | No change: both already take the workspace per request |
| Code impact | One middleware | About 70 controller reads of `active_org_id` use one request-level accessor. Vue keeps the session behaviour |
| Review | Standard | Level 3 plan, tenancy and security review |

**Decision (G1, 2026-12-19):** option 2, only with the one-time link remediation and the other R13 conditions. Option 1 failed T2 and is not built. The header selects context and authorizes nothing. The client rules below never replace server-side enforcement.

**Original recommendation, superseded.** Build option 1 for safety and prove option 2 in spike S2. If S2 passes and you approve R13, adopt option 2 **before** the vertical slice so no module is built on the weaker model. Otherwise the slice runs on option 1, which refuses mismatches safely. In both cases a missing or malformed header on a workspace route is refused, never defaulted. Plain file links and images cannot send headers, so their URLs carry the workspace ID as a query value checked by the same rule. It is an identifier, not a secret, and grants nothing by itself.

**Client rules**
- **Pending writes:** switching waits for running writes to finish, up to their timeout. It never aborts them. If the result is unknown, the app says so and rechecks the record. Finance and public forms can safely repeat with the same idempotency key; other creates are never repeated automatically.
- **Pending reads:** cancel them, but also treat cancellation as advisory.
- **Late responses:** each workspace gets its own cache generation. Query functions capture workspace and generation at the start and discard a result if either changed. Responses also carry the workspace ID, which must match. Keys already contain the workspace.
- **Mutation callbacks** use the captured workspace, never "the current one".
- **Session-changing steps** (sign-in, MFA, switch, invitation, Google) run alone: other requests are drained first and other tabs are asked to pause.
- **Server side:** S2 also tests Laravel's per-session lock on those steps and how the session is handled on a plain switch. Any such change needs security review.
- **Permission changes:** Laravel checks every request. A 403 reloads the context. Because there is no push channel, an idle screen may show already loaded data until the next request or focus refetch; reload context on focus.

**Spike S2 and permanent acceptance tests.** Each runs against a real server with PostgreSQL and deliberate delays:

| ID | Scenario | Expected |
|---|---|---|
| T1 | Tab 1 in A writes after tab 2 selects B | Option 1: 409 and no row written. Option 2: written in A only |
| T2 | Slow read in A finishes after switching to B | B stays active; no A data shown or cached under B |
| T3 | Slow write in A commits during the switch | Exactly one row in A; result reported under A |
| T4 | Client aborts a write that has started | Commit or rollback is complete; client rechecks; no duplicate |
| T5 | 20 parallel mixed A and B requests, repeated 50 times | No row in or from the wrong workspace |
| T6 | Header names a workspace without membership, or malformed | 403 or 422, no existence hint, no write |
| T7 | Membership revoked or demoted before and during a write | Existing lock order holds; later requests refused |
| T8 | MFA, invitation or Google step with parallel reads | No step lost, or it fails safe with a clear message |
| T9 | Sign-out during slow requests, then Back | Session not revived; nothing private shown |
| T10 | Same database connection reused across workspaces | No actor or workspace carried over |

S2 passes when T1–T10 pass with zero wrong-workspace rows. T1–T10 then run in CI permanently. S2 runs against `a2c74b2` or later: the session handler there already refuses some late session writes and ends replaced sessions at sign-out, so the "lost session values" risk, T8 and T9 are measured on that behaviour, not on the reference tag.

### Session and access events

| Event | Client behaviour |
|---|---|
| Switch workspace | Confirm unsaved changes → block new writes → let running writes finish → cancel reads → select → raise the cache generation and remove all `['ws']` data → reload context → go Home → notify other tabs |
| `workspace_mismatch` | Stop, remove workspace data, show "This workspace was changed in another tab", offer to continue in the current one |
| Sign out or 401 | Clear all queries, notify other tabs, full reload to sign-in. Keep only a safe internal return path |
| Role or access change (403) | Reload context; if the role changed, remove workspace data and re-render. If nothing but the role changed, an open lead form keeps what it holds: the typed text, and for an existing lead the details and version it last took over, including what a conflict showed. It cannot be saved until Laravel has answered for the new role; if Laravel cannot be asked, it stays, locked, until it answers. It closes if that role may not see the lead |
| Owner MFA or admin step-up | Go to the challenge and return to an allowlisted internal path |
| Browser Back after sign-out | Recheck the session when a page is restored from cache |

**Other protections:** strict Content-Security-Policy; server-sanitized HTML rendered through a read-only allowlist; fragment tokens (`/join#`, `/onboarding#token=`, `/lead#token=`, `/partnerships/accept#`) read once, stripped and kept in memory; passwords, codes and payout details never cached or logged; no third-party scripts in the PRM.

**Team management (designed, not built):** components take permissions from context and the prototype includes a Team screen. Building it needs new endpoints, SQL functions, invitations and a tenancy and security review under a separate approval.
