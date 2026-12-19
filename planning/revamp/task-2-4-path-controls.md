# Task 2.4, part B2: hosted path controls

Updated: 2026-12-19. Status: **Done.** Approved by the user and run on 2026-12-19; [all 10 passed](phase-2-evidence.md#hosted-path-controls-2026-12-19).

## Purpose

Local tests prove the rules and the gate logic. Only GitHub can show that a skipped, failed or cancelled classification reaches the jobs and `workspace-gate` as designed.

## Isolation

The same rules as for the [part A controls](task-2-4-control-pr.md#isolation): temporary branches (two, plus one for control 10), draft pull requests between them that never target `main`, the checked control tool, and no real secrets.

**Cheap stand-ins.** On these branches only, the steps of `backend`, `clean-setup`, `components` and `workspace` are replaced by one `echo`, and `clean-setup` runs for one browser instead of four. Their names, `needs` and `if` lines, the classifier and the gates stay exactly as in B2, and the control tool compares them. The controls test whether a job starts, not what it does.

## Controls

Each workflow has its own gate: `workspace-gate`, `backend-gate` and `frontend-gate`.

| # | Change | Expected suites | Expected gates |
|---|---|---|---|
| 1 | One document in `planning/` | Both skipped; links and secrets run | All **success** |
| 2 | One file in `apps/` and the lockfile | Workspace only | All **success** |
| 3 | One document and one file in `src/` | Laravel and Vue only | All **success** |
| 4 | A file moved from `src/` to `apps/` | Both | All **success** |
| 5 | Only a script in `docs/` | Both | All **success** |
| 6 | The classifier fails | Both | All **failure** |
| 7 | The classifier succeeds but answers neither `true` nor `false` | Both | All **failure** |
| 8 | A file in `src/` and one in `apps/`, with `workspace`, `backend` and `components` switched off | Only `clean-setup` runs | All **failure** |
| 9 | Only a document; the workspace run is cancelled by hand while `links` waits | Skipped or cancelled | `workspace-gate` **never success** |
| 10 | A second draft pull request gets a commit while a run of the first is active | Both runs finish | All **success** in both |

Controls 5, 7 and 8 include cases that an outside review asked for.

Already proven and not repeated: a new commit replaces the older run of the same pull request (part A, control 9), and a manual run on `main` does not affect a running one (after B1). Two close merges are confirmed with the next real ones.

The pull request for B2 itself changes `.github/`, so it runs every real suite, without stand-ins.

**Expected cost:** 11 commits or pull requests with 8 to 12 short jobs each. GitHub rounds each job up to a minute, so about 110 minutes, slightly more than one full run of the older suites.

## Afterwards

Record the results in [Phase 2 evidence](phase-2-evidence.md), close the pull requests without merging, and ask before deleting the branches.
