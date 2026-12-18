# Spike S2 (workspace isolation and concurrency): execution prompt

**Prepared and approved to run 2026-12-18.** The approval covers this spike only: not permanent implementation, merging spike code or gate G1. It needs no earlier conversation.

---

You are running **feasibility spike S2 (workspace isolation)** for the WeavDash frontend rebuild (decision D51). It is a throwaway experiment whose lasting output is evidence for **R13**, which is **proposed, not approved**. The user decides R13 at gate G1. A pass does not authorize permanent workspace changes. Follow `AGENTS.md` and `CLAUDE.md`. Treat this as Level 3 work.

## Read first
On `main`: `planning/revamp/api-and-security.md` (C6 and all of **C7**), `planning/revamp/spikes-evidence.md` (S1, its evidence limitations and the S1 recovery), and D51 and D52 in `planning/shared/decisions.md`. In the worktree: `src/app/AGENTS.md`, `src/tests/AGENTS.md`, `src/app/Tenancy/TenantContext.php`, `src/app/Http/Middleware/WorkspaceContext.php`, `src/app/Session/`, `src/tests/Acceptance/ConcurrentMembershipTest.php` and `spike-s1/README.md`.

## Baseline
- **Application baseline:** `a2c74b2`.
- **Option C foundation:** commit `44f7a40a66364750f7b4fe7a468ce312f481769a` on the local branch `revamp/1-spike-s1-recovery`. S3 uses the same commit. If it is missing, import the private bundle (commands in `spikes-evidence.md`, S1 recovery).
- Check first: `git merge-base --is-ancestor a2c74b2 44f7a40` succeeds, and `git diff --stat a2c74b2 44f7a40 -- src/database` is empty.
- `pre-frontend-revamp` (`1c3bddd`) is the frozen Vue reference. Do not base work on it.

## Isolation
- Branch `revamp/1-spike-s2`, worktree `../weavdash-spike-s2`: `git worktree add -b revamp/1-spike-s2 ../weavdash-spike-s2 44f7a40`. Commit locally. Do not push, open a PR or merge.
- Put all scripts and results in `spike-s2/`. Copy `setup.py`, `dc.sh`, `compose.s1r.yaml` and `up.sh` from `spike-s1/` and change them to Compose project **`weavdash-s2`**, port **8012** and `./spike-s2`. Leave `spike-s1/` unchanged.
- Never use the projects `weavdash`, `weavdash-s1r` or `weavdash-s3`, or their databases and volumes. Do not touch the agent-team branch, other worktrees, staging or CI.
- Generate fresh credentials with `setup.py`. Never read or print `.env` files or container environments. Use synthetic accounts only.
- **The server must handle requests in parallel.** The development server runs one request at a time by default, which would hide every race. Set `PHP_CLI_SERVER_WORKERS` (for example 8) in the override, and prove overlap before any test: two requests that each hold a deliberate delay must finish in about the time of one.

## Build
Both options apply only to `/api/app`. The web surface keeps its session behaviour.

| Option | Behaviour |
|---|---|
| **1. Header as a check** | The session decides the workspace. A workspace header that disagrees is refused with 409 `workspace_mismatch` before any read or write |
| **2. Header as the source (R13)** | The header names the workspace. `WorkspaceContext` passes it to `TenantContext`, whose membership lock still decides access. Controllers read it through **one request-level accessor**, never from the session |

- Header name: `X-Workspace-Id` (**Assumption**; no name is approved). On workspace routes a missing or malformed header is refused, never defaulted.
- About 70 controller, middleware and query reads of `active_org_id` need the accessor for option 2. List them with `grep -rn active_org_id src/app`, and record which are workspace reads and which are session writes or selection.
- Plain file links cannot send headers. Cover one download using the workspace ID as a query value checked by the same rule.
- Select the option with a switch at container start, so that one build runs both.
- Deliberate delays must be test-only, refused unless `APP_ENV` is `local` or `testing`, and synchronised with PostgreSQL locks or advisory locks where possible. Do not rely on sleeps to prove an order.

## Acceptance criteria (C7, unchanged)
Each test runs for **both options** against the running server with real PostgreSQL.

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

**S2 passes only when T1–T10 pass with zero wrong-workspace rows.** There is no tolerance: one wrong-workspace read or write fails the option.

Also required:
- **Session race:** reproduce lost session values from C7, or rule them out with evidence. Test Laravel's per-session lock on sign-in, MFA, selection and invitation steps.
- **Tenant checks:** the runtime role is `weavdash_app` without BYPASSRLS; a query without a context returns no rows; a foreign workspace and an unknown one give the same answer.
- **T2 and T9 client side:** React does not exist yet. Use a small headless client or browser page that applies the C7 client rules (cache generation, workspace on each response). Say clearly what it does not prove about the real app.
- **T8 Google:** do not contact Google. Use a synthetic callback state or record it as not exercised.
- **T10:** the development server opens a new connection per request, so also reuse one connection in one PHP process (Acceptance suite) across workspaces, including after an exception and a rollback.
- **Negative control:** disable each option's check once and show that the tests fail.
- **Regression:** the existing `ConcurrentMembership`, `SessionLifecycle`, `RoleAuthorization` and `PipelineRole` tests, and `spike-s1/probe.py` groups `states`, `sessions` and `csrf` adapted to port 8012, still pass.

## Commands
```text
python3 spike-s2/setup.py && spike-s2/up.sh
python3 -B spike-s2/probe.py T1 T2 T3 T4 T5 T6 T7 T8 T9 T10      # once per option
spike-s2/dc.sh run --rm -T --no-deps acceptance vendor/bin/phpunit -c phpunit.acceptance.xml --filter ConcurrentMembershipTest
```
Record the exact final commands, seeds and repeat counts in `spike-s2/README.md`.

## Evidence to keep
- `spike-s2/results/`: raw output per test and option, including row counts by workspace read with the control role after each run, and request timings that show overlap. Never store cookies, tokens, codes or links.
- `spike-s2/README.md`: baseline, commits, versions, commands, results, limitations, deviations, and what S3 and the vertical slice depend on.
- Commit everything locally. Then make a private bundle with a SHA-256 checksum as described for the S1 recovery. Do not leave the only copy on one machine.
- Label each result newly verified, inherited, unconfirmed or assumed. An interrupted test is not a pass.

## Stop and escalate
- Any wrong-workspace read or write, any check that fails open, or any sign-out that leaves a live session.
- A fix would need SQL, migration, grant or RLS changes, changes to `TenantContext`, `RevocableSessionHandler` or `SessionRotation`, or a new package.
- The Option C foundation behaves differently from its recorded results.
- A new security weakness: write it only to the Git-excluded private findings file, and report just that one exists.
- The spike starts turning into implementation.

## Deliverable
T1–T10 for both options with evidence, the session race result, the list of accessor changes for option 2, and a recommendation for R13. Get a `tenancy-reviewer` review of the option 2 diff. Then stop and report. Do not remove the worktree, stack or volumes, and do not start S3 or permanent work.
