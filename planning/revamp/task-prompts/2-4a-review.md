# Task 2.4, part A: independent review

Agent: Codex, read-only. Subject: cyrusmanatad/prm#209, branch `revamp/2-workspace-ci`, commit `91edb2117775331eb538b68432103b29c2b9fa26`, base `993d961`.

## Rules

- **Change nothing.** Do not edit files, commit, push, comment, merge or fix what you find. Report only.
- First confirm that `git rev-parse HEAD` is the commit above and that `git status --short` is empty. If not, stop and report.
- Do not read environment files, credentials or anything outside this repository.
- Form your own view. Earlier validation claims, including those in the pull request, are claims to test, not facts.
- You have no network. Say what you could not verify because of that.

## Read

`git diff 993d961 HEAD` (six files), then `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `scripts/`, `packages/eslint-config/`, `apps/*/package.json`, `apps/prm/playwright.config.ts`, and the two existing workflows for comparison.

## Intended behaviour

- The `workspace` job checks the whole pnpm workspace without any cache. After the install, every check runs even if an earlier one failed.
- `workspace-gate` always reports, and succeeds only if every expected job succeeded. It may become a required check later. GitHub accepts `success`, `skipped` and `neutral` for a required check, so the gate must never be skipped.
- The existing Laravel and Vue workflows stay as they are. Path filters, caching and WebKit problems are separate tasks and not part of this review.
- The repository and its CI artifacts and logs are public.

## Questions

1. **Workflow correctness:** triggers, expressions, shell behaviour, step conditions, time limits, concurrency groups. Can a later step run on a wrong or missing earlier result, or hide a failure?
2. **Supply chain:** are all actions pinned to full commit SHAs? What else is downloaded at run time (Node, pnpm, browsers, system packages), and is each one pinned or verified?
3. **Permissions and secrets:** is the access minimal, also for pull requests from forks? Could code from a pull request reach anything valuable?
4. **Reproducibility:** can the Node, pnpm or dependency versions differ from the pins without a failure?
5. **Failure propagation:** for each check, would a real failure turn the job red? Look for commands that can exit 0 on failure.
6. **Gate:** what happens for failure, cancellation, time limit, skip, missing job, renamed job and malformed input? Can it report success or be skipped when it should not?
7. **Cancellation:** what happens on a manual cancel and when a new commit replaces a run, including while the gate itself runs?
8. **Skipped tests:** can a unit, lint-rule, script or browser test be skipped, filtered or never discovered without a failure?
9. **Coverage gaps:** which breakage in `apps/`, `packages/`, `scripts/` or the root files would pass?
10. **Duplication and cost:** which repeated work proves nothing new? Do not propose caching.
11. **Public diagnostics:** can the summary, its file or the job log expose sensitive data, now or when tests use signed-in sessions?

You may run checks that write nothing, for example `node --test 'scripts/*.test.mjs'`. If one needs to write, reason from the code and say so. In your sandbox `node --test <file>` may count a whole file as one test; `node <file>` shows the real number.

## Report

1. **Verdict:** ready to merge, ready with changes, or not ready.
2. **Findings,** most serious first. For each: severity (blocker, important, minor), file and line, a concrete situation in which it goes wrong, and the smallest fix in words.
3. **Answers** to the eleven questions, one or two sentences each, including "no problem found".
4. **Not verified,** and why.

Mark what you confirmed and what you suspect. Do not pad the list with style preferences. Then stop.
