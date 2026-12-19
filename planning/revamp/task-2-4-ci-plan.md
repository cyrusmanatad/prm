# Task 2.4: workspace CI

Updated: 2026-12-19. Status: **design approved; part A done** (cyrusmanatad/prm#209, `36989a2`). Parts B and C need their own authorization.

## Goal

Every pull request that can affect the new workspace is checked automatically, and the Laravel and Vue application keeps all the coverage it has today.

## Decisions (Confirmed, 2026-12-19)

| Topic | Decision |
|---|---|
| Part A, workspace CI | Approved. No dependency or build cache at first |
| Affected-only runs | Deferred. CI checks the whole workspace until measured times justify the extra complexity |
| Part B, path filters | Approved with safeguards, only after part A is stable |
| Part C, WebKit | Approved as an independent investigation |
| Moving from part A to part B | See [stability criteria](#stability-criteria). Ten runs in a row are not needed |
| Runs on `main` | Part B updates the two existing workflows so that no `main` run is replaced |
| Broken documentation links | The ten existing ones become exact, reviewed exceptions |
| Browser traces | Never in public artifacts. See [diagnostic evidence](#diagnostic-evidence) |
| Required check | The new workspace gate can become required without waiting for WebKit. The policy for the existing checks does not change |
| Repository protection settings | No change without the user's explicit approval |

## Sequence

1. Merge cyrusmanatad/prm#208. Done: `23b66c4`.
2. Review the CI of cyrusmanatad/prm#207 and get merge approval. Use a merge commit.
3. Implement and validate part A. Done: [results](phase-2-evidence.md#task-24-part-a-cyrusmanatadprm209).
4. Measure run times without a cache. Done: [three runs](phase-2-evidence.md#time-baseline-without-a-cache).
5. Implement and validate part B.
6. Propose making the workspace gate required. The repository owner applies it.
7. Investigate WebKit independently (part C). It may run at any time and blocks nothing above.
8. Consider caching, only with the measurements from step 4.

## Stability criteria

| Before part B | Before proposing the required check |
|---|---|
| All applicable negative controls pass | Positive and negative path classification controls pass |
| At least 3 successful normal runs in GitHub Actions | At least 10 successful normal runs in total, counting the first 3 |
| A cold install and both production builds succeed. Part A has no cache, so every run is cold | Intended skips pass and unexpected skips fail |
| Failed and cancelled jobs are detected | Failed, cancelled and missing expected jobs are detected |
| No unexplained failure is open | No unexplained failure is open |

A **normal run** comes from real development: a pull request commit or a merge to `main`. Reruns, the temporary control pull requests and runs started only to raise the count do not count. Keep a short list of the counted runs with their step times; it is also the baseline without a cache.

## Part A: workspace CI

A new workflow, `workspace.yml`, with two jobs. The existing workflows do not change.

| Job | Purpose |
|---|---|
| `workspace` | All checks below, on `ubuntu-24.04`. Proposed limit: 15 minutes |
| `workspace-gate` | Always reports one result. See [the gate](#the-workspace-gate) |

One job for all checks is simpler than several at this size: the 13 uncached Turbo tasks take 22 s on the development computer. Hosted time is unknown until the first run.

| Step in `workspace` | Command or rule |
|---|---|
| Node and pnpm | `actions/setup-node` with exactly 24.18.0, then Corepack, which checks the pnpm 11.29.1 hash in `packageManager`. Fail if `node -v` inside a pnpm script or `pnpm -v` differs |
| Install | `pnpm install --frozen-lockfile` |
| Peer dependencies | `pnpm peers check`, as its own step |
| Catalog | `pnpm check:workspace` |
| Formatting | `pnpm format:check` |
| Types, lint with import boundaries, unit and component tests | `turbo run typecheck lint test --force` |
| Builds | `@weavdash/prm` and `@weavdash/web` in separate steps, so each is proven alone |
| Static export | A small script in `scripts/`: `index.html` and `404.html` exist, with the heading, the shared button and the no-index tag |
| Browser | Install only Chromium, then `test:browser` for the PRM. Every test must run; none may be skipped |
| Clean tree | Fail if the build changed or created files that Git does not ignore, for example a generated `AGENTS.md` |
| Audit | `pnpm audit:check`, last, so that a new advisory does not hide other results |

### Security

- `permissions: contents: read` only, and `persist-credentials: false` at checkout.
- No repository secrets, deployment credentials or environments. Never `pull_request_target`.
- Actions are pinned to reviewed full commit SHAs, reusing the ones already in this repository.
- On failure only: upload a sanitized summary for 7 days, under the rules in [diagnostic evidence](#diagnostic-evidence). No Playwright trace, screenshot or HTML report.

### Why peer dependencies need their own step

Negative control, run on 2026-12-19 with pnpm 11.29.1 in a throwaway copy of `28f4a31`. The catalog version of React was changed to 18.3.1, while React DOM 19.3.1 needs React 19:

| Command | Strict peers | Exit | Meaning |
|---|---|---|---|
| `pnpm install --no-frozen-lockfile` | On | 1 (`ERR_PNPM_PEER_DEP_ISSUES`) | A bad lockfile cannot be created in strict mode |
| `pnpm install --no-frozen-lockfile` | Off | 0 | Creates the bad lockfile for the test |
| `pnpm install --frozen-lockfile` | On | **0** | **Misses the conflict** already in the lockfile |
| `pnpm peers check` | On | 1 | Finds it |

Without the change, `pnpm peers check` exits 0. Limit: pnpm does not check the peers of linked workspace packages, so a wrong `react` range in `packages/ui` is not reported. The catalog check covers that case, because it refuses versions outside the catalog.

### Acceptance

Temporary pull requests, never merged, show that each of these turns `workspace-gate` red: type error, lint error, forbidden import, version outside the catalog, formatting, failing unit test, failing browser test, missing `404.html`, peer conflict and outdated lockfile. Each failure must come from the expected step. Several can share one run where they hit different steps.

The [stability criteria](#stability-criteria) decide when part B may start.

## The workspace gate

`workspace-gate` is the only check proposed as required. It covers only the new workspace workflow, so WebKit cannot block it.

**How it decides.** It lists the jobs it expects, and it reads each job's result and the classification from part B:

| Situation | Gate |
|---|---|
| Every job that had to run succeeded | Pass |
| A job was skipped, and the classification says it may be | Pass, and the summary names the skip |
| A job was skipped, but had to run | **Fail** |
| A job failed, timed out or was cancelled | **Fail** |
| The classification failed or gave no valid answer | **Fail** |
| An expected job is missing from the workflow | **Fail** |

**GitHub rules behind this design** ([required checks](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/collaborating-on-repositories-with-code-quality-features/troubleshooting-required-status-checks), [contexts](https://docs.github.com/en/actions/reference/workflows-and-actions/contexts)):

- A required check accepts `success`, `skipped` and `neutral`. **A skipped gate would therefore pass.** So the gate runs with `if: always()`. GitHub usually suggests `!cancelled()`, but that would skip the gate when a run is cancelled. The gate has no checkout and a short time limit, so it cannot hang.
- A workflow skipped by a path filter leaves its required check pending for ever. So `workspace.yml` has no `paths` filter; only jobs are skipped.
- A job result is `success`, `failure`, `cancelled` or `skipped`, and the gate accepts nothing else.

**Acceptance:** show each row of the table once with a temporary change, including a manually cancelled run.

## Required-check enforcement (step 6, a later proposal)

Checked on 2026-12-19, read-only. Nothing was changed.

- `main` already has an active ruleset. It requires pull requests and blocks deletion and force-pushes. It requires no status checks.
- Rulesets support required status checks, and can accept a check only from a chosen app.
- The GitHub account used for this work has no admin access, so the **repository owner** must make the change. That account also cannot see whether the ruleset has bypass rules.

**Steps for the repository owner, to use only after the criteria are met and the change is approved:**

1. Open the repository on GitHub, then **Settings → Rules → Rulesets**.
2. Open the ruleset `protect-push-to-main`.
3. Read **Bypass list**. An account listed there can merge without the check. Decide whether each entry is wanted.
4. Leave the target as the default branch and the enforcement as **Active**. Keep the three existing rules.
5. Select **Require status checks to pass**.
6. Under **Add checks**, enter `workspace-gate` and choose **GitHub Actions** as its source, not "any source".
7. Leave **Require branches to be up to date before merging** off.
8. Add no other check. The existing suites keep their current policy.
9. Select **Save changes**.
10. Test with one harmless pull request: merging must be blocked while the check is pending and after a cancelled run, and allowed after it passes.

To undo: clear **Require status checks to pass** and save. Labels on GitHub can change; confirm them when the proposal is made.

**Why branches need not be up to date:** every merge would otherwise force new runs of the slow existing suites in other pull requests. The full run on `main` finds conflicts between merged changes.

**Missing or cancelled gate:** a required check that never reports stays pending and blocks the merge. A cancelled gate is not `success`, `skipped` or `neutral`, so it blocks too. Step 10 proves both.

Open pull requests without the workflow must first merge `main`.

## Part B: path filters

**Two pull requests (Confirmed, 2026-12-19):**

| Part | Contents | Status |
|---|---|---|
| B1 | Concurrency, the `secrets` job, and the `links` job with its exceptions. Every job runs for every change | Done: merged in cyrusmanatad/prm#212 (`66c8e13`) |
| B2 | Path classification, skipped jobs and the matching gate rules | Done: merged in cyrusmanatad/prm#213 (`43a6d0c`). [Results](phase-2-evidence.md#task-24-part-b2-cyrusmanatadprm213) |

**Rules added for B2 (Confirmed, 2026-12-19):**

- Only Markdown counts as documentation. `planning/` also holds scripts, JSON and logs; those get every check.
- The `links` job always runs. Deleting or renaming any file can break a link, even when no Markdown changed, and the check takes about a second.
- A missing base commit or an incomplete list of changed files counts as a failed classification.

**Before:** part A is stable. The workflows always start, and a first `changes` job decides which other jobs run.

| Change | Documentation check | Workspace checks | Laravel, Vue and clean setup |
|---|---|---|---|
| Only documentation: Markdown outside `src/`, `apps/`, `packages/`, `scripts/` and `.github/` | Yes | No | No |
| `apps/**`, `packages/**`, `scripts/**`, root manifest, catalog, lockfile, Turbo or formatting configuration | Yes | Yes, complete | No |
| `src/**`, Compose files | Yes | No | Yes, complete |
| `.github/**`, the classifier, a symbolic link, or **any path without a rule**, such as `.gitignore` | Yes | Yes | Yes |
| `main` and manual runs | Yes | Yes | Yes |

- **The secret scan always runs.** It becomes a small job of its own in `workspace.yml` and counts in the gate. The existing step in `backend` also stays.
- **Mixed changes** run the checks of every row they touch. One source file is enough to stop a change from counting as documentation only.
- **Markdown inside `apps/`, `packages/` or `src/`** counts as source.
- **Renames** count as a deletion and an addition, so both paths are classified.
- **If classification fails,** the existing jobs run in full and the gate fails. A job is skipped only for the exact answer `false`.
- **How changes are read:** GitHub checks out the merge commit of the pull request, and Git compares it with its first parent. There is no list from an API that could be cut off. The script refuses a checkout that is not that merge commit, and an empty list.
- **Gates for the older workflows (Confirmed, 2026-12-19):** `backend-gate` and `frontend-gate` fail when a job failed, or was skipped although the answer says it is needed. They cannot see a wrong rule, and they are not required checks. All three gates have the same script, and a test compares them and refuses a job that is missing from its gate.
- **One classifier:** `.github/workflows/changes.yml` runs `scripts/classify-changes.mjs`, and all three workflows call it.

**Documentation check.** There is none today. Part B adds a small script without dependencies that checks relative links and heading anchors. A trial over 216 Markdown files found ten broken links. All point to `mockup/v2/`, a design mockup that was never committed. Each becomes one exception with its exact source, its exact target and that reason:

| Source in `planning/shared/` | Targets in `../../mockup/v2/` |
|---|---|
| `appearance-preference-handoff.md` | `Main.dc.html`, `Partner.dc.html` |
| `brand-partner-detail-mockup-handoff.md` | `Main.dc.html`, `Partner.dc.html`, `README.md` |
| `portal-header-alignment-handoff.md` | `Main.dc.html`, `Partner.dc.html` |
| `portal-navigation-home-handoff.md` | `Main.dc.html`, `Partner.dc.html`, `README.md` |

The check also found five links in `planning/m3a/ui-alignment.md` to a folder outside the repository. They are now plain file names, not exceptions.

- No wildcards, folders or whole files. An entry without a reason is an error.
- An entry is **obsolete** when its link is gone or its target exists. That fails the check until the entry is removed.
- The handoff documents themselves are not edited in task 2.4.
- **Controls:** a good link and a good anchor pass; a new broken link, a broken anchor, a new broken link in a file that has an exception, an obsolete exception and a wildcard entry all fail.

**Runs on `main`.** The existing workflows say that runs on `main` are never cancelled. That is true only for a run in progress. GitHub keeps one waiting run per group and cancels an older waiting one. On 2026-12-19 the run for cyrusmanatad/prm#206 (`63fa07e`) was cancelled this way, before any job started, when #208 was merged. Turning off `cancel-in-progress` does not prevent it.

Checked in the [GitHub documentation](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency) on 2026-12-19:

- `queue: max` lets up to 100 runs wait, but it is **invalid together with `cancel-in-progress: true`**. These workflows need that setting for pull requests, so the earlier idea of adding `queue: max` is withdrawn.
- A manual run on `main` shares the group of normal `main` runs today, so it can replace a waiting one.

Proposal for all three workflows: only pull requests share a group. Every other run gets its own, so it never waits for another run and cannot replace one.

```yaml
concurrency:
  group: ${{ github.workflow }}-${{ github.event_name == 'pull_request' && format('pr-{0}', github.event.pull_request.number) || format('run-{0}', github.run_id) }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}
```

| Case | Result |
|---|---|
| New commit on the same pull request | Cancels the older run |
| Two different pull requests | Independent |
| Several merges to `main` | All run in full, at the same time |
| Manual run | Independent |

Cost: merges close together use more runners at once. If the account limit is reached, jobs wait but are not replaced. Nothing else in the two existing workflows changes here.

**Controls:** two quick commits on one pull request; two pull requests at once; and a manual run during a `main` run. The case of two close merges is confirmed with the next real ones.

**Acceptance.** The classifier is a script with unit tests, plus temporary pull requests for the main cases:

| Control | Expected |
|---|---|
| Only `planning/` | Existing suites and workspace checks skipped; gate passes |
| Only an app file; only a `src/` file | Only the matching checks |
| Documentation and one source file | Not documentation only |
| Lockfile, catalog, `packages/`, Node or pnpm version | Complete workspace checks |
| Workflow file, or an unknown path | Everything |
| File moved from `src/` to `apps/`; deleted file | Both sides classified |
| Empty or failed change list | Everything runs; gate fails |

## Diagnostic evidence

The repository is public, and so are its CI artifacts.

| Allowed in public artifacts, after review and sanitizing | Never in public artifacts |
|---|---|
| Test names, results and durations | Raw traces, network recordings and screenshots |
| Runner CPU, memory and load | Session cookies and authentication headers |
| Browser and runtime versions | Credentials and environment files |
| Sanitized error messages and summaries | Page content that was not reviewed |

- A small script builds the public summary from a fixed list of fields. Anything not on the list is left out, rather than trying to remove secrets from a full log. Error messages are shortened, and long random values and web address parameters are removed.
- **Control:** a test with a planted cookie, token and signed link shows that none reaches the summary.
- Raw evidence stays in the private evidence folder on the development computer, in its own CI diagnostics directory. Copies that leave the computer are encrypted with GPG.
- Hosted runners have no safe private place for traces without new storage credentials, which are not approved. So CI gives the sanitized summary, and failures are reproduced locally with traces on.

## Part C: WebKit investigation

**Approved as an independent investigation.** It does not delay parts A and B or the rebuild. Nothing is fixed until the cause is known. All browser coverage stays: no weaker assertions, skipped tests, repeated reruns or higher limits without evidence.

### What the data shows

Finished `clean-setup` jobs in the latest 22 completed runs, 2026-12-16 to 2026-12-19:

| Job | Jobs | Failed | Median |
|---|---|---|---|
| desktop (Chromium) | 20 | 0 | 18.4 min |
| mobile (Chromium) | 19 | 0 | 19.2 min |
| webkit-desktop | 22 | 10 | 23.0 min |
| webkit-mobile | 20 | 7 | 21.5 min |

These failures mix timeouts and test failures. Only the runs in [Phase 2 evidence](phase-2-evidence.md#webkit-instability) were read in detail.

In the first nine WebKit logs read, the median test took 7.0 to 7.5 s in the four runs that finished, and 10.3 to 11.1 s in the five that timed out. The slowdown is spread across the suite, not caused by one stuck test. Chromium jobs also fall into a faster group (about 18 minutes) and a slower one (about 22).

The `main` run at `fa8cb28` (cyrusmanatad/prm#205) passed all five jobs with the same application code, but only just: the WebKit tests took 14.3 and 14.7 of the 15 minutes allowed. A pass can therefore be a matter of seconds.

### Hypotheses, not conclusions

A slower runner does not explain every failure.

| Category | Evidence so far | Next check |
|---|---|---|
| Runner resources | Fits the even slowdown, also in Chromium | Record CPU model, core count, memory and load per job; compare with duration |
| Execution timeout | 900 s leaves little room: passing runs took 12.0 to 14.7 minutes | Work out the limit the slower group would need |
| Test synchronization | The account-menu failure happened in a **fast** run, so a slow runner does not explain it | Repeat that test and the contacts test alone in WebKit, at normal and limited CPU |
| Application failure | Not excluded for either test | Local trace of a failing run; compare with Chromium |

### Steps

1. Add diagnostics only: the sanitized summary from [diagnostic evidence](#diagnostic-evidence), with machine details and time per test. Reproduce the two failed tests locally with traces on.
2. Review what the existing `clean-setup` artifacts publish. They already include full logs and, for a failed test, a text snapshot of the page. The data is synthetic.
3. Collect about ten runs from normal work. Do not rerun jobs only to get samples.
4. Report the cause for each category, then propose fixes for approval.

Options to judge then, not now: split WebKit into two halves, or stop repeating the same PHP suites in all four jobs (about 4 of each job's minutes). Both keep every test.

Until then the existing policy stays: a timeout is a failed check, and each merge with one needs its own approval.

## Cost

| Pull request | Now | After A | After B |
|---|---|---|---|
| Laravel or Vue | About 90 runner minutes | Plus the workspace job | About 90, plus small jobs |
| Workspace | About 90, checking none of it | Plus the workspace job | The workspace job and small jobs |
| Documentation only | About 90 | Plus the workspace job | Small jobs only |

## Open points

None blocks part A.
