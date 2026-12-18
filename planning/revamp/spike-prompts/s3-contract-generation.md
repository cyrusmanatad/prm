# Spike S3 (API contracts and validation): execution prompt

**Prepared and approved to run 2026-12-18.** The approval covers this spike only: not permanent implementation, merging spike code or gate G1. It needs no earlier conversation.

---

You are running **feasibility spike S3 (contract generation)** for the WeavDash frontend rebuild (decision D51). It is a throwaway experiment that tests **R7** (recorded fixtures checked by Zod; no OpenAPI or generated client), which is approved in principle and final only at gate G3. Follow `AGENTS.md` and `CLAUDE.md`.

## Read first
On `main`: `planning/revamp/api-and-security.md` (C6, especially **Contract lifecycle**, required scenarios and conventions), `planning/revamp/spikes-evidence.md` (S1, S1 recovery, S4) and C9 in `planning/revamp/architecture.md`. In the worktree: `src/tests/AGENTS.md`, `src/tests/Acceptance/AcceptanceCase.php`, `src/app/Http/Controllers/PipelineController.php`, `src/app/Http/Queries/PipelinePage.php`, `src/app/Services/Pipeline.php`, `src/app/Http/ApiErrors.php` and `spike-s1/README.md`.

## Baseline
- **Application baseline:** `a2c74b2`.
- **Option C foundation:** commit `44f7a40a66364750f7b4fe7a468ce312f481769a` on the local branch `revamp/1-spike-s1-recovery`. S2 uses the same commit. If it is missing, import the private bundle (commands in `spikes-evidence.md`, S1 recovery).
- Check first: `git merge-base --is-ancestor a2c74b2 44f7a40` succeeds.
- S3 does not depend on S2. Do not use S2 code; `workspace_mismatch` fixtures wait for R13.

## Isolation
- Branch `revamp/1-spike-s3`, worktree `../weavdash-spike-s3`: `git worktree add -b revamp/1-spike-s3 ../weavdash-spike-s3 44f7a40`. Commit locally. Do not push, open a PR or merge.
- Put scripts, schemas and results in `spike-s3/` and fixtures in `spike-s3/contracts/fixtures/<endpoint>/<scenario>.json`. The recorder test may live in `src/tests/Acceptance/` on this branch. Leave `src/package.json` and its lockfile unchanged.
- Copy `setup.py`, `dc.sh`, `compose.s1r.yaml` and `up.sh` from `spike-s1/` and change them to Compose project **`weavdash-s3`**, port **8013** and `./spike-s3`.
- Never use the projects `weavdash`, `weavdash-s1r` or `weavdash-s2`, or their databases. Never write another spike's fixtures or evidence.
- Generate fresh credentials with `setup.py`. Never read or print `.env` files or container environments. Synthetic data only.

## Endpoints
All under `/api/app`, called as the real runtime role.

| Endpoint | Scenarios |
|---|---|
| `GET /pipeline` | success, empty, filtered, second page by cursor, `entry` selected, read-only role, signed out, MFA required, no workspace (`workspace_required`), validation failed, not found |
| `GET /partner/leads` | success |
| `POST /pipeline` | created, read-only role, validation failed, quota exceeded, expired CSRF (running server) |
| `PATCH /pipeline/{entry}` | success, not found, version conflict, validation failed, read-only role |
| `POST /pipeline/{entry}/stage`, `/snooze`, `/activities` | success, version conflict |
| `DELETE /pipeline/{entry}` | success, version conflict, conflict (lead with onboarding history) |

Lead routes have no throttle, so `rate_limited` does not apply; record that in the manifest instead of inventing a fixture. Include a foreign lead and an unknown lead and show that the answers are identical.

## Build
1. **Recorder** in the PostgreSQL Acceptance suite, writing status, selected headers and body. Run it on a **clean** database.
2. **Deterministic data:** fixed synthetic seed and order. Replace UUIDs, timestamps, tokens and request IDs with stable values of the **same format**, keeping references between records intact: the same input always maps to the same output within a fixture. Sort keys. Do not normalise anything else, and list every rule.
3. **Backend check:** one command regenerates everything and fails if any committed fixture differs, is missing or is extra.
4. **Schemas:** Zod 4.6.7 in `spike-s3/`, with the pinned versions from S4 and strict peer dependencies. Parse every fixture in strict mode, so unknown, missing and retyped fields fail.
5. **Manifest** of endpoints and required scenarios. Fail when a required fixture is missing.

The error codes come from the experimental `ApiErrors`, which recognises some of them from message text. Record which fixtures depend on that, so that API-3 can set codes at the source.

## Acceptance criteria
| # | Criterion |
|---|---|
| 1 | Two runs on **different calendar days**, each on a newly created database, give byte-identical lead fixtures. Keep the date, commit and SHA-256 list of each run. A changed system clock does not replace the second day |
| 2 | Two runs on the same day with different random IDs are also identical |
| 3 | Every fixture parses strictly, and the manifest is complete |
| 4 | A **deliberate backend change fails the check.** Try each separately and revert it: rename a field, remove a field, change a type (`value_minor` string to number), add a field, change an error code. Record which step failed: fixture difference, schema, or both |
| 5 | Reference integrity: `selected.id` matches its list entry, and `nextCursor` matches the last entry |
| 6 | No fixture contains a real email, token, cookie, host name or unnormalised ID |

Until the second-day run exists, criterion 1 is **pending**, never passed.

## Commands
```text
python3 spike-s3/setup.py && spike-s3/up.sh
spike-s3/record.sh          # clean database, seed, record
spike-s3/check.sh           # regenerate, compare, parse, manifest
spike-s3/break.sh           # the deliberate changes of criterion 4
```
Record the exact final commands and versions in `spike-s3/README.md`.

## Evidence to keep
- Fixtures, schemas, manifest and normalisation rules, committed locally.
- `spike-s3/results/`: raw output of every run, SHA-256 lists by date, and the failing output of each deliberate change.
- `spike-s3/README.md`: baseline, commits, versions, commands, results, limitations and deviations.
- A private bundle with a SHA-256 checksum after the first day, as described for the S1 recovery, so the second run does not depend on one machine.
- Label each result newly verified, inherited, unconfirmed or assumed.

## Stop and escalate
- Identical output would need normalising business values or hiding a field.
- A fixture exposes another workspace's data or a secret.
- The work needs a new Composer package, a schema change, a peer override or a change to an endpoint's behaviour.
- The Option C foundation behaves differently from its recorded results.
- The spike starts turning into implementation.

## Deliverable
The criteria table with evidence, the normalisation rules, the cost of adding one endpoint, and a recommendation for R7's lifecycle at G3. After the first day, report and stop. Run the second day only when the user resumes it. Do not remove the worktree, stack or volumes, and do not start permanent work.
