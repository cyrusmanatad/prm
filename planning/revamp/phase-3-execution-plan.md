# Frontend revamp: execution plan to the first visible interface

Updated: 2026-12-19. Status: **Confirmed** by the user on 2026-12-19. It changes the order of some approved work, not the architecture, the security rules or any gate.

## Goal

Show the redesigned WeavDash interface as early as possible: first the design system, then the application shell and navigation, then interactive screens with synthetic data.

## What blocks Phase 3

| Item | Blocks Phase 3? | Why |
|---|---|---|
| Task 2.5, agent instructions, hook and rules | **Yes** | Last open Phase 2 task. Without it, the old Vue rules apply to React work and edited files are not formatted |
| Authorization for Phase 3 and tasks 4.1 to 4.3 | Given 2026-12-19 | [Gate G1](../shared/decisions.md#gate-g1-decision-2026-12-19) authorized Phase 2 only |
| Approval of the new packages [below](#new-packages) | Given 2026-12-19 | Only the set tested in spike S4 is approved |
| The Phase 2 check "existing backend and Vue CI still pass" | **Decided** | Laravel and Vue pass. The WebKit jobs often time out, as they did before Phase 2. **Confirmed:** a temporary, known baseline limit for starting Phase 3. It is not a permanent exception, and a timeout is still a failed check |
| Task 2.4 C, WebKit investigation | No | [Approved as independent](task-2-4-ci-plan.md#part-c-webkit-investigation). Pull requests that change only `apps/` and `packages/` skip those suites |
| `workspace-gate` as a required check | No, done | [Applied and tested](phase-2-evidence.md#required-check-on-main-2026-12-19) |
| Task 5.1, R3 and R13 conditions | No | They belong to Phase 5, after gate G2 |

## Changes to the approved order

**Confirmed** with this plan.

1. **The shell and Home start before all of Phase 3 is finished.** The roadmap puts them in Phase 4, after tasks 3.1 to 3.3. Phase 3 is split into batches A and B, and tasks 4.1 and 4.2 start after batch A. Later screens still wait for batch B.
2. **`apps/prototype` is created in Phase 3**, not in Phase 4. It also holds the component page that task 3.3 requires, so no second tool is needed.
3. **Phase 3 may be built on a branch while task 2.5 is under review.** It merges only after 2.5 has merged.

All acceptance criteria stay. No production screen starts before gate G2.

## Work packages

| # | Package | Contents | Done when |
|---|---|---|---|
| 1 | **2.5 Tooling, minimum** | Format hook for `apps/`, `packages/` and `scripts/`; short `AGENTS.md` files for `apps/prm`, `apps/web` and `packages/ui`; the Vue UI rules limited to `src/`; new rows in `verify-change`; `ui-reviewer` updated for React | The hook formats a file in each workspace; the secret rules are tested in the new folders with harmless sample files |
| 2 | **3A Foundation** | Tokens, fonts, logo, purple and burgundy accent; **only the controls the first preview needs**: button, input, badge, menu, dialog, sheet, tooltip; `apps/prototype` with a simple component page | Values match the current CSS; contrast, keyboard, focus and axe checks pass; `packages/ui` builds in Vite and Next.js |
| 3 | **4A Shell and navigation** | Synthetic data with a role and state switcher; sidebar and slim rail versions; workspace switcher; phone bottom bar; command menu for navigation; both Home directions for Partner, Brand and Professional | Works at 1440 px and 390 px, by keyboard and touch; no network calls and no real data |
| 4 | **3B Remaining components** | Field, tabs, select, checkbox, data table, confirmation dialog, page states (empty, loading, error, conflict, paused, read-only), usage rules | All states shown on the component page; axe and keyboard checks pass; UI review accepts the rules |
| 5 | **4B First real workflow** | Leads board and table, lead record and thread | Stage moves work by keyboard and touch |

Packages 3 and 4 can run at the same time after package 2. Tasks 4.4 to 4.6 and gate G2 follow the [roadmap](roadmap.md#phase-4-interactive-prototype) unchanged.

**What you can look at:**

| After | You see |
|---|---|
| Package 2 | The component page: colours, type and controls in both accents |
| Package 3 | **The redesigned application**: shell, navigation and Home, clickable on desktop and phone |
| Package 5 | Leads, from the board to a full record |

A short review after package 3 decides the sidebar and the Home direction for the next screens. It is not gate G2 and approves nothing for production.

## Limits for task 2.5

One pull request and one review round. Left out: new agents, new skills, plugins, MCP servers, caching, new linters and further CI work. Anything else found is written down, not built.

## New packages

Each one is pinned, checked for peer conflicts and advisories, and added with the component that needs it.

| Package | Needed for |
|---|---|
| Radix primitives: dialog (also sheet), dropdown menu and tooltip first; label, tabs, select and checkbox in batch B | Focus and keyboard behaviour |
| `lucide-react` | Icons in the navigation |
| `@axe-core/playwright` | Accessibility checks; already used in `src/` |

Not added now: Storybook, Testing Library, a DOM emulator, Sonner, Tiptap and a command-menu library. Interaction tests use the Playwright setup that exists. Components follow the shadcn pattern, with their code in `packages/ui`; the shadcn CLI does not become a dependency.

## Who does what

The coordinator (this Claude session) plans, reviews, merges after approval and owns shared records. Each agent has its own worktree and branch.

| Agent | Branch | May change | Must not change |
|---|---|---|---|
| Tooling | `revamp/2-agent-tooling` | `.claude/`, `.agents/skills/verify-change`, all `AGENTS.md` and `CLAUDE.md` | Application and package code |
| Design system | `revamp/3-design-foundation`, then `revamp/3-components` | `packages/ui` except `AGENTS.md`; the catalog and lockfile; the first `apps/prototype` skeleton; styling set-up in `apps/prm` and `apps/web` | `.claude/`, `src/` |
| Prototype | `revamp/4-prototype-shell`, then `revamp/4-prototype-leads` | `apps/prototype`, and the lint rule that keeps it out of `apps/prm` | `packages/ui`; it asks the design system agent for changes |
| WebKit (Codex) | None: it reads, and returns its report as text | Nothing in the repository. The coordinator records the result in `planning/revamp/webkit-investigation.md` | Everything |

- **One writer** for the catalog and lockfile at any time: the design system agent.
- **One browser suite at a time** on this computer (8 cores, about 9 GB of memory).
- The component page is split by file: the design system agent owns `apps/prototype/src/components-page`, the prototype agent owns the rest.

## WebKit investigation in parallel

It can run alone because it shares no files with the work above.

- **Who:** Codex, started once by the coordinator with a read-only sandbox, as approved. It is also an independent second view. Claude's deny rules do not apply to Codex, so it gets a clean worktree without secret files and a copy of the WebKit logs only.
- **First step:** compare the logs and timings of passing and timed-out runs. Result: a likely cause with evidence, and options.
- **Limits:** one session and one report. No fixes, no hosted runs, no higher time limit.
- **Later, each with its own approval:** repeat the two tests that once failed in a local disposable stack, add diagnostics, or change the workflow.

**Remaining effect:** a push to `main` runs every suite, so `main` can stay red until this is fixed. Changes under `.github/`, `.claude/` or the classifier also run every suite.

## Design approach

- The Vue application is the reference for **functions**, not for looks. The brand stays: cream, ink, purple or burgundy, the two fonts and the woven logo ([direction](design.md#d1-direction)).
- The two Home directions must differ in layout and priority, not only in colour.
- Prototype code never becomes production code by default. The [promotion review](design.md#d6-interactive-prototype) applies.
- No design skill is installed for this. The approved direction, the existing checklist skill (started by the user) and the UI reviewer are enough to start.

## Outside review

ChatGPT reviewed a summary on 2026-12-19, not the repository. It supports the plan and found no other blocker. Adopted from it: the smaller batch A, the temporary wording for WebKit, and Codex for the investigation.

## Approvals

| Step | Approval |
|---|---|
| Start packages 1 to 5 in this order | Given |
| Start Codex once for the read-only WebKit investigation | Given |
| Push the branches named above and open their pull requests | Given |
| Every merge to `main` | Separate, each time |
| Laravel, Vue, database, staging, task 5.1 code, production screens | Not included |
