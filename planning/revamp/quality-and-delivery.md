# Frontend rebuild: quality, infrastructure and delivery

Source: the plan approved on 2026-12-15. Section codes (B4, C6 and so on) are kept so references work across files; [status](status.md) maps them.

## F1. Testing and parity

**Baseline first.** Before any implementation, run the current application on one recorded commit in a disposable Compose project, never the shared stack or staging.

| Suite | Baseline |
|---|---|
| PHP Unit, Feature | Full run |
| Integration and RLS SQL | Full run on fresh PostgreSQL |
| Acceptance | Full run. The last recorded result is 289 passed with one known recovery failure; confirm or replace it |
| Vue unit tests, types, build | Full run |
| Browser | All specs in Chromium, desktop and mobile. WebKit from the latest CI run |
| Runtime checks | Signed-in walkthrough of each module with synthetic data; reproduce the suspected defects in B7; capture response shapes and timings |

- Results go to `planning/revamp/baseline-evidence.md` with commit, commands, counts and durations.
- Failing tests are run three times and labelled **known failure**, **flaky** or **environment**, each with an owner.
- Later failures are compared with this list. Anything not on it counts as a regression. The list can only shrink without your approval.
- Security findings follow the existing rule: counts in the repository, details in the private file.

| Layer | Tool | Scope |
|---|---|---|
| Backend isolation and rules | Existing PHPUnit: 295 acceptance, 45 integration, RLS SQL | Unchanged; stays the proof of tenancy |
| API contract | Generated fixtures + Zod, drift check in CI (C6) | Every endpoint the app uses |
| Concurrency and isolation | Real server, PostgreSQL and delays (C7, T1–T10) | Workspace switching, tabs, revocation, races |
| Unit | Vitest | Money, dates, errors, cache transitions |
| Component | Testing Library + Mock Service Worker | Forms, conflicts, permissions, all states |
| End to end | Playwright against real Laravel | Core journeys, desktop and mobile, Chromium and WebKit |
| Accessibility | axe in Playwright, plus manual keyboard and screen reader | Every route |
| Visual regression | Playwright, design-system components only | Baselines need your approval because the repository keeps no screenshots by default |

- **Parity register:** `planning/revamp/parity.md` lists every F01–F19 capability with its rule, old source, new screen, tests and status: kept, improved or removed with approval.
- **Reuse:** the 42 Playwright specs mostly select by role and label, so their scenarios and database fixtures carry over with new steps. The 299 Vue unit tests are a checklist of edge cases, not code to port.
- **CI time, Confirmed (2026-12-26):** pull requests run the Vue browser suite in Chromium, desktop and mobile, in two halves each. WebKit runs on `main`, by hand, and for pull requests that change the Vue screens. A real WebKit failure on `main` is investigated. The browser suite of the React screens runs WebKit from task 5.4. The PHP and Vue suites of the clean setup run once per run, in `clean-setup (suites)`, instead of once per browser.

## F2. Infrastructure

```mermaid
flowchart LR
  V[Visitor] --> E[Edge Nginx, TLS]
  E -- weavdash.com --> W[web: static files]
  E -- app.weavdash.com --> A[prm-web: Nginx]
  A -- "/assets and app pages" --> S[React build]
  A -- "/api, /kits, verify and OAuth links, /admin until Wave 5" --> P[Laravel PHP-FPM]
  P --> D[(PostgreSQL)]
  P --> R[(Redis)]
```

- **Images:** `backend` (PHP, also worker, scheduler and migrate), `prm-web` (Node build → Nginx), `site-web` (Node build → Nginx). No Node in production. Pin images by digest, as today.
- **Routing:** explicit Laravel paths are `/api`, `/up`, `/kits/{id}` and its images, `/portal-assets`, `/verify-email/{id}/{hash}`, `/auth/google*`, and `/admin` plus its Vue assets until cutover 2. Everything else falls back to `index.html`.
- **Media kits stay server-rendered Blade,** because link previews and SEO need HTML. They receive the updated tokens only. Their enquiry form moves to React.
- **During mixed operation,** an Inertia visit from Vue admin to a React page must become a full page load. Nginx returns Inertia's 409 with `X-Inertia-Location` when the `X-Inertia` header is present.
- **Caching:** hashed assets for one year, `index.html` never. If an old chunk is missing after a deploy, the app reloads once.
- **Limits:** align Nginx and PHP with the 2, 5 and 10 MB upload rules, checking PHP memory first.
- **Deploy order:** backend first (additive), then frontend. Each image has its own tag and rolls back alone.
- **CI:** a `workspace` workflow runs Turbo on affected packages. A `ui` change validates both apps; an `apps/web` change never builds Laravel; a contract change runs the PRM tests. Existing workflows gain path filters. Any required check must still report when skipped.
- **Monitoring:** add uptime checks for both sites and a minimal client-error report (route, code, request ID; no content). It needs a throttled endpoint (optional backend change).
- **Staging:** run React at a second hostname beside Vue. Emailed links and Google sign-in keep using the Vue hostname until cutover, so test those flows in the full local/CI stack. Check host memory first: the current services already have tight limits.

## F3. Preserving the Vue application

1. The reference is the existing annotated tag `pre-frontend-revamp` (commit `1c3bddd`). The remote branch `legacy/vue-prm` points at the same commit; treat the tag as the reference and do not develop on the branch.
2. Leave the code in `src/resources/js`. It keeps its own npm lockfile and CI until retired, because staging still serves it.
3. Use a separate worktree from the tag for side-by-side parity checks.
4. After cutover 2, delete the Vue code, Inertia and unused branches in one reviewed change. The tag stays.

A long-lived legacy branch or copied folder would drift or be edited by mistake.

## F4. Agent and team workflow

- **Instructions:** root `AGENTS.md` stays the shared source of truth. Its Vue-specific UI section moves to `src/resources/js/AGENTS.md` with a freeze notice. Add short `AGENTS.md` files in `apps/prm`, `apps/web` and `packages/ui`; `CLAUDE.md` files only import them. The new `AGENTS.md` files note that `/logout` is the only unthrottled authentication route ([D52](../shared/decisions.md#d52--logout-is-exempt-from-route-throttling)).
- **Tooling:** extend the format hook, deny rules, `verify-change` and `ui-reviewer` to the new folders.
- **Ownership:** one agent per feature folder. `packages/ui`, the lockfile, `lib/http`, the route tree and `src/database` have one writer at a time. Shared changes merge first.
- **Parallel work:** one branch and worktree per slice, named `revamp/<phase>-<slice>`. Each worktree uses its own ports and Compose project. Only one session runs acceptance or browser suites on the shared stack.
- **Slice brief:** parity IDs, endpoints, files owned, states, tests and done criteria.
- **Merge:** small pull requests with green CI. Update branches by merging `main`, no force-push. Tenancy review for backend changes, UI review for screens. Pushes and merges still need your approval.
- **Decisions and tracking:** new entries in `planning/shared/decisions.md`; progress in `planning/revamp/status.md`.

**Planning package.** The files in this folder are listed in [status](status.md). Spike results are in [spikes-evidence](spikes-evidence.md).
