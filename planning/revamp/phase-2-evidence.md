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

Merged on 2026-12-19 as `36989a2`, with a merge commit and no CI exception. The files on `main` are identical to the reviewed commit `bcbe15d`, where all nine checks passed. The existing workflows, `src/`, the apps and the shared UI package are unchanged.

The first commit, `91edb21`, was corrected after an independent review. `bcbe15d` refuses packages without check scripts, hidden, skipped or focused tests, and an empty list of expected jobs. It also keeps test titles out of the published summary.

### Local controls (2026-12-19)

The workflow's commands ran in fresh `node:24.18.0-bookworm` containers. Clean code passed all 18 command steps. Nine copies with planted faults each failed at the intended step: outdated lockfile; peer conflict; versions outside the catalog and a vulnerable package; formatting, type error and failing unit test; forbidden import, indexable page and stray build files; conditional hook and broken React build; broken Next.js build and missing export; wrong Node version; failing and skipped browser test. The gate logic failed for `failure`, `cancelled`, `skipped`, empty, missing and unreadable input.

### Hosted runs

| # | Run | Event | Result | Counts as normal |
|---|---|---|---|---|
| 1 | [50446013363](https://github.com/cyrusmanatad/prm/actions/runs/50446013363) | #209, `91edb21`, attempt 1 | `workspace` success, `workspace-gate` success | Yes, 1 of 3 |
| 2 | [50449368667](https://github.com/cyrusmanatad/prm/actions/runs/50449368667) | #209, `bcbe15d`, attempt 1 | `workspace` success, `workspace-gate` success | Yes, 2 of 3 |
| 3 | [50465373200](https://github.com/cyrusmanatad/prm/actions/runs/50465373200) | Merge to `main`, `36989a2`, attempt 1 | `workspace` success, `workspace-gate` success | Yes, 3 of 3 |

Run 1: Node 24.18.0 and pnpm 11.29.1 confirmed inside the job, 214 packages downloaded and none reused, no peer issues, 6 manifests and 44 declarations checked, no known vulnerabilities. Tests: 27 script, 24 lint rule, 2 shared UI, 12 PRM, 2 web and 4 Chromium, none skipped. The React bundle is the same file as the local baseline (102.52 kB compressed).

Runs 2 and 3: every check passed again and no test was skipped, with 49 script tests instead of 27, because the corrections added tests.

### Time baseline without a cache

Seconds, from the step times GitHub reports. Runs 2 and 3 are measured between step starts, so small differences from run 1 are rounding.

| Part | Run 1 | Run 2 | Run 3 |
|---|---|---|---|
| Checkout, Node and pnpm setup | 6 | 8 | 8 |
| Dependency installation | 6 | 7 | 7 |
| Static checks: versions, peers, catalog, formatting, types, lint | 12 | 17 | 15 |
| Unit and component tests | 2 | 3 | 3 |
| Builds: React alone, Next.js alone, whole workspace | 7 | 10 | 8 |
| Chromium installation | 17 | 24 | 23 |
| Chromium tests, including their own build | 4 | 5 | 4 |
| Audit | 1 | 1 | 1 |
| **`workspace` job** | **59** | **77** | **73** |
| `workspace-gate` job | 2 | 5 | 3 |
| **Whole workflow, with waiting** | **66** | **87** | **82** |

With each job rounded up, a run uses 2 or 3 runner minutes. The existing workflows use about 90 for the same commit. Installing Chromium is the largest part.

### Hosted controls (2026-12-19)

**All 13 controls have a valid pass under the approved rules.** They ran on cyrusmanatad/prm#210, a draft between two temporary control branches, now closed without merging. They do not count as normal runs. Plan: [hosted controls](task-2-4-control-pr.md).

| # | Control | Commit | Run | Gate | Seconds |
|---|---|---|---|---|---|
| 1 | Combined static and test faults | `4897af50` | [50454811381](https://github.com/cyrusmanatad/prm/actions/runs/50454811381) | failure | 75 |
| 2 | Peer conflict in the lockfile | `408e4e9d` | [50454992515](https://github.com/cyrusmanatad/prm/actions/runs/50454992515) | failure | 83 |
| 3 | Outdated lockfile | `25cff631` | [50455170266](https://github.com/cyrusmanatad/prm/actions/runs/50455170266) | failure | 18 |
| 4 | Broken React and Next.js builds | `e022b891` | [50455241750](https://github.com/cyrusmanatad/prm/actions/runs/50455241750) | failure | 91 |
| 5 | Failing and skipped browser tests | `a7e1c476` | [50455432078](https://github.com/cyrusmanatad/prm/actions/runs/50455432078) | failure | 89 |
| 11 | Hidden tests and a missing script | `044cb48e` | [50455619441](https://github.com/cyrusmanatad/prm/actions/runs/50455619441) | failure | 77 |
| 6 | Job time limit | `9ec5ff32` | [50455781081](https://github.com/cyrusmanatad/prm/actions/runs/50455781081) | failure | 136 |
| 7 | Skipped job and missing job | `ded15ef9` | [50456018313](https://github.com/cyrusmanatad/prm/actions/runs/50456018313) | failure | 3 |
| 8 | Run cancelled by hand | `f6c59df1` | [50456063542](https://github.com/cyrusmanatad/prm/actions/runs/50456063542) | failure | 32 |
| 12b | Cancelled during the gate, after a failed check | `3ca6debf` | [50457532739](https://github.com/cyrusmanatad/prm/actions/runs/50457532739) | failure | 183 |
| 12, revised | Cancelled during the gate, after success | `83f06376` | [50457859256](https://github.com/cyrusmanatad/prm/actions/runs/50457859256) | success, proven | 180 |
| 9 | Run replaced by a new commit | `a0111ba9` | [50458174487](https://github.com/cyrusmanatad/prm/actions/runs/50458174487) | failure | 38 |
| 10 | Healthy run | `b083a199` | [50458209706](https://github.com/cyrusmanatad/prm/actions/runs/50458209706) | success | 88 |

- **Pass rule.** The verdict reads the result of each job and step, not only a red gate. The six earliest runs are invalid and not listed: GitHub had not started their jobs.
- **Control 5:** the published summary held none of the planted text.
- **Control 10** ran every step.
- **Cost:** 1,252 s of job time including the original control 12, about 41 minutes with each job rounded up.

#### Control 12: original failure and revised rule

**The original control 12 failed and is not relabelled:** commit `c595e143`, run [50456154543](https://github.com/cyrusmanatad/prm/actions/runs/50456154543), 159 s.

| | Rule |
|---|---|
| Original | After a cancel during the gate, the gate must be `cancelled` |
| Observed | The run was `cancelled`, but the gate finished with `success`. The `workspace` job had already succeeded |
| Revised, **Confirmed** by the user | The gate may report `success` only if every expected job succeeded in that run and commit, and its own log says so. The cancel must arrive while the gate runs |

On a normal cancel GitHub checks each running job's `if` again, and `always()` keeps the gate running. The aim is that the gate never reports success without real success, and the original rule was stricter than that. Control 12b was added to prove the aim: after a failed check, a cancel during the gate still gives `failure`.

### Open limits

| Limit | Needed before |
|---|---|
| A forced cancel was not tested in part A. [Tested later](task-2-4-required-check.md#forced-cancel): the gate then reports nothing | Making the gate a required check |
| Playwright prints the text of test errors in the job log, outside the sanitized summary | Any browser test that signs in |
| The pinned checkout and setup-node actions target Node 20, and GitHub runs them on Node 24 | Nothing now; update them as maintenance |

## Task 2.4, part B1: cyrusmanatad/prm#212

Merged on 2026-12-19 as `66c8e13`, with a merge commit. All 11 checks passed on the first attempt. New: the `links` job (10 s) and the `secrets` job (17 s), both required by the gate.

**Normal runs 4 to 7,** all successful on the first attempt: [#211](https://github.com/cyrusmanatad/prm/actions/runs/50468963270), [`main` at `ccc6d52`](https://github.com/cyrusmanatad/prm/actions/runs/50470349402), [#212](https://github.com/cyrusmanatad/prm/actions/runs/50473929532) and [`main` at `66c8e13`](https://github.com/cyrusmanatad/prm/actions/runs/50476729881). That is 7 of the 10 needed before the required check is proposed.

**Concurrency on `main`:** the frontend workflow was started by hand ([run](https://github.com/cyrusmanatad/prm/actions/runs/50476740134)) 7 s after its [run for the merge](https://github.com/cyrusmanatad/prm/actions/runs/50476729761). Both ran at the same time and passed. The backend workflow has the same rule and was not tested separately.

## Task 2.4, part B2: cyrusmanatad/prm#213

Merged on 2026-12-19 as `43a6d0c`, with a merge commit, at the reviewed commit `da39c62`.

### CI exception for cyrusmanatad/prm#213

**Confirmed by the user, for this pull request only.** `clean-setup (webkit-desktop)` reached its 900 s limit after test 80 of 84: 73 passed, 7 skipped and none failed before the cutoff ([run](https://github.com/cyrusmanatad/prm/actions/runs/50479717718)). `backend-gate` failed because of it, as designed. The job was not rerun and is not a pass: the last tests have no result. All other checks passed on the first attempt. No test, limit or gate was changed.

### Hosted path controls (2026-12-19)

**All 10 controls passed on the first attempt.** They ran on cyrusmanatad/prm#214 and cyrusmanatad/prm#215, drafts between temporary control branches, now closed without merging. They do not count as normal runs. Plan: [hosted path controls](task-2-4-path-controls.md).

| # | Change | Commit | Runs | Suites that ran | Gates |
|---|---|---|---|---|---|
| 1 | One document | `d8b3df6a` | [workspace](https://github.com/cyrusmanatad/prm/actions/runs/50480192612), [backend](https://github.com/cyrusmanatad/prm/actions/runs/50480192583), [frontend](https://github.com/cyrusmanatad/prm/actions/runs/50480192577) | Neither | success |
| 2 | Workspace file and lockfile | `9655a10e` | [workspace](https://github.com/cyrusmanatad/prm/actions/runs/50480306797), [backend](https://github.com/cyrusmanatad/prm/actions/runs/50480306712), [frontend](https://github.com/cyrusmanatad/prm/actions/runs/50480306736) | Workspace | success |
| 3 | Document and a file in `src/` | `015483c9` | [workspace](https://github.com/cyrusmanatad/prm/actions/runs/50480411207), [backend](https://github.com/cyrusmanatad/prm/actions/runs/50480411195), [frontend](https://github.com/cyrusmanatad/prm/actions/runs/50480411248) | Laravel and Vue | success |
| 4 | File moved from `src/` to `apps/` | `7dc0abe2` | [workspace](https://github.com/cyrusmanatad/prm/actions/runs/50480515240), [backend](https://github.com/cyrusmanatad/prm/actions/runs/50480515322), [frontend](https://github.com/cyrusmanatad/prm/actions/runs/50480515257) | Both | success |
| 5 | Script in `docs/` | `c4888d80` | [workspace](https://github.com/cyrusmanatad/prm/actions/runs/50480632276), [backend](https://github.com/cyrusmanatad/prm/actions/runs/50480632299), [frontend](https://github.com/cyrusmanatad/prm/actions/runs/50480632270) | Both | success |
| 6 | Classifier fails | `94c474c1` | [workspace](https://github.com/cyrusmanatad/prm/actions/runs/50480744083), [backend](https://github.com/cyrusmanatad/prm/actions/runs/50480744022), [frontend](https://github.com/cyrusmanatad/prm/actions/runs/50480743970) | Both | failure |
| 7 | Classifier gives an invalid answer | `9828512f` | [workspace](https://github.com/cyrusmanatad/prm/actions/runs/50480857268), [backend](https://github.com/cyrusmanatad/prm/actions/runs/50480857289), [frontend](https://github.com/cyrusmanatad/prm/actions/runs/50480857296) | Both | failure |
| 8 | Needed jobs switched off | `6d18825f` | [workspace](https://github.com/cyrusmanatad/prm/actions/runs/50480965757), [backend](https://github.com/cyrusmanatad/prm/actions/runs/50480965852), [frontend](https://github.com/cyrusmanatad/prm/actions/runs/50480965887) | Only `clean-setup` | failure |
| 9 | Workspace run cancelled by hand | `1fe08f10` | [workspace](https://github.com/cyrusmanatad/prm/actions/runs/50481071662), [backend](https://github.com/cyrusmanatad/prm/actions/runs/50481071652), [frontend](https://github.com/cyrusmanatad/prm/actions/runs/50481071680) | Neither | `workspace-gate` failure, others success |
| 10 | Two pull requests at once, first | `082bc804` | [workspace](https://github.com/cyrusmanatad/prm/actions/runs/50481223563), [backend](https://github.com/cyrusmanatad/prm/actions/runs/50481223594), [frontend](https://github.com/cyrusmanatad/prm/actions/runs/50481223555) | Neither | success |
| 10 | Two pull requests at once, second | `f9b85dc6` | [workspace](https://github.com/cyrusmanatad/prm/actions/runs/50481258454), [backend](https://github.com/cyrusmanatad/prm/actions/runs/50481258403), [frontend](https://github.com/cyrusmanatad/prm/actions/runs/50481258642) | Neither | success |

- **Pass rule.** The verdict reads every job, the gate logs and the classifier's answer in all three workflows.
- **Stand-ins.** The slow steps were one `echo`. The controls prove which jobs start and what the gates decide, not the suites themselves. A wait was added to `links` for controls 9 and 10.
- **Cost:** 953 s of job time, 110 minutes with each job rounded up.
- A forced cancel was [tested later](task-2-4-required-check.md#forced-cancel). Two close merges to `main` are still to be observed.

### Normal runs

Run 8 is [#213](https://github.com/cyrusmanatad/prm/actions/runs/50479717798), successful on the first attempt. Run 9 is the merge, [`main` at `43a6d0c`](https://github.com/cyrusmanatad/prm/actions/runs/50482559357), also successful on the first attempt. Run 10 is [`main` at `4eddb8a`](https://github.com/cyrusmanatad/prm/actions/runs/50486316304), the merge of cyrusmanatad/prm#216, successful on the first attempt. **All 10 normal runs are reached**; the [required-check proposal](task-2-4-required-check.md) follows.

From now on a pull request without workspace files skips the `workspace` job. Such a run is not counted, because it does not test the suite. Runs on `main` always run everything.

## Required check on `main` (2026-12-19)

The repository owner added `workspace-gate`, accepted only from GitHub Actions, to the ruleset `protect-push-to-main`. Read back afterwards: active on the default branch, the other rules unchanged, the up-to-date rule off. The bypass list is visible only to the owner.

**All four steps of the [test](task-2-4-required-check.md#test-after-the-change) passed** on cyrusmanatad/prm#219, now closed without merging. Only GitHub's merge status was read; no merge was attempted.

| Step | Commit | Run | `workspace-gate` | Merge status |
|---|---|---|---|---|
| Still running | `6320a40c` | [50492909878](https://github.com/cyrusmanatad/prm/actions/runs/50492909878) | Not reported yet | Blocked |
| After a normal cancel | `6320a40c` | same run | failure | Blocked |
| One broken link | `2066b175` | [50492989144](https://github.com/cyrusmanatad/prm/actions/runs/50492989144) | failure | Blocked |
| Link removed | `6ca698f7` | [50493048056](https://github.com/cyrusmanatad/prm/actions/runs/50493048056) | success | Allowed |

In steps 2 and 3 the other two gates had passed, so only `workspace-gate` blocked the merge.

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
| [#209, `91edb21`](https://github.com/cyrusmanatad/prm/actions/runs/50446013313) | Both WebKit jobs | Timeout, none failed before the cutoff |
| #209, `bcbe15d` | Both WebKit jobs | Passed |
| [`main` at `36989a2`](https://github.com/cyrusmanatad/prm/actions/runs/50465373175) | webkit-desktop | Timeout after test 80 of 84, none failed before the cutoff. The other four jobs passed; webkit-mobile took 14.2 minutes |
| [#211](https://github.com/cyrusmanatad/prm/actions/runs/50468963115) | webkit-mobile | Timeout. The other four jobs passed |
| [`main` at `ccc6d52`](https://github.com/cyrusmanatad/prm/actions/runs/50470349468) | Both WebKit jobs | Passed |
| [#212](https://github.com/cyrusmanatad/prm/actions/runs/50473929522) | Both WebKit jobs | Passed |
| [`main` at `66c8e13`](https://github.com/cyrusmanatad/prm/actions/runs/50476729787) | webkit-mobile | Timeout, with the same files as #212. The other four jobs passed |
| [#213](https://github.com/cyrusmanatad/prm/actions/runs/50479717718) | webkit-desktop | Timeout after test 80 of 84, none failed before the cutoff. The other four jobs passed |
| [`main` at `43a6d0c`](https://github.com/cyrusmanatad/prm/actions/runs/50482559338) | webkit-mobile | Timeout after test 82 of 84, none failed before the cutoff. The other four jobs passed, and `backend-gate` failed as designed |
| [`main` at `4eddb8a`](https://github.com/cyrusmanatad/prm/actions/runs/50486316296) | Both WebKit jobs | Timeout, after test 82 (mobile) and 80 (desktop) of 84, none failed before the cutoff. Only Markdown changed since `43a6d0c`. The other three jobs passed, and `backend-gate` failed as designed |
| [`main` at `5d1ab9c`](https://github.com/cyrusmanatad/prm/actions/runs/50491980004) | Both WebKit jobs | Passed, 12.0 minutes of tests each. Only Markdown changed since `4eddb8a`. Every job and `backend-gate` passed |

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
