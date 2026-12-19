# Phase 2 evidence

Updated: 2026-12-19. Results for the workspace tasks. Task status: [status](status.md).

## CI exception for cyrusmanatad/prm#206

**Confirmed (2026-12-19):** #206 (task 2.2, tested head `e397d0d`) was merged as `63fa07e` with one failed check, `clean-setup (webkit-desktop)`. The user approved this exception for #206 only. It is not a general rule for bypassing CI.

The other six checks passed. The WebKit desktop job ran twice on the same commit:

| Attempt | Job | Result |
|---|---|---|
| 1 | [155592876619](https://github.com/cyrusmanatad/prm/actions/runs/50427591997/job/155592876619) | **Genuine test failure.** 76 passed, 7 skipped, 1 failed: `administration.spec.ts:162`. After opening the account menu, "Sign out" did not appear within 15 s |
| 2 | [155602106558](https://github.com/cyrusmanatad/prm/actions/runs/50427591997/job/155602106558) | **Timeout** at 900 s, after test 79 of 84. 72 passed and none failed before the cutoff |

**Coverage is incomplete.** The timeout is not a pass: the last tests have no result on that attempt. #206 does not change `src/`, Compose or CI.

## Task 2.3 merge, cyrusmanatad/prm#207

Merged on 2026-12-19 as `993d961`, with a merge commit and no CI exception. The shared foundation (`73f77e6`) and both app commits (`2e7fd5b`, `45ea684`) are in the history of `main`, and the workspace files match the validated commit `28f4a31`.

All seven checks passed on the first attempt ([run](https://github.com/cyrusmanatad/prm/actions/runs/50435868327)), with no failure, timeout or cancelled job:

| Browser job | Passed | Skipped | Test time |
|---|---|---|---|
| desktop | 77 | 7 | 13.1 min |
| mobile | 78 | 6 | 13.2 min |
| webkit-desktop | 77 | 7 | 14.1 min |
| webkit-mobile | 78 | 6 | 13.7 min |

These checks cover the Laravel and Vue application only, not the new apps.

## Task 2.4, part A: cyrusmanatad/prm#209

Commit `91edb21` on `993d961`. Open, not merged. The existing workflows, `src/`, the apps and the shared packages are unchanged.

### Local controls (2026-12-19)

The workflow's commands ran in fresh `node:24.18.0-bookworm` containers. Clean code passed all 18 command steps. Nine copies with planted faults each failed at the intended step: outdated lockfile; peer conflict; versions outside the catalog and a vulnerable package; formatting, type error and failing unit test; forbidden import, indexable page and stray build files; conditional hook and broken React build; broken Next.js build and missing export; wrong Node version; failing and skipped browser test. The gate logic failed for `failure`, `cancelled`, `skipped`, empty, missing and unreadable input.

### Hosted runs

| # | Run | Event | Result | Counts as normal |
|---|---|---|---|---|
| 1 | [50446013363](https://github.com/cyrusmanatad/prm/actions/runs/50446013363) | #209, `91edb21`, attempt 1 | `workspace` success, `workspace-gate` success | Yes, 1 of 3 |

Run 1: Node 24.18.0 and pnpm 11.29.1 confirmed inside the job, 214 packages downloaded and none reused, no peer issues, 6 manifests and 44 declarations checked, no known vulnerabilities. Tests: 27 script, 24 lint rule, 2 shared UI, 12 PRM, 2 web and 4 Chromium, none skipped. The React bundle is the same file as the local baseline (102.52 kB compressed).

### Time baseline without a cache

Run 1, image `ubuntu-24.04` 20261129.29.1. GitHub reports whole seconds per step. The processor and memory were not recorded, because the summary is kept only after a failure.

| Part | Seconds |
|---|---|
| Checkout, Node and pnpm setup | 6 |
| Dependency installation | 6 |
| Static checks: versions, peers, catalog, formatting, types, lint | 12 |
| Unit and component tests | 2 |
| Builds: React alone 1, Next.js alone 4, whole workspace 2 | 7 |
| Chromium installation | 17 |
| Chromium tests, including their own build | 4 |
| Audit | 1 |
| **`workspace` job** | **59** |
| `workspace-gate` job | 2 |
| **Whole workflow, with waiting** | **66** |

That is about 1 runner minute of use, or 2 if each job is rounded up. The existing workflows use about 90 for the same commit. One run is not yet a baseline for decisions about caching.

## WebKit instability

It also occurs on `main`. **The root cause is not confirmed.**

| Run | Job | Result |
|---|---|---|
| [#205, attempt 1](https://github.com/cyrusmanatad/prm/actions/runs/50425866600/attempts/1) | webkit-mobile | 1 failed (`crm.spec.ts:14`, contacts and reminders), then timeout at 900 s |
| #205, attempt 1 | webkit-desktop | Timeout, none failed before the cutoff |
| [#205, attempt 2](https://github.com/cyrusmanatad/prm/actions/runs/50425866600/attempts/2) | webkit-mobile | Passed: 78 passed, 6 skipped |
| #205, attempt 2 | webkit-desktop | Timeout after test 80 of 84, none failed before the cutoff |
| #206, attempt 1 | webkit-mobile | Passed: 78 passed, 6 skipped |
| [`main` at `6469656`](https://github.com/cyrusmanatad/prm/actions/runs/50429818938) | webkit-desktop | Timeout after test 80 of 84, none failed before the cutoff |
| `main` at `6469656` | webkit-mobile | Passed: 78 passed, 6 skipped |
| [`main` at `fa8cb28`](https://github.com/cyrusmanatad/prm/actions/runs/50434176707) | Both WebKit jobs | Passed, in 14.3 and 14.7 minutes |
| [`main` at `23b66c4`](https://github.com/cyrusmanatad/prm/actions/runs/50436531861) | webkit-mobile | **Genuine test failure.** 77 passed, 6 skipped, 1 failed: `brand-lead-visibility.spec.ts:42` reached its own 3-minute limit. In the four #207 jobs it took 35 to 42 s |
| [`main` at `993d961`](https://github.com/cyrusmanatad/prm/actions/runs/50439291711) | webkit-mobile | Timeout after test 82 of 84, none failed before the cutoff. The other four jobs passed |

Runs that finish take 12.0 to 14.7 minutes of the 15 allowed. All three failed tests passed in another run of the same commit or the same application code. GitHub keeps the raw logs for seven days; private copies are kept outside the repository.

### Investigation item for task 2.4

Find the cause before changing anything. Keep these four apart:

1. Genuine application failures.
2. Browser test synchronization problems.
3. Runner resource limits.
4. Infrastructure and execution timeouts.

Do not weaken assertions, skip tests or raise timeouts without evidence. The job log shows only that the browser step failed or timed out; the test results are in `browser.log` in the job's evidence artifact.

## Task 2.3: initial size baselines

Measured on 2026-12-19 from production builds of the local integrated commit `28f4a31` (Node 24.18.0, pnpm 11.29.1). Both apps contain only a placeholder.

| App | JavaScript | Compressed (gzip) | Measured as |
|---|---|---|---|
| `apps/prm` | 320.80 kB | **102.52 kB** | The single file reported by `vite build`. Two builds gave the same file name |
| `apps/web` | Not recorded | **175.9 kB** | Sum of the 6 scripts that `out/index.html` references, each compressed separately. A browser may load fewer |

The two methods differ, so compare each app only with its own baseline. The PRM budget is in [C8](architecture.md#c8-forms-tables-errors-performance).
