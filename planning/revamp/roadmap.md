# Frontend rebuild: roadmap

Source: the plan approved on 2026-12-15. Section codes (B4, C6 and so on) are kept so references work across files; [status](status.md) maps them. Progress is tracked in [status](status.md).

```mermaid
flowchart LR
  P1[1 Decisions, baseline, spikes] -->|G1 feasibility| P2[2 Monorepo]
  P2 --> P3[3 Design system]
  P3 --> P4[4 Prototype]
  P4 -->|G2 experience| P5[5 Lead Management slice]
  P5 -->|G3 architecture| P6[6 Waves 1-4] --> P8[8 QA] -->|G4 readiness| P10A[10a Portal cutover]
  P3 --> P7[7 Marketing] --> P7L[Marketing launch]
  P2 --> P9[9 Infrastructure] --> P10A
  P10A --> W5[6 Wave 5 admin] --> P10B[10b Admin cutover and archive]
```

Priority: **M** must, **S** should. No dates are given, because staffing and review time are unknown.

| Gate | You decide | Evidence |
|---|---|---|
| **G1 Feasibility** (approved 2026-12-19) | R3, R13, the pinned dependency set | Baseline and spike reports |
| **G2 Experience** (approved 2026-12-24) | R9, navigation, record layout, thread | Prototype tasks at desktop and 390 px |
| **G3 Architecture** | Continue, adjust or stop; R7 final; R12 | The Lead Management slice |
| **G4 Readiness** | Start the portal cutover | Parity, security, accessibility, acceptance |

## Phase 1: Decisions, baseline and feasibility

**Objective:** make decisions official and test the risky assumptions before building. **Depends on:** approval of this plan.

| Task | Pri | Done when |
|---|---|---|
| 1.1 Write `planning/revamp/`, record R1–R13 with their exact status, fix the B6 conflicts | M | Links and index updated; you have reviewed it |
| 1.2 Use tag `pre-frontend-revamp` as the Vue reference; add the freeze notice | M | Tag confirmed; agent instructions agree |
| 1.3 Build the capability-level parity register | M | Every route and page maps to an ID |
| 1.4 Run the baseline (F1) | M | Every suite has a recorded result; existing failures labelled |
| 1.5 Spike S1: API routing | M | Every row in C6 answered for options A and C |
| 1.6 Spike S2: workspace isolation | M | T1–T10 run for both header options; session race reproduced or ruled out |
| 1.7 Spike S3: contract generation | M | Two runs on different days give identical lead fixtures; a deliberate backend change fails the check |
| 1.8 Spike S4: dependency set | M | Strict install and all checks pass; exact versions listed |
| 1.9 Feasibility report | M | Results, rejected options and recommendations for R3 and R13 |

Spike code lives in throwaway worktrees and folders and is never merged. Only findings are kept.

**Risks:** a spike turns into building (stop when its table is answered); the baseline shows unstable tests (label them first); M6 security fixes touch the same files (those merge first). **Parallel:** 1.3, 1.4 and 1.8 together; S2 and S3 after S1 has a working route. Only one stack-heavy suite at a time. **Gate G1:** you review the report.

## Phase 2: Monorepo foundation

**Objective:** both apps build independently without touching Laravel or Vue. **Depends on:** G1.

| Task | Pri | Done when |
|---|---|---|
| 2.1 Root pnpm workspace, Turbo and catalog | M | Clean install works; `src/` excluded |
| 2.2 Config packages and formatting | M | Lint, type and format checks pass |
| 2.3 Minimal `apps/prm` and `apps/web` | M | Each builds alone |
| 2.4 `workspace` CI and path filters ([plan](task-2-4-ci-plan.md); affected-only runs deferred 2026-12-19) | M | Three test changes trigger only the expected jobs |
| 2.5 Agent instructions, hooks and deny rules for new folders | M | Hook formats a file in each workspace; secret rules tested |

**Validation:** existing backend and Vue CI still pass. **Risk:** tool version conflicts (pin, upgrade on purpose). **Parallel:** 2.3 by app; 2.5 alongside.

## Phase 3: Design system foundation

**Objective:** one accessible component set for both apps. **Depends on:** Phase 2.

| Task | Pri | Done when |
|---|---|---|
| 3.1 Tokens, fonts, logo, accent switch | M | Values match current CSS; contrast checks pass |
| 3.2 shadcn setup and shared primitives | M | Keyboard, focus and axe tests pass; builds in Vite and Next |
| 3.3 App composites: field, data table, confirmation, page states | M | All states shown on a local component page |
| 3.4 Usage rules in `packages/ui/AGENTS.md` | S | UI review accepts them |

**Risk:** generic look (Phase 4 tests the direction before screens multiply). **Parallel:** primitives in batches with one owner for tokens.

## Phase 4: Interactive prototype

**Objective:** approve the experience before building it. **Depends on:** 3.1–3.3.

| Task | Pri | Done when |
|---|---|---|
| 4.1 Synthetic data, role and state switcher | M | No network calls; no real data |
| 4.2 Shell and both Home directions | M | Compared on desktop and phone |
| 4.3 Leads, lead record and thread | M | Keyboard and touch stage moves work |
| 4.4 Brand partner record, rewards, setup | M | Claim-to-approval task completes |
| 4.5 Onboarding, finance, media kit, Team concept | M | Scripted tasks complete |
| 4.6 Review sessions and decision log | M | **Gate G2:** your written approval |

**Risks:** endless iteration (allow two planned review rounds, then decide); prototype shows data no endpoint has (check each screen against the current controllers and note any gap). **Parallel:** 4.3 to 4.5 after 4.2.

## Phase 5: Lead Management vertical slice

**Objective:** prove the whole architecture on one production-quality module before scaling it. **Depends on:** G1, G2.

**Included:** sign-in, authenticator challenge, sign-out, workspace selection and switching, shell, lead list with filters and paging, lead record, create, edit, stage change. **Added by the owner on 2026-12-28 (Confirmed), before G3:** the Board/Table switch with dragging, opening on the board (task 5.9), and adding a lead in a dialog, as decided in the G2 review (task 5.10). **Left for Wave 1:** contact linking, bulk actions, onboarding start, Brand registration, registration and recovery, Google, MFA enrolment, invitations.

| Task | Pri | Done when |
|---|---|---|
| 5.1 Backend API-1 to API-4, 5a and 6, on shared route definitions (R3) with the workspace header (R13). Needs an approved Level 3 plan first | M | All [R3](phase-1-feasibility-report.md#recommendation-for-r3) and [R13](phase-1-feasibility-report.md#recommendation-for-r13) conditions and the [gates due before merge](phase-1-feasibility-report.md#remaining-validation-and-proposed-gates) met in one build; baseline suites unchanged; JSON-only sweep passes; tenancy and security reviews clean |
| 5.2 Contract pipeline in CI (C6) | M | All slice endpoints and scenarios recorded; drift in either direction fails CI |
| 5.3 HTTP client, error model, query defaults, session store | M | Every code in C6 handled; workspace captured per request |
| 5.4 Shell, routing, guards, sign-in, MFA challenge, workspace switch | M | Works end to end as each role; return path safe; lead redirects tested |
| 5.5 Lead list: filters, sort, paging, empty and error states | M | State survives reload, Back and link sharing; correct per-currency totals |
| 5.6 Lead create, edit and stage change | M | 422 errors map to fields; 409 keeps input; viewer is read-only on screen **and refused by Laravel**; duplicate submit creates one record |
| 5.7 Cache and invalidation | M | Each write refreshes exactly the affected queries; a failed optimistic move rolls back |
| 5.8 End-to-end, concurrency, accessibility and budget checks | M | Real Laravel and PostgreSQL; T1–T10 pass; no axe violations; Chromium and WebKit, desktop and mobile |
| 5.9 Lead board: Board/Table switch, dragging, one stage at a time on a narrow screen. Opens on the board, as the approved prototype | M | Mouse, touch and keyboard moves work; same conflict, refusal and order rules as the list; passes on a real Laravel |
| 5.10 Add a lead in a dialog over the open page, as the approved prototype | S | Typed text is kept as in the other forms; opens from the list, the board and the command menu |

Roles other than `owner` do not exist in real data, so the tests create synthetic admin, manager, member and viewer memberships.

**Gate G3: architecture validation.** All of these must hold:
1. No wrong-workspace read or write in T1–T10.
2. No new failure against the baseline, and Vue still works.
3. Contract checks catch a deliberate break on each side.
4. Slice endpoints run without Inertia output.
5. Performance budgets met, or changed with your agreement.
6. Security, tenancy and UI reviews have no open Critical or High finding.
7. A second agent builds one small lead screen using only the written conventions, without new patterns.
8. A written review lists what to keep, change or drop, with effort measured for later waves.

**If it fails:** fix and repeat the gate, or propose a recorded alternative for approval (another library, a narrower slice). No module work starts meanwhile.

**Risks:** slice grows (the left-for-Wave-1 list is fixed); auth edge cases (test first on real Laravel). **Parallel:** 5.1 and 5.3 first; then 5.4; then 5.5 and 5.6.

## Phase 6: Business modules

**Objective:** parity, delivered as complete slices. **Depends on:** G3. Contracts are written per slice, not in advance; each wave standardises only the endpoints it uses.

| Wave | Modules | Why in this order |
|---|---|---|
| 1 | Rest of F01 identity and F02 workspaces, rest of F04 leads, F05 contacts and reminders, F03 Partner/Professional Home | Completes entry and the confirmed product core; other modules refer to leads |
| 2 | F08 onboarding, F09 media kit, F06 templates, F07 automation | Completes the creator workflow |
| 3 | F10 partner hub, F11 sharing, F12 campaigns, F13 rewards, F14 setup, Brand Home | Needs leads; campaigns come before rewards |
| 4 | F15 finance, F16 plan, F17 privacy, F18 owner support consent | Owner-only and self-contained |
| 5 | F19 admin and operator support access, after API-8 | Internal users; Vue admin works meanwhile |

**Each slice:** backend gaps and recorded contracts → schemas and queries → screens with all states → permissions and read-only view → component tests → end-to-end journey → parity rows signed off.

**Done when (per module):**
- Every parity row is kept, or changed with your approval.
- Owner, admin, member and viewer behaviour is verified.
- Conflict, quota, paused and offline states work.
- Required contract scenarios are recorded; T1–T10 still pass; old URLs for the module redirect correctly.
- axe reports no violations; desktop and 390 px inspected.
- Backend suites still pass.

**Risks:** hidden behaviour in large Vue files (compare with the tagged app); finance precision (reuse the existing test cases). **Parallel:** up to three agents per wave on separate features. Waves 2 and 4 can overlap once Wave 1 merges. **Approval:** yours at the end of each wave.

## Phase 7: Marketing website

**Objective:** independent public site. **Depends on:** Phase 3 only.

| Task | Pri | Done when |
|---|---|---|
| 7.1 Site map, messaging and copy draft | M | You approve the copy; no unverified claims |
| 7.2 Design of Home and one audience page | M | You approve desktop and phone |
| 7.3 Build pages, metadata, sitemap, social images | M | Static build; budgets in Part E met |
| 7.4 Contact page with mail link | M | No form and no backend call. The endpoint in Part E waits for separate approval |
| 7.5 Legal pages and analytics | M | Text supplied by you; no tracking before a decision |

**Risks:** copy and legal text arrive late; launching before anyone can register. **Parallel:** fully independent of Phases 5 and 6. **Approval:** go-live.

## Phase 8: Quality assurance

**Objective:** show the portals are ready. **Depends on:** Waves 1–4.

| Task | Pri | Done when |
|---|---|---|
| 8.1 Full regression and parity audit | M | No unexplained parity gap |
| 8.2 Security and tenancy review | M | No open Critical or High finding |
| 8.3 Manual screen reader, 200%/400% zoom, native Safari | M | Closes M1-01 to M1-03 for React |
| 8.4 Performance and slow network | M | C8 budgets met |
| 8.5 Acceptance by Partner, Brand and Professional reviewers | M | **Gate G4:** signed off |

**Risk:** manual reviews need real devices and people; book them early. **Parallel:** 8.2 to 8.4.

## Phase 9: Infrastructure and readiness

**Objective:** deploy and roll back each part alone. **Depends on:** Phase 2; finishes before Phase 10.

| Task | Pri | Done when |
|---|---|---|
| 9.1 Dockerfiles and Nginx for both frontends | M | Deep links, API, kits and emailed links work locally |
| 9.2 React staging hostname | M | Runs beside Vue; memory within limits |
| 9.3 Upload limits | M | 2, 5 and 10 MB cases tested |
| 9.4 Change-aware builds and runbook | M | Marketing deploy leaves the app untouched |
| 9.5 Uptime, client errors and rollback drill | M | One frontend rolled back without touching Laravel |

**Risks:** staging memory; pending staging migrations and secret rotation (do both first, with your approval). **Parallel:** start 9.1 during Phase 5. **Approval:** every staging change.

## Phase 10: Cutover

| Task | Pri | Done when |
|---|---|---|
| 10a.1 Switch the staging app hostname to React, keep `/admin` on Vue | M | Smoke journeys, emails and Google sign-in pass |
| 10a.2 Observe and fix | M | Agreed period with no Critical defect; rollback is a routing change |
| 10a.3 M6 pilot acceptance on React, if R12 is confirmed at G3 | M | Pilot gates use React evidence |
| 10b.1 Switch `/admin` after Wave 5 and its review | M | Operators approve |
| 10b.2 Drop the web registration of the shared routes, then remove Vue and Inertia | M | `no-store` and referrer headers kept; URLs unchanged for React; PHP suites pass without Inertia |
| 10b.3 Rename `src/` to `backend/` | S | All references, ignores, hooks and deny rules verified |

**Rollback:** Vue stays deployable until 10b.2. Backend changes stay additive until then. **Approvals:** 10a, 10b and 10b.2 separately. Production remains a separate M6 decision.
