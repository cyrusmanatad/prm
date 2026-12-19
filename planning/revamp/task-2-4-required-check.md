# Task 2.4: make `workspace-gate` a required check

Updated: 2026-12-19. Status: **Done.** The repository owner applied it on 2026-12-19, and the [test passed](phase-2-evidence.md#required-check-on-main-2026-12-19).

## Rule

Require one check, `workspace-gate`, before a pull request can merge into `main`.

Before, a red check was only a warning and GitHub still allowed the merge. With this rule, GitHub blocks it.

| Check | Required now? | Reason |
|---|---|---|
| `workspace-gate` | **Yes** | Stable, and it covers the workspace suite, the link check, the secret scan and the path classification |
| `backend-gate` | No | WebKit timeouts would block merges that did nothing wrong. Decide again after part C |
| `frontend-gate` | No | Stable so far, but not counted against the stability rule. Decide together with `backend-gate` |
| `workspace`, `links`, `secrets`, `changes / classify` | No | `workspace-gate` already needs them. GitHub also accepts a skipped job, so requiring them directly proves less |

## Readiness

| Criterion | State |
|---|---|
| 10 normal runs | **Met.** Number 10 is [`main` at `4eddb8a`](https://github.com/cyrusmanatad/prm/actions/runs/50486316304) |
| Negative controls pass | **Met.** [13 in part A](phase-2-evidence.md#hosted-controls-2026-12-19) and [10 in part B2](phase-2-evidence.md#hosted-path-controls-2026-12-19) |
| No unexplained failure of the workspace suite | **Met** in the 10 counted runs |
| Forced cancel understood | **Met.** See below |

## Forced cancel

A normal cancel keeps the gate running, because it uses `if: always()`. GitHub also has a [forced cancel](https://docs.github.com/en/rest/actions/workflow-runs#force-cancel-a-workflow-run), which ignores `always()`. If GitHub then marked the gate as `skipped`, a required check [would accept it](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/collaborating-on-repositories-with-code-quality-features/troubleshooting-required-status-checks).

**Control 11 passed (2026-12-19).** On cyrusmanatad/prm#217, a draft between temporary control branches, [the workspace run](https://github.com/cyrusmanatad/prm/actions/runs/50491028741) of commit `f09e5512` was cancelled by force while `links` waited. **GitHub reported no `workspace-gate` check at all.** A required check that never reports stays pending, so the merge stays blocked until a new run passes.

Not tested: a forced cancel during the few seconds in which the gate itself runs. By then every other job has finished.

## Ruleset before the change

Read on 2026-12-19. The repository is public, and its ruleset `protect-push-to-main` is active on the default branch.

- It requires a pull request, with 0 approvals, and blocks deletion and force-pushes.
- It requires no status check.
- Only one job in the workflows is called `workspace-gate`, so the name is unambiguous.
- The account used for this work cannot bypass it and has no admin access. It cannot see who else can bypass it.

If the repository becomes private again, check first that the owner's GitHub plan still enforces rulesets there. This was not confirmed.

## Steps for the repository owner

Kept for reference. Labels on GitHub can differ slightly.

1. Open the repository on GitHub, then **Settings → Rules → Rulesets**.
2. Open `protect-push-to-main`.
3. Read **Bypass list**. Anyone listed can merge without the check. An empty list is the strictest. Decide whether each entry is wanted.
4. Leave the target as the default branch, the enforcement as **Active**, and the existing rules as they are.
5. Select **Require status checks to pass**.
6. Under **Add checks**, enter `workspace-gate` and choose **GitHub Actions** as its source, not "any source". GitHub offers only checks that passed in the last seven days.
7. Clear **Require branches to be up to date before merging**. It can be on by default.
8. Add no other check.
9. Select **Save changes**.

**To undo:** clear **Require status checks to pass** and save.

## Test after the change

One harmless documentation pull request, with the user's approval. Nobody uses a bypass during the test.

| Step | `workspace-gate` | Merging must be |
|---|---|---|
| 1 | Still running | Blocked |
| 2 | After a normal cancel | Blocked |
| 3 | Failed, because a commit adds one broken link | Blocked |
| 4 | Passed, after a commit removes that link | Allowed |

Then read the ruleset again and record the result in [Phase 2 evidence](phase-2-evidence.md).

## What changes in daily work

- A documentation pull request waits about a minute for the gate, even when it is urgent.
- A pull request opened before the workflow existed must merge `main` first. None is open now.
- A commit message that tells GitHub to skip CI leaves the check pending, so the pull request stays blocked until a new commit.
- If GitHub Actions is down, nothing can merge. The owner can undo the rule for that time.

**Why branches need not be up to date:** otherwise every merge would force new runs in all other open pull requests. The full run on `main` finds conflicts between merged changes, but only after the merge. Decide again when several people merge at the same time.

## What it does not protect against

- **A pull request that weakens the check itself.** The workflow comes from the pull request, so a change under `.github/` or `scripts/` could make the gate pass. Those changes still need a careful review.
- **Failures in the Laravel, Vue or browser suites.** `workspace-gate` does not cover them. A red `backend-gate` still needs the user's decision before each merge.

## Outside review

ChatGPT reviewed a summary of this proposal on 2026-12-19, not the repository. It found nothing blocking, accepts the untested moment as a documented limit, agrees with leaving the up-to-date rule off, and asked for the failed-gate test above.

## Decision

**Confirmed (2026-12-19):** the owner requires `workspace-gate` only. `backend-gate` and `frontend-gate` are decided after part C.
