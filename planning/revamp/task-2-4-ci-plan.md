# Task 2.4: workspace CI

Updated: 2026-12-19. Status: **Proposal**. Nothing here is implemented or approved.

## Goal

Every pull request that can affect the new workspace is checked automatically, and the Laravel and Vue application keeps all the coverage it has today.

## Three separate parts

| Part | Content | Depends on |
|---|---|---|
| **A. Workspace CI** | New workflow `workspace.yml`. Existing workflows unchanged | cyrusmanatad/prm#207 merged |
| **B. Path filters** | Skip jobs that a change cannot affect | A merged |
| **C. WebKit investigation** | Find the cause of the failures and timeouts | Nothing. It does not block A, B or later phases |

Each part is its own pull request.

## Part A: workspace CI

One job on `ubuntu-24.04`, with the same triggers, concurrency rule, read-only permissions and SHA-pinned actions as the existing workflows. At this size one job is simpler than several: the 13 uncached Turbo tasks take 22 s on the development computer. Hosted time is unknown until the first run. Proposed limit: 15 minutes.

| Step | Command or rule |
|---|---|
| Node and pnpm | `actions/setup-node` with exactly 24.18.0, then Corepack, which checks the pnpm hash in `packageManager`. The job fails if `node -v` inside a pnpm script or `pnpm -v` differs from the pins |
| Install | `pnpm install --frozen-lockfile` |
| Peer dependencies | `pnpm peers check`, as its own step (see below) |
| Catalog | `pnpm check:workspace` |
| Formatting | `pnpm format:check` |
| Types, lint and import boundaries, tests | `turbo run typecheck lint test --force` |
| Builds | `@weavdash/prm` and `@weavdash/web` in separate steps, so each is proven alone |
| Static export | A small script in `scripts/`: `index.html` and `404.html` exist, with the heading, the shared button and the no-index tag |
| Browser | Install only Chromium, then `test:browser` for the PRM. All four tests must run; none may be skipped |
| Clean tree | Fail if the build changed or created tracked files, for example a generated `AGENTS.md` |
| Audit | `pnpm audit:check`, last, so that a new advisory does not hide other results |

**Peer dependencies need their own step.** Tested on 2026-12-19 in a throwaway copy with React 18 under React DOM 19: a strict install refuses to create that lockfile, but `pnpm install --frozen-lockfile` accepts it once it exists. `pnpm peers check` fails as it should.

**Caching:** start with none, and record the install and browser download times. If the install is slow, cache only the pnpm store, with a key made from the operating system, the Node and pnpm versions and the lockfile hash. Never cache `node_modules`, build output or Turbo results in this workflow: `--force` keeps each result real.

**On failure:** upload the Playwright report and trace, and the Turbo run summary, for 7 days. Today's data is placeholder only; review this before tests use signed-in sessions.

**Acceptance:** a temporary pull request, never merged, shows that each of these turns the job red: type error, lint error, forbidden import, version outside the catalog, formatting, failing unit test, failing browser test, missing `404.html`, peer conflict and outdated lockfile. Several can share one run where they hit different steps.

## Part B: path filters

**Risk to avoid:** a skipped workflow looks the same as a missing one. So workflows always start, and a first job decides which jobs run.

- **Closed by default:** a path that no rule knows runs everything.
- **`main` and manual runs** always run everything.
- **The decision job fails** → everything runs.
- **One final job** always runs and reports one result. It is green only if every job that should have run passed, and a skip was intended. Use it if a required check is ever added; today `main` requires pull requests but no checks.
- **The secret scan always runs**, for every change. Today it is a step of the `backend` job, so it must become its own job first.

| Change | Workspace job | Laravel, Vue and clean setup |
|---|---|---|
| `apps/**`, `packages/**`, root workspace files, `scripts/**` | Yes | No |
| `src/**`, Compose files | No | Yes |
| `.github/**`, or any unknown path | Yes | Yes |
| Only `planning/**` or other Markdown outside `src/` | No | No |

If a pull request matches several rows, it runs all of their jobs.

**Acceptance:** the three test changes from the [roadmap](roadmap.md), plus a mixed change, an unknown path, a renamed file moved from `src/` to `apps/`, and a deleted file.

Not proposed now: Turbo's `--affected`. With six small packages it saves seconds and adds a way to miss a check. The roadmap mentions affected runs, so this needs approval.

## Part C: WebKit investigation

**Nothing is fixed here until the cause is known.** No weaker assertions, skipped tests or higher limits without evidence.

### What the data shows

Finished `clean-setup` jobs in the latest 22 completed runs, 2026-12-16 to 2026-12-19:

| Job | Jobs | Failed | Median |
|---|---|---|---|
| desktop (Chromium) | 20 | 0 | 18.4 min |
| mobile (Chromium) | 19 | 0 | 19.2 min |
| webkit-desktop | 22 | 10 | 23.0 min |
| webkit-mobile | 20 | 7 | 21.5 min |

These failures mix timeouts and test failures. Only the runs in [Phase 2 evidence](phase-2-evidence.md#webkit-instability) were read in detail.

In nine WebKit logs, the median test took 7.0 to 7.5 s in the four runs that finished, and 10.3 to 11.1 s in the five that timed out. The slowdown is spread across the suite, not caused by one stuck test. Chromium jobs also fall into a faster group (about 18 minutes) and a slower one (about 22).

### Hypotheses, not conclusions

| Category | Evidence so far | Next check |
|---|---|---|
| Runner resources | Fits the even slowdown, also in Chromium | Record CPU model, core count, memory and load per job; compare with duration |
| Execution timeout | 900 s leaves little room: good runs need 12.0 to 12.4 minutes | Work out the limit the slower group would need |
| Test synchronization | The account-menu failure happened in a **fast** run, so a slow runner does not explain it | Repeat that test and the contacts test alone in WebKit, at normal and limited CPU |
| Application failure | Not excluded for either test | Trace of a failing run; compare with Chromium |

### Steps

1. Add diagnostics only: machine details, time per test, and a trace kept on failure. The data is synthetic, but the repository is public, so check the traces for session cookies first.
2. Collect about ten runs from normal work. Do not rerun jobs only to get samples.
3. Report the cause for each category, then propose fixes for approval.

Options to judge then, not now: split WebKit into two halves, or stop repeating the same PHP suites in all four jobs (about 4 of each job's minutes). Both keep every test.

Until then, a timeout stays a failed check. Each merge with one needs its own approval.

## Cost

| | Now, per pull request | After A | After B |
|---|---|---|---|
| Laravel and Vue change | About 90 runner minutes | Plus the workspace job | About the same as now |
| Workspace change | About 90, checking none of it | Plus the workspace job | Only the workspace job and the secret scan |
| Documentation only | About 90 | Plus the workspace job | Only the secret scan |

## Decisions needed

1. Approve part A as described, with no cache at first.
2. Approve leaving out `--affected` for now.
3. Documentation-only pull requests skip the test suites after part B.
4. Run part C separately, without blocking the rebuild.
5. Whether to make the final check from part B required on `main`. Recommended once WebKit is stable; before that it would block merges at random.
