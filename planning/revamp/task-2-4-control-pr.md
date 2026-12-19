# Task 2.4: hosted control pull request

Updated: 2026-12-19. Status: **done**. All 13 controls passed under the approved rules and cyrusmanatad/prm#210 is closed without merging. Results: [Phase 2 evidence](phase-2-evidence.md#hosted-controls-2026-12-19).

## Purpose

Local runs proved that the commands catch the faults and that the gate logic is right. Only GitHub can show how a real failure, time limit, skip and cancellation reach `workspace-gate`.

## Isolation

- **Its own base branch.** The pull request goes from `control/workspace-ci-faults` into `control/workspace-ci-base`, not into `main`. Both start from the final part A commit. Even an accidental merge cannot reach `main` or the part A branch.
- **Draft,** with "DO NOT MERGE, control only" in the title and description. It is closed without merging when the controls end.
- **No legacy runs.** The first control commit removes the two existing workflow files from these two branches only, because each of their runs costs about 90 runner minutes and proves nothing here. They stay untouched everywhere else.
- **No real secrets.** Planted values are obviously fake. No fault reaches `src/`.
- These runs never count towards the stability targets.

## Controls

Run in this order, each after the one before has finished, because a new commit cancels a running one.

| # | Change | Expected `workspace` | Expected gate |
|---|---|---|---|
| 1 | Wrong formatting, type error, forbidden import, failing unit test, version outside the catalog and missing no-index tag, together | **Failure.** Exactly those six checks fail; the others still run | **Failure** |
| 2 | Peer conflict already in the lockfile | **Failure** at the peer check; the install passes. Tests may also fail, because React and React DOM no longer match | **Failure** |
| 3 | Outdated lockfile | **Failure** at the install; the later checks are skipped | **Failure** |
| 4 | Broken React build; broken Next.js build | **Failure** at both separate builds, the workspace build, the export check and the browser tests | **Failure** |
| 5 | One failing browser test whose error holds a fake cookie and token, and one skipped test | **Failure.** The published summary holds neither fake value. It was also meant to name both tests, but the reviewed version no longer publishes titles | **Failure** |
| 6 | A step that waits 3 minutes, with a job time limit of 2 minutes | Stopped by the limit; record which result GitHub reports | **Failure** |
| 7 | `workspace` job switched off, and a second expected job that does not exist | Skipped | **Failure**, with one job `skipped` and one `missing` |
| 8 | Faults removed; a 2-minute wait gives time to act; the run is **cancelled by hand** during it | Cancelled | **Failure** or cancelled, never success or skipped |
| 9 | The wait is removed in a new commit while the run of another commit is still waiting | Cancelled | Old run: never success or skipped |
| 10 | The new healthy run from control 9 finishes | Success | **Success** |
| 11 | Test files where no runner looks, and a package without a check script. Added after the review | **Failure** at the test setup check | **Failure** |
| 12 | The run is cancelled while the gate runs, after `workspace` succeeded | Success | Original rule: cancelled. **Revised:** success only with proof ([reason](phase-2-evidence.md#control-12-original-failure-and-revised-rule)) |
| 12b | A check fails, then the run is cancelled while the gate runs. Added with the revised rule | **Failure** | **Never success** |

Controls 9 and 10 ran last.

For 8 and 9, the conclusion of the gate check itself is read from GitHub. A missing, pending or cancelled gate is never recorded as a pass. If GitHub reports `skipped` or `success` there, the gate design has failed and part A goes back for correction.

**Expected cost:** about 15 to 20 runner minutes. A healthy run takes about one.

## Evidence

- A table in [Phase 2 evidence](phase-2-evidence.md): run and job links, and the conclusion of each job and step as GitHub reports it, including results that differ from the expectation.
- Copies of the logs and the published summary in the private evidence folder, because GitHub deletes artifacts after seven days.

## Afterwards

The pull request is closed without merging. Both control branches stay until the user approves deleting them.

## When

After the independent review and any corrections, so that the controls test the final commit. Before part A is merged.
