# WeavDash Planning

## Start here

- **Current state and next step:** [implementation handoff](shared/implementation-handoff.md).
- **All open, in-progress and deferred work:** [remaining tasks](shared/remaining-tasks.md).
- **Decisions:** [decisions](shared/decisions.md). **Staging record:** [staging deployment](shared/staging-deployment.md).
- **Earlier checkpoints:** [planning history](shared/history.md), moved verbatim from this page and the handoff on 2026-12-10.

Status: milestone-by-milestone implementation is authorized by the user. Development may proceed before pilot recruitment; pilot validation remains required before commercial launch.

## Document organization

**Confirmed (2026-11-08):** each milestone owns a folder containing its contracts, status, handoffs and evidence Markdown: `planning/<milestone>/<topic>.md`. For example, M2 pipeline planning is `planning/m2/pipeline-contract.md`; its verification reports sit in the same `m2/` folder. Follow this structure for future milestones, without repeating the milestone prefix in filenames. Shared topics and separate workstreams have their own folders below.

| Folder | Starting points |
| --- | --- |
| `m0/` | [Delivery backlog](m0/backlog.md) |
| `m1/` | [Status](m1/status.md), [manual acceptance](m1/manual-acceptance.md), [evidence](m1/evidence.md), [owner MFA contract](m1/owner-mfa-contract.md), [owner MFA evidence](m1/owner-mfa-evidence.md), [owner MFA handoff](m1/owner-mfa-handoff.md), [authenticator reset procedure (Proposal)](m1/owner-mfa-reset-procedure.md) |
| `m2/` | [Status](m2/status.md), [pipeline](m2/pipeline-contract.md), [contacts/reminders](m2/crm-contract.md), [templates](m2/outreach-template-contract.md), [evidence](m2/evidence.md) |
| `m3/` | [Status](m3/status.md), [onboarding/public presence](m3/onboarding-contract.md), [evidence](m3/evidence.md), [privacy contract](m3/privacy-contract.md), [PRIV-05 orphan report](m3/orphan-report-evidence.md) |
| `m3a/` | [Status](m3a/status.md), [portal contract](m3a/portal-contract.md), [handoff](m3a/implementation-handoff.md), [UI alignment](m3a/ui-alignment.md), [evidence](m3a/evidence.md), [media kit enquiry form (D50) proposal](m3a/kit-contact-proposal.md) and [evidence](m3a/kit-contact-evidence.md) |
| `m4/` | [Status](m4/status.md), [finance contract](m4/finance-contract.md), [evidence](m4/evidence.md) |
| `m5/` | [Status](m5/status.md), [notification contract](m5/notification-contract.md), [evidence](m5/evidence.md), [recovery](m5/recovery-contract.md), [recovery evidence](m5/recovery-evidence.md) |
| `m6/` | [Status](m6/status.md), [readiness contract](m6/readiness-contract.md), [monitoring contract](m6/monitoring-contract.md), [monitoring evidence](m6/monitoring-evidence.md), [release candidate evidence](m6/candidate-evidence.md), [M6-05 security review plan](m6/security-review-plan.md) and [evidence](m6/security-review-evidence.md) |
| `m7/` | [Status](m7/status.md), [campaign brief contract](m7/campaign-brief-contract.md), [evidence](m7/campaign-brief-evidence.md), [lead link proposal](m7/campaign-lead-link-proposal.md) |
| `m8/` | [Status](m8/status.md), [incentives contract](m8/incentives-contract.md) and [evidence](m8/incentives-evidence.md), [Partner setup contract](m8/partner-setup-contract.md) and [evidence](m8/partner-setup-evidence.md), [enablement proposal](m8/enablement-proposal.md), [incentives proposal](m8/incentives-proposal.md) |
| `shared/` | [Current handoff](shared/implementation-handoff.md), [email design](shared/email-design.md), [remaining tasks](shared/remaining-tasks.md), [CI flakes evidence](shared/ci-flakes-evidence.md), [roadmap](shared/implementation-roadmap.md), [decisions](shared/decisions.md), Brand lead visibility [contract](shared/brand-lead-visibility-contract.md) and [evidence](shared/brand-lead-visibility-evidence.md), [command dialog evidence](shared/command-dialog-evidence.md), Partner redesign [plan](shared/partner-redesign-plan.md) and [evidence](shared/partner-redesign-evidence.md); project-wide architecture and requirements follow the reading order below |
| `administration/` | [Contract](administration/contract.md), [design handoff](administration/design-handoff.md), [console evidence](administration/console-evidence.md), [compact Overview and Accounts](administration/compact-console-evidence.md), [compact lists](administration/compact-lists-evidence.md), [compact Plans, Assignments and Support access](administration/compact-entitlements-evidence.md), [compact Platform access](administration/compact-platform-access-evidence.md), [compact Brand and Privacy requests](administration/compact-review-queues-evidence.md), [compact Jobs and health and Data cleanup](administration/compact-operations-cleanup-evidence.md), [follow-ups: closure cancellation confirmation and paged Platform access](administration/admin-followups-evidence.md), [compact detail pages pilot](administration/compact-detail-pilot-evidence.md), [compact detail pages](administration/compact-detail-pages-evidence.md), [small fixes](administration/small-fixes-evidence.md), [follow-up evidence](administration/follow-up-evidence.md), [browser tests split](administration/browser-split-evidence.md), [suspension rules](administration/suspension-proposal.md), [next-session handoff](administration/implementation-handoff.md), Brand approval [contract](administration/brand-approval-contract.md), [evidence](administration/brand-approval-evidence.md) and [handoff](administration/brand-approval-handoff.md) |
| `revamp/` | [Status and file map](revamp/status.md), [Claude Partner design brief](revamp/task-prompts/partner-design-audit.md), [overview](revamp/overview.md), [roadmap](revamp/roadmap.md), [parity register](revamp/parity.md), task 5.1 [plan](revamp/task-5-1-plan.md) and [evidence](revamp/task-5-1-evidence.md): React and marketing rebuild (D51) |
| `professional/` | [Status](professional/hub-status.md), [contract](professional/hub-contract.md), [UI handoff](professional/ui-handoff.md), [Hub redesign evidence](professional/hub-ui-evidence.md), [Automation evidence](professional/automation-evidence.md), [Finance evidence](professional/finance-evidence.md) |

The [evidence index](evidence.md) lists verification Markdown in these folders. Non-image verification artifacts remain under `planning/evidence/`; historical evidence images were removed at the user’s request. New evidence retains concise text records and no screenshots by default. This organization changes document locations only; milestone scope, decisions and acceptance gates remain unchanged. Older flat-path references in external skills should be resolved through this index.

## Reading order

1. [Project overview](shared/project-overview.md): business concept, evidence, and source-access limitations.
2. [Requirements and gap analysis](shared/requirements.md): PDF requirements, mockup additions, and inconsistencies.
3. [Architecture](shared/architecture.md): approved stack, service boundaries, and durable automation.
4. [Database design](shared/database-design.md): tenancy, sharing, entities, and integrity rules.
5. [API design](shared/api-design.md): proposed endpoints and security contracts.
6. [Authentication and subscriptions](shared/auth-and-subscriptions.md): identity, permissions, and commercial packaging.
7. [MVP scope](shared/mvp-scope.md): launch boundary and deferred capabilities.
8. [Implementation roadmap](shared/implementation-roadmap.md): dependencies, acceptance gates, and testing.
9. [Deployment and operations](shared/deployment-and-operations.md): development VPS and production transition.
10. [Decisions for approval](shared/decisions.md): open business and architectural questions.
11. [M0 delivery backlog](m0/backlog.md): implementation sequence, acceptance checks, and readiness gates.

## Evidence labels

- **PDF**: business-plan requirement; page and section references appear throughout.
- **Mockup**: source-observed concept, UI, or behavior; not evidence of a working backend.
- **Confirmed**: explicit user decision in this conversation.
- **Proposal**: technical recommendation requiring review.
- **Assumption / Open**: unresolved input; must not silently become a requirement.

Confirmed launch scope: creator pipeline and brand onboarding first, with manual payment reconciliation initially. Confirmed stack: Laravel/PHP, Vue 3 + TypeScript + Inertia.js, Tailwind CSS + shadcn-vue (frozen; React replaces it under [D51](shared/decisions.md#d51--frontend-rebuild-in-react)), PostgreSQL with RLS, Redis/Laravel queues and scheduler, Docker Compose, and GitHub Actions. Cloudflare R2 is confirmed for staging and production object storage ([D41](shared/decisions.md#d41--cloudflare-r2-for-staging-and-production)); production configuration and acceptance remain open. Development sizing starts with an estimated 2 vCPU / 4 GB RAM / approximately 80 GB SSD; provision after measurement and budget review. Other defaults remain proposals. The PDF is the primary business source. Its prices, market claims, targets, and regulatory statements are working assumptions, not independently verified facts.

See the [M3A implementation handoff](m3a/implementation-handoff.md) for approved D23 login designs, registration and relationship lifecycle, feature states, execution order and next-chat instructions.
