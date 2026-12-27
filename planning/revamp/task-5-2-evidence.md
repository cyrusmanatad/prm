# Task 5.2 evidence: contract pipeline in CI

Date: 2026-12-26. Branch `revamp/5-2-contracts`, based on `revamp/5-1-api` at `ffeb3f09`. [How it works](api-and-security.md#contracts-as-built-task-52), [lifecycle](api-and-security.md#c6-laravel-integration).

## Scope

- **Recorder** in the acceptance suite: 168 answers of the 12 open endpoints under the real runtime role. It fails when an open endpoint has no scenario.
- **Fixtures, manifest and client schemas** in `contracts/`.
- **Checks:** `src/scripts/check-contracts.py` for the backend, `scripts/check-contracts.mjs` for the client, the CI job `contracts` with its gate entry, and a step in the `workspace` job.
- **Dependencies:** `zod` and `typescript`, both already in the approved catalog, are now declared in the root manifest.
- **Not changed:** application code, database, Vue frontend and `apps/`.

Nothing was pushed or deployed.

## Commands and results

| Check | Result |
|---|---|
| `python3 src/scripts/check-contracts.py`, second empty database | 168 recorded, 0 differ |
| The same with the clocks of PHP and PostgreSQL 400 days ahead (2028-01-30, `libfaketime` in a scratch copy) | 168 recorded, 0 differ |
| `pnpm check:contracts` | Pass: 168 answers match the schemas and the manifest |
| `pnpm check:workspace`, with 16 new tests of the contract check and the workflow gates | 123 passed |
| `pnpm format:check`, `typecheck`, `lint`, `test`, `build`, `peers check`, `audit:check`, `check:links` | Pass |
| `vendor/bin/pint --test`, Unit and Feature | Pass, 130 passed |
| Acceptance (PostgreSQL, runtime role), complete | 390 run, 387 passed, 3 skipped. The skipped ones need the isolated recovery broker, as in task 5.1 |
| Secret scan | Pass |

## Deliberate breaks

Both were made for this test only and removed; the checks pass again.

| Break | Backend check | Client check |
|---|---|---|
| Backend: `value_minor` as a number and `nextCursor` renamed | **Fails:** 10 answers differ | **Fails** on the new recording, naming both fields |
| Client: `updated_at` renamed in `contracts/schemas/leads.ts` | Not affected | **Fails:** 4 answers |

`scripts/check-contracts.test.mjs` keeps 15 further faults permanently, among them an unknown field, another error code, a missing or extra scenario, and a foreign lead that answers differently from an unknown one.

## Found while recording

- **Changes return no version.** The conventions in C6 say "new `version` out", but `PATCH /pipeline/{entry}` and `POST /pipeline/{entry}/stage` return only a message. The client has to read the lead again before the next change.
- **Two time formats.** `workspace.plan.plan.starts_at` and `ends_at` in the session context use PostgreSQL's text form; every other time is ISO 8601.
- **Empty messages.** 403 `forbidden` and 404 `not_found` have an empty `message`, so the client needs its own text for each code.
- **Suspended account:** signing in answers 422 `validation_failed` on `email`; every later request answers 403 `account_suspended`.
- **Waiting times:** only the limit of a route sends `Retry-After`. The lock after five wrong codes (429) or passwords (422) names the time in the message only.

## Open points

- **Not verified:** the hosted CI run of the job `contracts`, and another CPU type or database locale.
- **Interim place of the schemas:** `contracts/schemas/`, because `apps/prm` belonged to task 5.3 at the same time. [Moving them](api-and-security.md#contracts-as-built-task-52) is part of task 5.4.
- **Lifecycle steps 5, 6 and 8** (mocks from fixtures only, the check that the app calls no endpoint outside the manifest, schema parsing in end-to-end tests) come with the first client code.
- `backend-gate` is not a required check on `main`, so a red `contracts` job does not block a merge by itself.
