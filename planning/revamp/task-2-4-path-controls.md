# Task 2.4, part B2: hosted path controls

Updated: 2026-12-19. Status: **Proposal**. Nothing is created or pushed until the user approves it.

## Purpose

Local tests prove the rules and the gate logic. Only GitHub can show that a skipped, failed or cancelled classification reaches the jobs and `workspace-gate` as designed.

## Isolation

The same rules as for the [part A controls](task-2-4-control-pr.md#isolation): two temporary branches, a draft pull request between them that never targets `main`, the checked control tool, and no real secrets.

**Cheap stand-ins.** On these two branches only, the steps of `backend`, `clean-setup`, `components` and `workspace` are replaced by one `echo`. Their names, `needs` and `if` lines stay exactly as in B2, and the control tool compares them. The controls test whether a job starts, not what it does.

## Controls

| # | Change | Expected suites | Expected gate |
|---|---|---|---|
| 1 | One document in `planning/` | Both skipped; links and secrets run | **Success** |
| 2 | One file in `apps/` and the lockfile | Workspace only | **Success** |
| 3 | One document and one file in `src/` | Laravel and Vue only | **Success** |
| 4 | A file moved from `src/` to `apps/`, and a file without a rule | Both | **Success** |
| 5 | The classifier fails | Both run | **Failure** |
| 6 | Only a document, but `workspace` is switched off and the classifier says it is needed | Workspace skipped | **Failure** |
| 7 | Only a document; the run is cancelled by hand while `links` waits | Skipped or cancelled | **Never success** |
| 8 | A second draft pull request gets a commit while a run of the first is active | Both runs finish | **Success** in both |

Already proven and not repeated: a new commit replaces the older run of the same pull request (part A, control 9), and a manual run on `main` does not affect a running one (after B1). Two close merges are confirmed with the next real ones.

The pull request for B2 itself changes `.github/`, so it runs every real suite.

**Expected cost:** 9 runs with 6 to 13 short jobs each. GitHub rounds each job up to a minute, so about 60 to 110 minutes, similar to one full run of the older suites.

## Afterwards

Record the results in [Phase 2 evidence](phase-2-evidence.md), close the pull requests without merging, and ask before deleting the branches.
