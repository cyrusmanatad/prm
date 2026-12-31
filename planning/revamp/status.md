# Frontend rebuild: status

Updated: 2026-12-27. This is the starting point for the rebuild. Plan and decisions: [D51](../shared/decisions.md#d51--frontend-rebuild-in-react).

## Current state

| Phase 1 task | Status |
|---|---|
| 1.1 Planning package, decisions, document conflicts | Done; reviewed and approved by the user 2026-12-18 |
| 1.2 Vue reference and freeze notice | Done. Uses the existing tag `pre-frontend-revamp` (`1c3bddd`) |
| 1.3 Parity register | Done: [parity](parity.md) |
| 1.4 Baseline | Done: [baseline](baseline-evidence.md). All suites pass; one flaky test and the known WebKit limit recorded |
| 1.5 Spike S1, API routing | Completed 2026-12-18 (cyrusmanatad/prm#201), with [evidence limitations](spikes-evidence.md#evidence-limitations); original raw results [recovered](spikes-evidence.md#original-evidence-recovered). Recommends option C. [Evidence](spikes-evidence.md#s1-api-routing), [prompt](spike-prompts/s1-claude.md). R3 open until G1 |
| 1.5b S1 recovery, option C foundation | Done 2026-12-18, local commit `44f7a40`: [evidence](spikes-evidence.md#s1-recovery-option-c-foundation). S2 and S3 build on it |
| 1.6 Spike S2, workspace isolation | Run 2026-12-18; verdicts confirmed by the user. Option 1 **FAIL** (T2); option 2 original **FAIL** (wrong-workspace one-time link); option 2 remediated **PASS**. R13: option 2 with the mandatory fix. [Evidence](spikes-evidence.md#s2-workspace-isolation), [prompt](spike-prompts/s2-workspace-isolation.md) |
| 1.7 Spike S3, contract generation | **Passed** 2026-12-19: identical on two calendar days and two computers; deliberate changes detected. [Evidence](spikes-evidence.md#s3-contract-generation), [prompt](spike-prompts/s3-contract-generation.md) |
| 1.8 Spike S4, dependency set | Completed 2026-12-18: strict install and all checks pass; pinned set merged in cyrusmanatad/prm#202. [Follow-up](spikes-evidence.md#follow-up-2026-12-18) covers touch and form validation. [Evidence](spikes-evidence.md#s4-dependency-set), [prompt](spike-prompts/s4-codex.md). Set approved at G1, tested versions only |
| 1.9 Feasibility report, gate G1 | [Report](phase-1-feasibility-report.md) done. **G1 approved 2026-12-19** ([decision](../shared/decisions.md#gate-g1-decision-2026-12-19)) |

**Backend baseline for technical work (2026-12-18):** spikes and later backend experiments start from `main` at `a2c74b2`, which also runs on staging. Since the reference tag it adds the S1-01 and S3-01 migrations, session fixes (sessions are encrypted and replaced after sign-in and authenticator checks; sign-out and revocation also end replaced sessions) and dependency security updates; see the [baseline update](baseline-evidence.md#backend-baseline-update-a2c74b2-2026-12-18). The tag `pre-frontend-revamp` (`1c3bddd`) stays the **Vue functional reference**. `/logout` is exempt from route throttling ([D52](../shared/decisions.md#d52--logout-is-exempt-from-route-throttling)); the exemption covers that route only.

| Phase 2 task | Status |
|---|---|
| 2.1 Workspace foundation | Done: merged in cyrusmanatad/prm#205 (`fa8cb28`) |
| 2.2 Shared configuration | Done: merged in cyrusmanatad/prm#206 (`63fa07e`) with a [CI exception](phase-2-evidence.md#ci-exception-for-cyrusmanatadprm206) for that pull request only |
| 2.3 Minimal `apps/prm` and `apps/web` | Done: merged in cyrusmanatad/prm#207 (`993d961`). [Results and size baselines](phase-2-evidence.md#task-23-merge-cyrusmanatadprm207) |
| 2.4 Workspace CI and path filters | [Plan approved](task-2-4-ci-plan.md). **Part A done:** merged in cyrusmanatad/prm#209 (`36989a2`); [13 hosted controls passed and 3 of 3 normal runs](phase-2-evidence.md#task-24-part-a-cyrusmanatadprm209). [Part B](task-2-4-ci-plan.md#part-b-path-filters) is split: B1 (links, secret scan, concurrency) is merged in cyrusmanatad/prm#212 (`66c8e13`); B2 (path filters and the two older gates) is merged in cyrusmanatad/prm#213 (`43a6d0c`) with a [CI exception](phase-2-evidence.md#ci-exception-for-cyrusmanatadprm213) for that pull request only; [10 hosted controls passed](phase-2-evidence.md#hosted-path-controls-2026-12-19). 10 of 10 normal runs reached; `workspace-gate` is a [required check](task-2-4-required-check.md) on `main` since 2026-12-19. Part C: [first investigation done](webkit-investigation.md), likely cause slower machines; the fix waits for the user |
| 2.5 Agent instructions, hooks and rules | Done, minimum scope ([plan](phase-3-execution-plan.md#limits-for-task-25)): the hook formats a file in each workspace, and the secret rules are tested with fake files in the new folders and in separate worktrees |

**Authorized 2026-12-19:** Phase 3 and tasks 4.1 to 4.3 in the order of the [execution plan](phase-3-execution-plan.md), as a prototype only.

**Authorized 2026-12-20:** tasks 4.4 and 4.5 (Brand partner record, rewards and setup; onboarding, finance, media kit and the Team concept), as a prototype only, on the branches `revamp/4-prototype-brand` and `revamp/4-prototype-creator`.

**Package 3A, design foundation (2026-12-19):** done, merged in cyrusmanatad/prm#221 (`381c09e`). Tokens, fonts, logo, both accents, the first seven controls and `apps/prototype` with the component page (`pnpm --filter @weavdash/prototype dev`, then `/components`). A UI review found six defects, all fixed. Checked in Chromium at 1440 and 390 px; not in WebKit, on real devices or with a screen reader. Open: CI does not run the browser tests of the prototype yet.

**Package 4A, shell and Home (2026-12-19):** done in `apps/prototype`, merged in cyrusmanatad/prm#222 (`83d4293`). An independent UI review found seven defects to fix before merging; all are fixed, with tests. Suspended Professional workspaces and the scheduled and pending activation states are not shown yet. Data that Home needs and the current endpoints do not give: record versions for reminders and due leads, `canWrite` for Partner and Professional, and plan, invoice, claim and setup facts from other endpoints. **Confirmed by the user (2026-12-19):** the next screens use the light collapsible **sidebar** (version A) and the **queue first** Home (direction 1). The icon rail and the balanced Home stay in the prototype for comparison until gate G2. This choice is not gate G2 and approves nothing for production.

**Package 3B, remaining components (2026-12-20):** done, merged in cyrusmanatad/prm#223 (`d087fe3`). Field, textarea, checkbox, select, tabs, confirmation dialog, page states, notices, table parts and text link in `packages/ui`, with [usage rules](../../packages/ui/README.md) that the UI review accepted; a working data table on the component page of the prototype. Six review defects fixed before merging. Open: Radix Select writes an inline `<style>`, so a strict Content-Security-Policy needs a nonce or another solution before production; a password inside the confirmation dialog is not supported yet.

**Package 4B, Leads (2026-12-20):** done in `apps/prototype`, merged in cyrusmanatad/prm#224 (`dd34eed`): board, table, lead record with its thread, adding and editing, and the read-only Brand view, on one shared in-memory store with Home. The UI review found nine defects to fix before merging; all are fixed, with tests. With it the packages of the [execution plan](phase-3-execution-plan.md) are complete.

Found while building Leads, for the contract work before production:

- **Endpoints:** `GET /pipeline` has no sorting and no activity dates. The lead detail returns only the latest 50 activities, without paging or author, and does not say what a Brand was given or whether follow-up drafts exist. The next action is a date without a text. Reminders cannot be filtered by lead, and invoices and payments do not name theirs. Rows of `GET /brand/lead-registrations` do not name the campaign.
- **Unclear rules:** there is no duplicate rule for leads; the Vue form starts with PHP as currency; snoozing refuses past dates while the update allows them; [the pipeline contract](../m2/pipeline-contract.md) does not list the `reply` activity.
- **Assumption / Open:** Professional "Clients" is still Leads with other words. Serving ongoing client work would need current clients apart from prospects, jobs with dates, and invoices that name their client.

**Task 4.4, Brand partnerships (2026-12-20):** done in `apps/prototype`, merged in cyrusmanatad/prm#225 (`0b4fee6`): partners, campaigns, rewards from offer to delivery, setup reviews and contract templates for a Brand, and the Brands area of a creator, on one store for both sides. The UI review found seven defects to fix before merging; all are fixed, with tests. The building agent and the reviewer both recommend tabs for the partner record.

Found while building it, for the contract work before production:

- **Endpoints:** nothing returns the history of one partnership. Campaigns, rewards and setup cannot be filtered by partner. Nothing says who claimed, decided or ended an offer, and a cancelled claim has no date. Home of a creator gets no news about its claims.
- **Product consequences to confirm:** a Professional counts as not finished in setup for good. After a partnership ends, the Brand sees an approved reward under "A former partner".
- **Assumption / Open:** whether managers may share leads or decide on claims (today they only read), and whether the title of a draft brief may change.

**Task 4.5, onboarding, money, media kit and Team (2026-12-20):** done in `apps/prototype`, merged in cyrusmanatad/prm#226 (`929c3f6`): onboarding for the creator and the client, invoice drafts and payments, the media kit with its public page and lead links, and Team as a marked concept, all on the store of Leads and Home. The UI review found five items to fix before merging; all are fixed, with tests. The building agent and the reviewer both recommend one page for the client's form.

Found while building it, for the contract work before production:

- **Endpoints:** the client link returns neither the sender nor its expiry, and a used, expired or revoked link gives the same answer. The list of invoice drafts returns no line text, a draft's matched payments have no id, and a single payment has no endpoint. There is no list of enquiries, and no currency is stored with one.
- **Product consequence to confirm:** a client's access ends at most 24 hours after the link was opened. After a request for changes, only the email or a new link leads back.
- **Workflow change, approved at G2:** a confirmation with an exact list replaces the consent tick on each save of a published kit.
- **Assumption / Open:** whether the creator may read a client's saved answers before consent (as today); whether an enquiry becomes a lead at once (as today); who may invite, remove and change roles in Team.

**G2 review round (2026-12-22 to 2026-12-23):** changes from the owner's review of the prototype, merged in cyrusmanatad/prm#227 (`b55752a`): adding a lead, starting onboarding, drafting an invoice and editing a draft open as dialogs instead of pages; Invoices and Payments became lists under a folding Money group in the sidebar; the account menu shows the avatar; the command menu offers recent pages first, with a full-width search line and an Esc key.

**Task 4.6, gate G2: approved 2026-12-24** ([decision](../shared/decisions.md#gate-g2-decision-2026-12-24)). Phase 4 is complete. The Level 3 [plan for task 5.1](task-5-1-plan.md) was **approved on 2026-12-24**, with its six decisions.

**Task 5.1, backend for the first React screens (2026-12-26):** done, merged in cyrusmanatad/prm#231 (`553e3a09`) after the clean-up in cyrusmanatad/prm#229: `/api/app` with 12 open routes, error codes, workspace header, session context and one lead. Not deployed. Reviews found nothing Critical or High; the two Medium findings are fixed. [Evidence and open points](task-5-1-evidence.md).

**Task 5.2, contracts (2026-12-26):** 168 recorded answers of the open routes, checked in CI against Laravel and against the client schemas. [Evidence](task-5-2-evidence.md).

**Task 5.3, API client and session store (2026-12-26):** done, merged in cyrusmanatad/prm#235 (`99b4b1e0`). Not yet used against a running Laravel. [Evidence](task-5-3-evidence.md).

**Shared base for tasks 5.4 to 5.6 (2026-12-27):** page addresses with the workspace in them, the API schemas inside the app, helpers for leads and formats, and browser tests that answer with the recorded contracts, in Chromium and WebKit. The three tasks then run in parallel, each on its own branch from `main`: 5.4 owns the frame and signing in, 5.5 the lead list, 5.6 the lead page and its forms. Conventions: [apps/prm](../../apps/prm/AGENTS.md).

**Task 5.4, shell, sign-in and route protection (2026-12-27):** built and reviewed for security and UI (no Critical or High finding); its journeys pass against a running Laravel in Chromium and WebKit. [Evidence](task-5-4-evidence.md).

**Task 5.5, lead list (2026-12-27):** built and reviewed (no Critical or High finding). Tested with recorded answers; checked on a running Laravel with [task 5.8](task-5-8-live-evidence.md). [Evidence](task-5-5-evidence.md).

**Task 5.6, lead page, create, edit and stage change (2026-12-27):** built and reviewed (no Critical or High finding). Tested with recorded answers; checked on a running Laravel with [task 5.8](task-5-8-live-evidence.md). [Evidence](task-5-6-evidence.md).

**Task 5.7, stage change from the list, cache and invalidation (2026-12-27):** built, reviewed twice (every finding is fixed) and checked on a running Laravel. For the owner at G3: after a change made here the rows keep their order until the next filter, order or other refresh. [Evidence](task-5-7-evidence.md).

**Task 5.8, live part (2026-12-27):** sign-in, lead list, lead page and T1–T9 pass on a running Laravel with PostgreSQL in Chromium and WebKit, at desktop and phone size, twice in a row; T10 is proved by the Python client. Two faults were found and fixed. Since 2026-12-28 an open lead form also keeps its text when only the role of the person changes, with a security review. [Evidence](task-5-8-live-evidence.md).

**Task 5.9, board of leads (2026-12-28):** the lead page opens on a board with dragging by mouse, touch and keyboard, and a switch to the table, as in the prototype. Compared with the prototype in a UI review (every finding is fixed) and checked on a running Laravel. With 1,500 leads in one workspace a move takes about 6 s until everything is read again, because the row check runs for every lead; the card and the numbers change at once. **Proposal** for a faster check and, for the owner, the order of the cards: [evidence](task-5-9-evidence.md).

**Task 5.10, "Add a lead" as a dialog (2026-12-29):** as decided in the G2 review and as in the prototype, over the open page and with what was typed kept until the workspace is left. Compared with the prototype in a UI review and checked twice for data protection. Checked on a running Laravel together with the board (2026-12-31), which found and corrected one fault on the phone. Left out until there is data for them: the plan limit and sharing with a Brand. [Evidence](task-5-10-evidence.md).

**Lead order (2026-12-27):** `GET /api/app/pipeline` sorts by latest activity (default), date added, next action or brand, and every lead has `last_activity_at` ([contract](../m2/pipeline-contract.md)). No schema change; the Vue list keeps its order. With 2,000 leads in one workspace the default order took 0.9 s, half of it for the existing row check; a stored date would need a schema change.

**CI (2026-12-26):** pull requests run the Vue browser suite in Chromium only, split in halves; WebKit runs on `main` ([rule](quality-and-delivery.md), cyrusmanatad/prm#234). Since 2026-12-27 the browser tests of the React app run in four jobs side by side, one for each browser project. All of them stay required through `workspace-gate`.

**Authorized by the user on 2026-12-26:** the rest of Phase 5, tasks 5.2 to 5.8, up to gate G3. Two backend additions belong to it, before task 5.5: sorting the lead list on the server and the date of the last activity of each lead, for the API surface. The Vue application keeps its order.

**Branches and merges** follow the [branch workflow](../../AGENTS.md#branch-workflow): every branch starts from `main`, and every finished task is merged through a green pull request.

**Not authorized:** changes to the Vue application or the database schema, work after gate G3, merging spike code, and staging, production or deployment changes.

**`main` (2026-12-19):** `5d1ab9c`, the merge of cyrusmanatad/prm#218. Since `a2c74b2` the only change under `src/` is `src/resources/js/AGENTS.md`.

## Outstanding validation gaps

| Gap | Needed before |
|---|---|
| S1 scan-pending download denial: confirmed for option C on the recovery build. For option A supported by recovered raw evidence, but the stored `pending` state was not captured | Nothing: option A was not chosen |
| The two option C builds differ, and neither ran every check ([comparison](phase-1-feasibility-report.md#original-and-reconstruction-compared)) | Permanent adoption of R3 |
| No tenancy or security review of the option C code | Permanent adoption of R3 |
| S2: untested areas and the open review findings ([list](spikes-evidence.md#open-before-permanent-work)) | Permanent adoption of R13 |
| S3 contract check in CI, and endpoints beyond leads | G3 |
| The other approved [validation gates](phase-1-feasibility-report.md#remaining-validation-and-proposed-gates) | As listed there |
| S4 touch dragging tested only with emulated touch in Chromium | The first drag-and-drop slice: test a physical device and choose a drag handle or delay |

## Open decisions

| Decision | Decided at |
|---|---|
| R7 contract method (final), R12 pilot timing | Gate G3 |
| R11 contact endpoint | Separate approval; mail link until then |

## Files

| File | Contents | Plan sections |
|---|---|---|
| [overview](overview.md) | Context, summary, risks, assumptions, blockers | A1, A2, H |
| [assessment](assessment.md) | Existing system, roles, API gaps, limits, evidence status | B1, B3–B7 |
| [parity](parity.md) | Capabilities to keep, route map | B2 |
| [architecture](architecture.md) | Repository, React app, state, data, dependencies | C1–C5, C8, C9 |
| [api-and-security](api-and-security.md) | Laravel integration, contracts, spikes S1–S3, tenancy | C6, C7 |
| [design](design.md) | Direction, navigation, design system, prototype | D |
| [marketing](marketing.md) | Public site, deferred contact endpoint | E |
| [quality-and-delivery](quality-and-delivery.md) | Tests, infrastructure, Vue reference, agent workflow | F |
| [roadmap](roadmap.md) | Phases, tasks, gates | G |
| [baseline-evidence](baseline-evidence.md) | Test and runtime results before the rebuild | F1 |
| [spikes-evidence](spikes-evidence.md) | Feasibility spike results | 1.5–1.8 |
| [phase-1-feasibility-report](phase-1-feasibility-report.md) | Verdicts, recommendations, risks, gates and G1 criteria | 1.9 |
| [task-5-1-plan](task-5-1-plan.md) | **Approved:** backend for the first React screens, with its six decisions | 5.1 |
| [task-5-1-evidence](task-5-1-evidence.md) | Suites, running-server check, negative controls and review findings | 5.1 |
| [task-5-2-evidence](task-5-2-evidence.md) | Recorded contracts: scope, checks, deliberate breaks and open points | 5.2 |
| [task-5-3-evidence](task-5-3-evidence.md) | HTTP client, error model, query defaults and session store: checks, planted faults and open points | 5.3 |
| [task-5-4-evidence](task-5-4-evidence.md) | Shell, sign-in and route protection: checks, live journeys, planted faults and open points | 5.4 |
| [task-5-5-evidence](task-5-5-evidence.md) | Lead list with filters, order and paging: checks, planted faults and open points | 5.5 |
| [task-5-6-evidence](task-5-6-evidence.md) | Lead page, adding, editing and stage change: checks, planted faults and open points | 5.6 |
| [task-5-7-evidence](task-5-7-evidence.md) | Stage change from the list: what each write reads again, order of the rows, checks and planted faults | 5.7 |
| [task-5-8-live-evidence](task-5-8-live-evidence.md) | Lead screens and T1–T10 on a running Laravel: journeys, faults found, planted faults and open points | 5.8 |
| [task-5-9-evidence](task-5-9-evidence.md) | Board of leads: differences from the prototype, checks, live measurements and open points | 5.9 |
| [task-5-10-evidence](task-5-10-evidence.md) | "Add a lead" as a dialog: differences from the prototype, checks, planted faults and open points | 5.10 |
| [phase-3-execution-plan](phase-3-execution-plan.md) | **Confirmed** order, agents and blockers up to the first visible interface | 2.5–4.3 |
| [webkit-investigation](webkit-investigation.md) | Likely cause of the WebKit timeouts and options | 2.4 C |
| [phase-2-evidence](phase-2-evidence.md) | CI exception, workspace CI controls and run times, WebKit instability, size baselines | 2.2–2.4 |

Section A3 of the plan is decision D51.
