**Partner workspace redesign in Vue, step B1 (2027-01-02):** [plain page names and no dead cards on Leads: changes, checks and unverified gates](shared/partner-redesign-evidence.md). Not deployed.

**Command dialog in the Vue portals (2026-12-31):** [approved exception to the Vue freeze: behaviour, files, checks and unverified gates](shared/command-dialog-evidence.md). Not deployed.

**Frontend rebuild task 5.10 (2026-12-29):** ["Add a lead" as a dialog in the React app: differences from the prototype, checks, planted faults and open points](revamp/task-5-10-evidence.md).

**Frontend rebuild task 5.7 (2026-12-27):** [stage change from the lead list, cache and invalidation in the React app: checks, planted faults, journeys on a running Laravel and open points](revamp/task-5-7-evidence.md).

**Frontend rebuild task 5.8, live part (2026-12-27):** [lead screens and T1–T10 of the React app on a running Laravel: journeys, faults found, planted faults and open points](revamp/task-5-8-live-evidence.md).

**Frontend rebuild task 5.4 (2026-12-27):** [shell, sign-in and route protection of the React app: checks, journeys on a running Laravel, planted faults and open points](revamp/task-5-4-evidence.md).

**Frontend rebuild task 5.5 (2026-12-27):** [lead list with filters, order and paging in the React app: checks, planted faults and open points](revamp/task-5-5-evidence.md).

**Frontend rebuild task 5.6 (2026-12-27):** [lead page, adding, editing and stage change in the React app: checks, planted faults and open points](revamp/task-5-6-evidence.md).

**Frontend rebuild task 5.3 (2026-12-26):** [HTTP client, error model, query defaults and session store of the React app: checks, planted faults and open points](revamp/task-5-3-evidence.md). Not checked against a running Laravel.

**Frontend rebuild task 5.2 (2026-12-26):** [recorded contracts of the 12 open endpoints, checked against the backend and the client schemas](revamp/task-5-2-evidence.md). The pull request has the hosted run.

**Frontend rebuild task 5.1 (2026-12-26):** [backend for the first React screens: `/api/app`, workspace header, suites, running-server check, negative controls and review findings](revamp/task-5-1-evidence.md). All local gates pass; not deployed.

**Frontend rebuild baseline (2026-12-15):** [suite results, known failures and runtime checks at `pre-frontend-revamp`](revamp/baseline-evidence.md). Disposable local stack.

**Frontend rebuild Phase 1 (2026-12-19):** [feasibility report](revamp/phase-1-feasibility-report.md). Gate G1 approved ([decision](shared/decisions.md#gate-g1-decision-2026-12-19)).

**Frontend rebuild Phase 2 (2026-12-19):** [CI exceptions for cyrusmanatad/prm#206 and cyrusmanatad/prm#213, hosted CI controls, WebKit instability and initial size baselines](revamp/phase-2-evidence.md).

**Frontend rebuild spike S1 (2026-12-18):** [API routing options A and C against a running disposable server, suites per option](revamp/spikes-evidence.md#s1-api-routing). [Evidence limitations](revamp/spikes-evidence.md#evidence-limitations), with the original raw results [recovered later](revamp/spikes-evidence.md#original-evidence-recovered). [Recovery build of option C](revamp/spikes-evidence.md#s1-recovery-option-c-foundation): 322 live checks pass, scan-pending denial confirmed.

**Frontend rebuild spike S2 (2026-12-18):** [workspace isolation under concurrency](revamp/spikes-evidence.md#s2-workspace-isolation): option 1 fails T2; option 2 failed as first built (wrong-workspace one-time link) and passes after a mandatory fix.

**Frontend rebuild spike S3 (2026-12-18 and 2026-12-19):** [recorded contracts](revamp/spikes-evidence.md#s3-contract-generation): passed; 34 fixtures identical on two calendar days and two computers.

**Frontend rebuild spike S4 (2026-12-18):** [dependency set: strict pnpm install, type check, lint, tests, both builds and keyboard drag pass; pinned set for G1](revamp/spikes-evidence.md#s4-dependency-set). [Follow-up](revamp/spikes-evidence.md#follow-up-2026-12-18): emulated touch and form validation pass.

**Google sign-in (2026-11-30)** — [local verification and staging gates](m1/google-sign-in-evidence.md).

**Profile and payout redesign (2026-12-06):** [grouped details, preferred payout method, Kit tab removal, checks and visual findings](shared/profile-payout-evidence.md). Local stack only; not deployed.

**Portal sidebar type and density (2026-12-06):** [14px labels, 36px desktop rows, 256px width, 1664px content cap, checks and measurements](shared/sidebar-density-evidence.md). Local stack only; not deployed.

**Collapsed sidebar width (2026-11-30):** [page width and pipeline cap with a collapsed sidebar, measurements and journeys](shared/collapsed-sidebar-evidence.md). Local stack only; not deployed.

**Media kit enquiry form (2026-12-06):** [D50: switch, contact page, capture limits, checks and unverified gates](m3a/kit-contact-evidence.md). Local stack only; not deployed.

**Media kit portfolio images (2026-11-30):** [D48 part 2: upload, re-encoding, serving, checks and unverified gates](m3a/media-kit-templates-evidence.md#part-2-portfolio-images). Local stack only; not deployed.

**Media kit templates (2026-11-30):** [D48 part 1: templates, structured sections, projection, checks and unverified gates](m3a/media-kit-templates-evidence.md). Local stack only; not deployed.

**Home layout (2026-11-29):** [user design built with fixes: grouping, totals badge, filters, right column, accessibility fix, checks and unverified gates](shared/home-layout-evidence.md). Local stack only; not deployed.

**UI review wave 4 (2026-11-29):** [Partner hub roster (D46): columns, menu, sorting, search, acceptance, journeys and unverified gates](shared/ui-review-wave-4-evidence.md). Local stack only; not deployed.

**UI review wave 3 (2026-11-29):** [Home Needs attention: server fields, rows, acceptance, journeys, visual findings and unverified gates](shared/ui-review-wave-3-evidence.md). Local stack only; not deployed.

**UI review wave 2 (2026-11-29):** [changes, deviations, commands, browser journeys, visual findings and unverified gates](shared/ui-review-wave-2-evidence.md). Local stack only; not deployed.

**UI review wave 1 (2026-11-29):** [changes, shared component additions, deviations, commands, browser journeys and unverified gates](shared/ui-review-wave-1-evidence.md). Local stack only; not deployed.

**Partner setup (2026-11-29)** — [tests, PostgreSQL acceptance, browser journeys, visual checks and deployment notes](m8/partner-setup-evidence.md) for D45 Part A.

**Campaign briefs (2026-11-28)** — [local verification of draft creation, sharing and relationship-scoped access](m7/campaign-brief-evidence.md). Incentives and campaign lead links: [tests, PostgreSQL acceptance, browser journeys and visual checks](m8/incentives-evidence.md). Campaigns and Incentives **Mockup** checks: [rendering, flows and accessibility](shared/campaigns-incentives-mockup-review.md#verification).

**Brand Partner detail design preparation (2026-11-25):** [source review scope and mockup-first verification plan](shared/brand-partner-detail-mockup-handoff.md#handoff-preparation-verification). **Mockup** (approved 2026-11-26) review: [inspection outcome, critique, mapping and prototype checks](shared/brand-partner-detail-mockup-review.md#verification). The live record was not inspected (login). Implementation evidence: [tests, PostgreSQL acceptance, browser journeys and visual checks](shared/brand-partner-record-evidence.md).

**Portal header alignment review (2026-11-24):** [source findings and correction acceptance gates](shared/portal-header-alignment-handoff.md#planning-verification). Implementation evidence: [layout, tests and header inspection across experiences and palettes](shared/portal-header-alignment-evidence.md).

**Personal accent planning (2026-11-24):** [scope, inspected integration points and planned two-palette checks](shared/appearance-preference-handoff.md#planning-verification). Implementation evidence: [persistence, tokens, tests and two-palette inspection](shared/appearance-preference-evidence.md).

**Portal navigation and Home planning review (2026-11-24):** [handoff, source inventory, Main desktop/mobile observations and planned acceptance gates](shared/portal-navigation-home-handoff.md#planning-verification). Implementation evidence: [shell, Home, tests and visual inspection](shared/portal-navigation-home-evidence.md).

**Owner MFA enforced in CI (2026-11-23):** [enforced browser run in every clean-setup job, code-timing fix, reset procedure proposal](m1/owner-mfa-evidence.md#enforced-browser-run-and-ci-2026-11-23). Local Chromium; CI pending.

**Release candidate `9a65301` (2026-11-23):** [CI run and job IDs, test counts and coverage for M1-05 and the CI part of M6-08](m6/candidate-evidence.md). Not deployed; drills and native Safari remain open.

**PRIV-05 upload reconciliation (2026-11-23):** [report-only orphan, missing and held upload findings, daily run, admin card, tests and gates](m3/orphan-report-evidence.md). Local stack only; not deployed.

**Intermittent CI failures (2026-11-23):** [causes from run evidence and the test, build and wait fixes](shared/ci-flakes-evidence.md). Local Chromium plus PR CI.

**Administration small fixes (2026-11-23):** [44px toast close button, Platform access own-row note, ADM register notes](administration/small-fixes-evidence.md). Local stack only; not deployed.

**Compact administration detail pages (2026-11-29):** [remaining eight detail pages, AdminCard, support end dialog, commands and unverified gates](administration/compact-detail-pages-evidence.md). Local stack only; not deployed.

**Compact administration detail pages, pilot (2026-11-28):** [Account and Workspace header, tiles, fact cards, access rows in dialogs, commands and unverified gates](administration/compact-detail-pilot-evidence.md). Local stack only; not deployed.

**Administration follow-ups (2026-11-27):** [Workspaces test fix, Cancel-first confirmation for cancelling a verified closure, paged Platform access, commands and unverified gates](administration/admin-followups-evidence.md). Local stack only; not deployed.

**Compact administration Jobs and health and Data cleanup (2026-11-26):** [health tiles, cleanup batch status and dialogs, backend latest dry run, commands, rendering findings and unverified gates](administration/compact-operations-cleanup-evidence.md). Local stack only; not deployed.

**Compact administration Brand and Privacy requests (2026-11-25):** [status chips, privacy summary and drawer, backend counts, commands, rendering findings and unverified gates](administration/compact-review-queues-evidence.md). Local stack only; not deployed.

**Compact administration Platform access (2026-11-24):** [operators card, row menu, access dialog, commands, rendering findings and unverified gates](administration/compact-platform-access-evidence.md). Local stack only; not deployed.

**Compact administration Plans, Assignments and Support access (2026-11-24):** [change, backend counts, commands, rendering findings and unverified gates](administration/compact-entitlements-evidence.md). Local stack only; not deployed.

**Compact administration lists (2026-11-23):** [Workspaces, Notifications and Audit: change, backend counts, commands, rendering findings and unverified gates](administration/compact-lists-evidence.md). Local stack only; not deployed.

**Administration browser tests split (2026-11-22):** [independent tests, TOTP reuse, grant teardown, commands and timings](administration/browser-split-evidence.md). Test-only; local disposable stack.

**Compact administration Overview and Accounts (2026-11-22):** [change, backend counts and names, commands, rendering findings and unverified gates](administration/compact-console-evidence.md). Local stack only; not deployed.

**M3-02 PRIV-03 (2026-11-20):** [Closure verification and handoff](m3/closure-evidence.md), following export commit `64b1a6f`.

**M3-02 export verification (2026-11-20):** [implementation, PostgreSQL/role/concurrency checks, archive/cleanup tests and desktop/mobile findings](m3/privacy-evidence.md), supporting the approved [privacy contract](m3/privacy-contract.md). Local disposable environments only; PRIV-03–PRIV-06 and release/deployment gates remain open.

**Email design (2026-11-18):** [shared HTML presentation, rules, commands, rendering findings and unverified client gates](shared/email-design.md). Local disposable stack only; not deployed.

**M5/M6 continuation (2026-11-18):** [seeder/CI repairs, budget enforcement, framework log redaction and synthetic database/document/key restore](m6/readiness-evidence.md); [budget targets and rollout gates](m5/sending-budget-proposal.md); [provider receipt/link trial](m5/provider-delivery-evidence.md). Local fixes are not deployed; no production acceptance.

**Brand lead visibility (2026-11-18):** [commands, results, rendering findings, unverified gates and staging runbook](shared/brand-lead-visibility-evidence.md) for the [contract](shared/brand-lead-visibility-contract.md). Local disposable stacks only; not deployed. The earlier [handoff](shared/brand-lead-visibility-handoff.md) was a documentation-only review.

**Staging bar removed (2026-11-21):** the site-wide staging bar is gone at the user's request; upload pages keep their own unscanned-file notices. See [evidence](shared/staging-banner-evidence.md).

**Staging presentation dataset (2026-11-18):** [provisioning, PostgreSQL isolation, backups and desktop/mobile verification](shared/staging-presentation-evidence.md).

**M5 small-screen acceptance (2026-11-17):** the phone-width checks carried to Claude for M5-02 to M5-06 passed locally in Chromium at 390 and 320 px after small touch-target and readability fixes; see the [small-screen evidence](m5/small-screen-evidence.md). Provider delivery (M5-09) and inherited manual reviews remain open.

**Brand workspace approval (2026-11-18):** [implementation, commands, rendering findings, rollout dry run and unverified gates](administration/brand-approval-evidence.md). Local disposable stack only; not deployed.

**Administration enrollment QR code (2026-11-17):** [B7 implementation and verification](administration/enrollment-qr-evidence.md). Local disposable stack only.

**Administration follow-up (2026-11-17):** [paused label, skipped work, date filters, overview items, journey investigation and gates](administration/follow-up-evidence.md). Local disposable stacks only.

**Administration console (2026-11-16):** [implementation, commands, rendering findings and unverified gates](administration/console-evidence.md). Local disposable stack only.

**M5-09 preparation (2026-11-14):** [matrix, proposed limits and runbook](m5/provider-delivery-acceptance.md); [preflight evidence and pending gates](m5/provider-delivery-evidence.md). The controlled-recipient trial is authorized and staging has been updated to `c13e960`; receipt/link trials are in progress. Production budgets stay open.

**PR #16 merged (2026-11-14):** recovery implementation and CI repair are complete on `main` at `c13e960`. See [repair scope and verification](m5/ci-repair-evidence.md). Next: M5-09 provider delivery/link-opening acceptance and actual budget approval; M5/M6 advancement remains gated.

**M5-10 recovery (2026-11-12):** [synthetic recovery results and environment](m5/recovery-evidence.md), with the [recovery contract](m5/recovery-contract.md). Local synthetic gates passed; provider/production/release acceptance remains separate.

**Staging R2 deployed (2026-11-09):** private onboarding attachments now use Cloudflare R2 bucket `weavdash`; local development remains local. Existing attachment copied and checksum-verified after backup; live upload/removal, authorization, scan-state guards, desktop/mobile journeys and container-replacement persistence passed. See [migration/recovery](shared/staging-r2-storage.md) and [verification / remaining gates](shared/staging-r2-evidence.md). Existing staging fixes are included; dependency advisories and inherited release gates remain open.

# Verification evidence

**Staging review resolved locally (2026-11-09):** the [full review comments, resolutions and validation](shared/staging-review.md) record both P2 fixes, feature/PostgreSQL/browser/proxy checks and passing formatting/types/build/Pint. No deployment occurred; remote validation remains pending a separately authorized rollout.

**Confirmed (2026-11-08):** organize new evidence by milestone and retain concise Markdown records. Screenshots are temporary inspection files, removed after review unless retention is explicitly requested. Existing reports and reference assets remain historical evidence; this convention does not change their original scope or acceptance status.

## Report locations

Verification Markdown lives beside its milestone's implementation topics:

- Milestone summary: `planning/m1/evidence.md`.
- Topic report: `planning/m5/schedules-evidence.md`, beside `schedules-contract.md`.
- Cross-milestone report: `planning/shared/<topic>-evidence.md`.
- Separately approved workstream: `planning/professional/<topic>-evidence.md` or its corresponding workstream folder.

Follow the [planning index](README.md#document-organization) for new milestones. Use descriptive lowercase hyphenated topic names without repeating the milestone prefix. Add reports to this index and link them from the relevant status/handoff. Record date, tested revision/working-tree scope, commands, results, visual inspection findings and viewport sizes where relevant, and remaining gates. Reference lengthy text logs when needed; avoid duplicating them across reports.

**Organization update (2026-11-08):** all existing planning and evidence Markdown topics have moved to their owning milestone/workstream folders, and repository links have been updated. Non-Markdown historical artifacts remain in `planning/evidence/`; the reports' relative links point to those original files. This supersedes the earlier evidence-only folder convention. No evidence images or logs were deleted, and no milestone acceptance changed. Documentation verification passed: 73 relocations, 1,188 local Markdown links with no broken links or stale repository paths, all 74 planning documents reachable from the planning index, and `git diff --check`. Application tests were not rerun for this documentation-only reorganization.

## Milestone reports

| Milestone | Evidence |
| --- | --- |
| M1 — foundation | [Account, workspace, security and setup verification](m1/evidence.md); [workspace-owner MFA](m1/owner-mfa-evidence.md) |
| M2 — creator CRM | [CRM verification](m2/evidence.md) |
| M3 — onboarding and public presence | [Onboarding and public-presence verification](m3/evidence.md) |
| M3A — connected portals | [Portal verification](m3a/evidence.md), [reference inventory](m3a/reference-evidence.md), [brand avatar](m3a/brand-avatar-evidence.md), [Partner navigation](m3a/partner-navigation-evidence.md) |
| M4 — finance and entitlements | [Finance verification](m4/evidence.md) |
| M5 — automation and notifications | [Milestone overview](m5/evidence.md), [onboarding email](m5/onboarding-email-evidence.md), [onboarding lifecycle](m5/onboarding-lifecycle-evidence.md), [schedules](m5/schedules-evidence.md), [scheduled delivery](m5/scheduled-delivery-evidence.md), [follow-up drafts](m5/follow-up-drafts-evidence.md), [logged replies](m5/logged-reply-evidence.md), [approval invalidation](m5/approval-basis-evidence.md), [delivery operations](m5/delivery-operations-evidence.md), [four-space formatting](m5/four-space-formatting-evidence.md) |

## Workstream and shared reports

These now sit with their owning milestone/workstream topics. Their inclusion here does not claim completion of a milestone or release gate.

| Area | Evidence |
| --- | --- |
| Professional | [Hub and subscriptions](professional/hub-evidence.md), [UI and pipeline panels](professional/ui-evidence.md), [Hub redesign](professional/hub-ui-evidence.md), [Automation and approvals](professional/automation-evidence.md), [Finance](professional/finance-evidence.md) |
| Partner tools | [Media kit and formatted introduction](m3a/media-kit-evidence.md) |
| Partner tools | [Outreach templates](m3a/outreach-templates-evidence.md) |
| Partner tools | [Onboarding requests](m3a/onboarding-requests-evidence.md) |
| Partner tools | [Brand sharing](m3a/brand-sharing-evidence.md) |
| Partner tools | [Workspaces and account security](m3a/workspaces-evidence.md) |
| Partner tools | [Account menu consistency](m3a/account-menu-evidence.md) |
| Partner tools | [Add lead](m3a/add-lead-evidence.md) |
| Partner tools | [Lead drawer](m3a/lead-drawer-evidence.md) |
| Partner tools | [Lead activity tab](m3a/activity-tab-evidence.md) |
| Partnerships | [Brand join links](m3a/brand-join-links-evidence.md) |
| Partnerships | [Brand hub invitations](m3a/invitations-evidence.md) |
| Partnerships | [Brand lead registrations](m3a/lead-registrations-evidence.md) |
| Partnerships | [Table controls and partner avatars](m3a/table-controls-evidence.md) |
| Partnerships | [Compact partner pipeline](m3a/pipeline-compact-evidence.md) |
| Partner tools | [Compact contacts and reminders](m3a/crm-compact-evidence.md) |
| Pipeline | [Filtering and responsive repair](m2/pipeline-repair-2026-10-25-evidence.md), [drag interactions](m2/pipeline-drag-evidence.md) |
| CRM | [Contacts and reminders repair](m2/crm-repair-2026-10-25-evidence.md) |
| Shared interactions | [Confirmation dialogs](shared/confirmation-modals-evidence.md), [notification feedback](shared/notification-feedback-2026-10-25-evidence.md) |
| Visual reviews | [October 24 review](shared/ui-review-2026-10-24-evidence.md), [October 25 plan review](shared/ui-plan-review-2026-10-25-evidence.md), [UI refinement](shared/ui-refinement-2026-10-25-evidence.md), [portal reference review](shared/portal-reference-review-2026-10-26-evidence.md) |
| Branding | [Favicon](shared/favicon-evidence.md) |
| Monitoring | [M6-03 first slice](m6/monitoring-evidence.md), [second slice](m6/monitoring-evidence.md#second-slice-memory-and-slow-statements-2026-12-12), [third slice](m6/monitoring-evidence.md#third-slice-long-held-transactions-2026-12-12) |
| Security review | [M6-05 slice 1: database audit and suite baseline](m6/security-review-evidence.md#slice-1-database-audit-and-suite-baseline-2026-12-12) |

- [Staging deployment and verification](shared/staging-deployment.md) — registration, private uploads, email, data-preserving staging rename, resource trial and recovery.
- [Staging domain and email verification](shared/staging-domain-and-email-evidence.md) — canonical hostname, origin TLS, legacy redirect, corrected Brevo DNS conflict and user-confirmed password-reset email receipt (2026-11-23).

### Partner design brief

2027-01-02 · [Claude handoff](revamp/task-prompts/partner-design-audit.md) · base `77a48f00`. Documentation only. Checked all 12 sections, four viewport widths, reference paths and Markdown links with `pnpm check:links` and a local content check. Rendered UI and Claude Design access remain unverified.
