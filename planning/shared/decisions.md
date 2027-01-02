# Decisions for Approval

## Recorded decisions

**D01 — Confirmed:** creator pipeline and brand onboarding are the first release; manual payment reconciliation initially. Automated transfers and attribution are not launch prerequisites.

**D02 — Confirmed:** Laravel/PHP backend with Vue 3, TypeScript, Inertia.js, Tailwind CSS and shadcn-vue; PostgreSQL with tenant RLS; Redis with Laravel queues and scheduler; Docker Compose and GitHub Actions. Vite builds frontend assets. Previous NestJS/React/BullMQ proposals are superseded. This is stack approval and an instruction to update planning documents, not permission to implement code. **Partly superseded (2026-12-15):** [D51](#d51--frontend-rebuild-in-react) replaces Vue, Inertia.js and shadcn-vue with React for new frontend work; the rest stands.

**D04 — Direction recorded:** size the development OVH VPS to project needs. Initial planning recommendation is 2 vCPU / 4 GB RAM / approximately 80 GB SSD; consider 8 GB for shared/heavier development. Private uploads use a Laravel filesystem disk; the provider choice is superseded by D41 (Cloudflare R2 for staging and production). No capacity guarantee or provider purchase is approved.

## Major open questions

| ID | Decision needed | Recommendation / consequence |
|---|---|---|
| D03 | Future sharing beyond the initial invitation scope? | D15 confirms free invited participation and explicit resource-scoped sharing. Creator contacts/notes/rates remain private; directory publication is opt-in. |
| D04 | Final development VPS plan, storage location, and production budget/region? | D41 confirms Cloudflare R2 as the storage provider. Finalize production storage location/configuration and budget. Confirm OS/disk/headroom before purchase; choose production hosting after pilot measurement. |
| D05 | Repeat/lost deal lifecycle and future automatic triggers? | D20 confirms explicit Start onboarding with no automatic stage trigger. Further deal lifecycle/automatic transition rules remain open. |
| D06 | What is paid at launch, and have 20–30 committed pilots been recruited? | Start with useful free/pilot entitlements; validate creator pricing before self-serve billing. Define “10 active brands,” grace/downgrade, and trial policy. |
| D07 | Must MVP issue real tax invoices/e-sign contracts, or track records/drafts? | Draft/manual records first; accountant-reviewed invoice issuance and integrated signatures later. This narrows PDF Phase 1 and needs explicit approval. |
| D08 | Is AI pitch drafting a release requirement, and what provider/budget is acceptable? | Optional consent-based pilot behind a flag; template/manual workflow remains usable. **Confirmed (2026-12-01):** Anthropic is the AI provider for WeavDash. Claude Haiku 5.5 is the selected model for the pitch-drafting pilot. The [per-generation consent flow](#d08-pitch-drafting-consent) is approved. Data processing terms and budget remain open. |
| D09 | MFA enrollment/recovery, admin coverage, and later enterprise federation provider? | Password/session login is confirmed (D15); require MFA for platform operators and workspace owners before production (D18). Enforcement implementation remains pending. Select federation only when enterprise needs justify it. |
| D10 | Which actions may run without approval? | No automatic external pitches/contracts/financial actions initially; explicit user commands may send an invite. Start with named reminder templates, not rule builder. |
| D11 | Production retention/deletion, document purposes and jurisdiction? | D20 limits initial collection to business/contact/email/website/brief and excludes tax IDs, permits and shipping. Production retention/deletion and future sensitive collection remain open. The 2026-11-20 [M3-02 contract](../m3/privacy-contract.md#policy-decisions-for-approval) records approved product policy under D40; business jurisdiction, class-specific retention periods, processor verification and implementation remain open. |
| D12 | Later payout funds flow, provider permissions, fees, and attribution rules? | No custody in MVP. Before Phase 2/3 define merchant/payee ownership, payout approvals, unknown outcomes, return windows, link-vs-code precedence, and dispute process. No provider capability/approval is assumed. |

## Implementation authorization

**D13 — Confirmed:** the user authorized implementation one milestone at a time. This supersedes earlier planning-only restrictions, including the historical qualification in D02. Local scaffolding, dependency installation, application code, and verification are authorized within the approved stack. Hosting purchases, live integrations, and production deployment are not part of this instruction.

**D14 — Confirmed:** proceed with development before recruiting the planned 20–30 pilots; validate with pilots later. Pilot recruitment is not a prerequisite for M1. Commercial readiness still requires pilot evidence and business decisions.

**D15 — Confirmed initial defaults:** invited brands participate free through explicit resource-scoped sharing; creator notes/contacts/rates remain private. Financial features track drafts/manual records, with real tax issuance and integrated signatures deferred. AI is optional. Use Laravel password/session login. External actions require approval; an explicit user command may send an invitation. These settle the initial recommendations in D03, D07, D08, D09, and D10, but not provider budgets, production MFA policy, or commercial pricing.

**D16 — Confirmed:** keep the complete Laravel application and its dependencies, tests, build tools, and environment files in `src/`. Documentation/reference directories remain outside `src/`. Repository-level orchestration and GitHub workflow configuration remain at the root. This layout change does not expand M1 scope. **Partly superseded (2026-12-15):** [D51](#d51--frontend-rebuild-in-react) replaces the single-folder rule for the new frontends, which live in `apps/` and `packages/`. Laravel stays in `src/` until after cutover.

**D17 — Confirmed:** Docker targets stable PHP 8.5 using `php:8.5-cli-bookworm`. Builds pull current base images; the Redis extension is pinned to 6.3.0. The Composer minimum remains PHP 8.3 for local compatibility; this includes PHP 8.5. Container build/runtime verification remains required before M1 acceptance.

**D18 — Confirmed (2026-10-18):** require MFA for platform operators and workspace owners before production. This records the user-approved policy; MFA enrollment, challenge/recovery flows, and enforcement are not yet implemented or tested.

**D19 — Confirmed (2026-10-18):** the user authorized moving on to M2 while manual screen-reader, full browser zoom, and native Safari reviews remain pending. This permits continued development; it does not claim M1 manual acceptance, waive those release checks, or authorize production deployment. Carry the pending reviews across milestones.

**D20 — Confirmed (2026-10-18):** the user requested finishing M2 and then completing M3. M3 starts through an explicit “Start onboarding” action with no automatic stage trigger. Initial onboarding collects only business/contact name, business email, website and collaboration brief; tax IDs, permits and shipping details are excluded. This settles the initial D05 trigger and D11 collection boundary, not production retention/legal policy. Carried-forward manual release checks remain pending; development may proceed, but this request does not satisfy those checks or authorize production deployment or external messages.

Unanswered product recommendations remain proposals. Provider selection, sensitive-data collection, real invoice issuance, and external automation must be resolved before dependent features. See [M0 delivery backlog](../m0/backlog.md).

## Remaining inspection work

When localhost and browser tooling become available, inspect all seven boards at desktop/mobile widths; exercise state demonstrations; collect console/network errors; verify font/SVG rendering, contrast, focus order, keyboard navigation, and form behavior. Update the gap analysis with observed runtime evidence. Do not label current source inspection as a visual audit.

## Connected portals and exact UI

**Partly superseded (2026-12-15):** [D51](#d51--frontend-rebuild-in-react) removes the exact-reference UI rule in D21–D24, D46 and D47 for the React application. Their business, sharing and privacy rules stand, and they still describe the frozen Vue application.

**D21 — Confirmed (2026-10-21):** the brand partner table and partner My leads page represent the same brand–creator relationships. Provide separate brand and partner login pages using one identity system, membership-based context selection, and explicit relationship sharing without exposing creator-private CRM data. Reproduce the exact UI from `~/weavdash_assets/weavdash/partner-my-leads.html` and `brand-partner-hub.html`, including their assets and responsive layouts. Palette-only alignment is insufficient. The two dashboard references do not supply login-page designs. This turn authorizes planning/documentation updates only; no application implementation begins. See [portal UI alignment](../m3a/ui-alignment.md) for confirmed requirements, proposed M3A sequencing, visual gates and stage presentation (subsequently settled by D22). This brings basic relationship/hub UI planning forward from M8; advanced PRM, payouts and other backend dependencies remain phased.

The live Partner hub roster columns are revised by [D46](#d46--partner-hub-roster-shows-measured-columns-only) (2026-11-29).


**D22 — Confirmed (2026-10-21):** reproduce the partner reference's five visible pipeline columns: Lead, Pitched, Negotiating, Onboarded and Active. Repeat Client and Lost are nice-to-have, optional UI additions for later. Change presentation only; leave existing database tables, columns, constraints, relationships, stored stage values and records unchanged. Existing backend support and aggregate semantics remain intact. This clarifies D21's stage presentation without starting application implementation.


**D23 — Confirmed (2026-10-21):** approve the remaining portal recommendations: matching login form structures with partner burgundy/brand white header variants; role-specific registration creating the corresponding workspace; shared identities and authorized context switching; brand invitations accepted by partners to establish relationships; partnership removal preserving private records; exact reference compositions with honest empty/unavailable states and disabled unsupported automation controls; sample data only for preview/visual fixtures; explicit relationship schema and scoped sharing with migration/permission review and real PostgreSQL isolation tests. Capture reproducible desktop/mobile reference screenshots before UI work. M3A is the approved next milestone before M4. The current request updates planning and handoff only; implementation begins in a subsequent chat on request. See [M3A handoff](../m3a/implementation-handoff.md).

**D24 — Confirmed (2026-10-22):** make the partner portal the single lead-management screen, replacing the separate pipeline page with inline filters/pagination, an Add lead modal and a lead detail drawer. Retain seven-stage backend behavior, Repeat Client/Lost access, existing records, private CRM actions and explicit Start onboarding. Use canonical partner section URLs (`/partner/leads`, `/partner/contacts`, `/partner/outreach-templates`, `/partner/onboarding`, `/partner/media-kit`) with legacy page redirects. Reserve Inbox/Campaigns/Earnings/Autopilot paths while their navigation stays disabled. Place workspace/security, contacts/reminders, outreach templates, onboarding requests and sign out in the navigation avatar dropdown with Lucide icons. Shared account/workspace URLs and existing mutation/JSON contracts remain available. Implementation and local verification are authorized by the user's follow-up requests; production deployment and external actions remain outside scope.

## Email notification scope

**D25 — Confirmed:** Gmail/Outlook mailbox syncing is a nice-to-have for a possible future integration. Required product email notifications must work independently of mailbox syncing. M5 must include working transactional notifications for supported workflows, including closing existing invitation/onboarding notification gaps; an in-app approval inbox alone is insufficient. This requirement does not authorize mailbox access, unattended outreach, real invoice issuance, or unsolicited test messages. See [M5 email requirements and current gaps](../m5/email-notifications.md). Detailed recipients, preferences and delivery behavior remain to be specified; existing notification gaps are not marked complete by this decision.

## Commit, readiness and task continuity

**D26 — Confirmed (2026-10-23):** the user requested committing the current changes, moving toward M6 if possible, and creating a handoff that retains all unfinished, in-progress and deferred earlier milestone work so it can be implemented later. The verified M5 slice is committed; M5 remains incomplete. M6 preparation and a cross-milestone task register implement this request without waiving the existing M1–M5 dependencies or production/external-action approval boundaries. See [current handoff](implementation-handoff.md), [remaining tasks](remaining-tasks.md) and [M6 status](../m6/status.md).


## Platform administration priority

**D27 — Confirmed (2026-10-25):** application-wide platform-owner/super-admin administration is required and must be prioritized before proceeding to the next milestone. Bring forward a required administration work package covering account/workspace management, plans/entitlements, notification/job diagnostics, audit review and controlled support access, with MFA and protected provisioning of a real owner account that survives synthetic-data cleanup. Implementation details remain subject to the [platform administration contract](../administration/contract.md) and existing tenant-privacy boundaries. **ADM-01 is the next implementation task**, before UI-07 and the remaining M5 work; M5 stays incomplete and earlier tasks are retained. This request updates the plan; no admin account, application feature, data deletion or production action is performed by the planning change.

## Backend continuation and contributor scope

**D28 — Confirmed (2026-10-26):** the user assigns administration implementation to Claude and directs Codex to proceed autonomously with incomplete backend sprint/milestone work as the primary priority, followed by necessary desktop/large-screen UI improvements. Small-screen UI testing, optimization and responsive refinements belong to Claude; keep desktop changes compatible with existing responsive design. This authorizes M5-02 backend continuation while carrying pending UI-05 reference/deviation acceptance forward, without declaring it accepted. Preserve existing architecture, design system, tests and unfinished work; avoid unrelated redesign/refactoring. D27's required administration launch gates, unfinished M5/M6 work, provider acceptance and production/external-action boundaries remain in force.


## D29 — Professional Hub and manually activated subscriptions

**Confirmed (2026-11-07):** implement the [Professional Hub contract](../professional/hub-contract.md) before M5-07, including its ADM-01/02/04 dependencies. Preserve creator storage, existing experiences and all release gates. Administrator-supplied quotas/dates/reasons; no checkout or production provisioning.


## D30 — Follow-up delivery and uncertainty operations

**Confirmed (2026-11-09):** the user selected separate MFA-protected platform permissions for sanitized delivery diagnostics/reconciliation, with tenant owners unable to act as global operators. Uncertain messages are never replayed; another send requires an appropriate replacement invitation or fresh draft approval. The user also approved a separate **Send approved message** action for the draft owner's exact approved recipient/content and opt-in review notices only to that owner's verified account. Limits may be configurable; production budget acceptance remains open until provider limits are known. See the [delivery operations contract](../m5/delivery-operations-contract.md). This confirms policy for local implementation; it does not authorize external test mail, deployment, real operator provisioning or waive M5-09/M5-10 and inherited release gates.


## D31 — Administration console scope and MFA policy

**Confirmed (2026-11-16):** the user approved building the administration console from the [design handoff](../administration/design-handoff.md) and the existing approved UI, with no separate returned prototype. The first slice covers work not blocked by policy; suspension, support access and cleanup are shown as unavailable. Suspend/reactivate waits for a decision on the [suspension proposal](../administration/suspension-proposal.md). Platform-operator MFA is confirmed as built: authenticator-app TOTP with offline command-line recovery and no recovery codes. Claude holds primary UI/UX responsibility for the project from this date. See the [console evidence](../administration/console-evidence.md). This closes no ADM package and changes no release gate.


## D32 — Suspension, support access and cleanup policy

**Confirmed (2026-11-17):** the user confirmed the [suspension rules and defaults](../administration/suspension-proposal.md) as written and authorized implementing suspension, support access and cleanup with these answers:

- **Support approval:** a workspace owner approves or declines each request inside their workspace. Platform access alone never opens private records.
- **Support scope:** view-only, limited to the record areas named in the request, ending automatically after at most 24 hours. No edits, downloads or exports.
- **Cleanup:** dry run only. Operators mark synthetic accounts and workspaces into a named batch and generate an exact manifest; no deletion is possible from the console and execution remains a separately reviewed step.
- **Retention:** a workspace holding invoice drafts or payment records is blocked from cleanup, audit history is always kept, and accounts holding a platform grant are always protected. Only explicitly marked records are considered.

**Implementation choice within the support scope (Proposal at the time; Confirmed by D33):** the support view omits free-text notes, template bodies, onboarding answers, documents and payment evidence even inside an approved area. See the [console evidence](../administration/console-evidence.md). This closes no ADM package and changes no release gate; real-environment cleanup and real-owner provisioning keep their separate authorization.


## D33 — Administration follow-up decisions (handoff Part C)

**Confirmed (2026-11-17):** the user answered the eight open questions in the [administration handoff](../administration/implementation-handoff.md#part-c--decisions-from-the-user):

- **Support view content (C1):** keep free-text notes, template bodies, onboarding answers, documents and payment evidence hidden inside an approved area. Specific fields may be proposed later if support cannot do its job.
- **Emergency support access (C2):** none for launch. A workspace with no owner able to approve is handled through the offline procedure.
- **Membership changes (C3):** administration stays read-only for memberships. Workspace owners manage their members.
- **Cleanup execution (C4):** deferred until the retention policy (M3-02) is decided. The console stays dry run only; nothing runs in production without a reviewed backup.
- **Audit export and tenant audit browsing (C5):** not for launch.
- **QR code on enrollment (C6):** approved, including one small client-side QR library. The enrollment secret must be rendered in the browser and never sent to a third party. This authorizes handoff item B7.
- **Health telemetry (C7):** worker, scanner and mail-provider health are left to M6-03 monitoring. The console keeps the scheduler heartbeat only.
- **Owner roster (C8):** the two founders, Cyrus Manatad and Belle Belgar, are the platform owners (`platform.owner`). No other operator or narrower capability is assigned yet. Sign-in identities are kept outside the repository.

**Roster state on staging (read-only check, 2026-11-17):** one active `platform.owner` grant exists, for the first founder, with a verified email and a confirmed authenticator. The second founder has no staging account yet; `platform:grant` requires an existing verified identity, so that grant waits for registration and email verification. Nothing was changed on staging. No production environment exists; production provisioning stays with the bootstrap rehearsal (handoff B13).

**Update (read-only check, later on 2026-11-17):** the second founder registered and verified a staging account, and the first founder granted it platform-owner access from the console. That grant is active but not yet usable: its authenticator is not enrolled.

This closes no ADM package and changes no release gate. C2, C3 and C5 are launch-scope decisions, not permanent refusals; reopening any of them needs a new decision.


## D34 — Workspace-owner MFA rules (M1-04)

**Confirmed (2026-11-17):** the user answered the opening questions in the [workspace-owner MFA handoff](../m1/owner-mfa-handoff.md#decision-needed-before-starting):

- **Recovery:** both routes. One-time recovery codes are shown at enrollment, and a platform operator can reset an owner's authenticator after an identity check when the codes are lost too.
- **Role scope:** the `owner` role only, as D18 states. Admins, managers, members and viewers keep password-and-session sign-in.
- **Challenge:** an enrolled owner enters a code at every sign-in.
- **Authenticator:** one per account. A person who is both a workspace owner and a platform operator enrolls once.

The remaining questions and the platform-grant proposal raised here were settled by D35.

This authorizes no implementation. Code, migrations and tests still wait for the user's explicit go-ahead and the planning phase described in the handoff.


## D35 — Workspace-owner MFA scope and operation (M1-04)

**Confirmed (2026-11-17):** the user accepted five recommendations from the planning phase; see the [contract](../m1/owner-mfa-contract.md):

- **Scope:** every account with an `owner` membership must set up an authenticator. Because the product assigns no other role today, this covers brands, partners and professionals at first entry.
- **Enforcement setting:** always on in production; it can be turned off for staging and the existing test suites. Only the dedicated MFA tests then prove enforcement.
- **Demoted owner:** the authenticator stays enrolled and the code is still asked at sign-in.
- **Identity check before an operator reset:** a written procedure (confirm through the account's verified email and record the reason), not a built feature.
- **Accounts with a platform grant:** no recovery codes and no console reset; the offline reset in D31 remains the only route. This confirms the proposal recorded in D34.

This authorizes no implementation; code still waits for the user's explicit go-ahead.


## D36 — Workspace-owner MFA is off on staging for now

**Confirmed (2026-11-17):** the user chose to run staging with `OWNER_MFA_ENFORCED=false` for now, so the shared reviewer accounts keep password-only sign-in. `compose.staging.yaml` defaults the setting to `false`; setting it to `true` in `staging.env` turns enforcement on. Production is unaffected: it ignores the setting and always enforces (D35). While it is off, staging does not exercise owner MFA; turning it on later needs a decision on the shared reviewer accounts.

**Updated — Confirmed (2026-11-23):** at the user's request, staging now enforces workspace-owner MFA (`OWNER_MFA_ENFORCED=true` in `staging.env`). The three shared reviewer accounts were enrolled at the same time; their setup keys and recovery codes are kept only in the private `reviewers-mfa.json` beside `reviewers.json` on the staging host (mode 600), never in Git. Any other staging owner is asked to set up an authenticator at their next sign-in. See the [owner-MFA evidence](../m1/owner-mfa-evidence.md#staging-enforcement-2026-11-23).

## D37 — Brand workspace approval

**Confirmed (2026-11-18):** every new Brand workspace requires administrator approval, whether requested during Brand registration or by an existing account. This supersedes, for Brand workspaces only, D23's rule that role-specific registration creates the workspace. Requests collect Brand name, a website or public business profile, the applicant's role and intended use, with no document uploads. Reviewers approve, request more information or decline, always with feedback the applicant can read; status is shown in the application and outcomes are emailed. A dedicated `brands.review` capability is inherited by platform owners and can be delegated. Existing Brand workspaces keep their access and receive explicit rollout approvals, attributed on staging to the verified platform-owner account named in the agreed plan at the actual rollout time; creation dates, records, memberships and relationships are preserved. Partner signup and Professional activation are unchanged. Approval is not a verified-business badge, a platform privilege or a subscription.

**Execution boundary (Confirmed):** preparation and local implementation are authorized. Staging deployment and the real-account rollout command are separate steps that wait for the user's go-ahead. See the [contract](../administration/brand-approval-contract.md), which separates these confirmed decisions from implementation defaults, the [evidence](../administration/brand-approval-evidence.md) and the [handoff](../administration/brand-approval-handoff.md).


## D38 — Brand lead visibility and Partner records

**Confirmed (2026-11-18):** the user clarified the cofounder's Brand hub request: Lead registrations must show leads associated with the selected Brand across its Partners, with clickable Partner records, shared Partner profile information, related registrations and clickable lead details/current statuses. Unrelated private prospects and private Partner notes stay private. The roster needs server-side pagination and an accessible icon for its existing confirmed End partnership action. `Leads (30d)` counts each Partner's registrations for this Brand in the rolling last 30 days; `Last active` reflects successful Partner sign-in or relevant shared-lead updates; the `Leads registered` card counts all currently Brand-visible registrations across Partners, all dates/statuses, displays 0 when empty and opens the matching list.

**Confirmed handoff request:** prepare a comprehensive handoff for Claude to implement this narrow workstream independently of broader M8 payouts/advanced PRM. This documentation turn does not implement application changes or authorize staging deployment/backfill. The existing M3A private-CRM baseline remains until explicit registration/sharing is implemented. Source company names alone never authorize Brand access.

**Implementation (2026-11-18):** the defaults Claude settled (shared fields, roles, page sizes, lifecycle and sign-in attribution) are recorded in the [contract](brand-lead-visibility-contract.md) as implementation choices, with [evidence](brand-lead-visibility-evidence.md). They are not additional user-confirmed decisions.

See the [Claude implementation handoff](brand-lead-visibility-handoff.md) for scope, observed code gaps, recommended explicit registration/profile/auth design, data preservation, staging considerations and acceptance. Exact optional profile fields, route/schema names, page size, role details and login attribution are marked **Proposal / implementation defaults**, not additional user-confirmed decisions. Preserve existing permissions, MFA, suspension, approvals, entitlements and release gates.

## D39 — M5 completion and M6 readiness continuation

**Confirmed (2026-11-18):** proceed with M5 email trials and sending-budget decisions, then M6 launch readiness, fixing the staging seeder race and CI failures along the way. Preserve earlier gates; this is not commercial launch acceptance or production deployment authorization.

**Confirmed budget targets:** retain 1 business send/workspace/minute, 2 globally/minute and zero incremental spend. The user selected 250 total email attempts per UTC day, at most 200 business and 50 reserved for account/security/operational mail, as implementation targets after reviewing the [proposal](../m5/sending-budget-proposal.md). Implementation additionally applies the same bound over rolling 24 hours to avoid a reset-time assumption. Provider-wide shared consumption, activation/rollout and incident ownership remain separate gates.

**Confirmed trial scope:** the user reported 290 remaining provider sends today, initially retained the prior controlled inbox, then explicitly authorized fresh synthetic Partner/Brand/Professional addresses on Mailinator and checking their inboxes. Use the selected synthetic account/recipient aliases in private records and the existing 20-attempt lifetime ceiling, including the 3 prior attempts. No existing user's password reset, permission change, paid upgrade or new production recipient is authorized. Public test inboxes receive synthetic content only.


## D40 — Privacy product policy and request handlers

**Confirmed (2026-11-20):** the user approved the recommendations in the [M3-02 privacy contract](../m3/privacy-contract.md): personal-account and authorized workspace-owner export scopes; private ZIP with JSON/CSV and safe documents, available for 24 hours; immediate scoped closure restrictions with a 30-day cancellation window before account/workspace erasure; guarded orphan cleanup after at least seven days; and a 30-day backup retention target subject to M6 recovery requirements. Existing financial/audit protections and documented exceptions remain.

Privacy requests are handled by the founders/co-founder and any authorized super administrator, with an accountable handler recorded per request. This responsibility does not itself grant unrestricted tenant-private access or relax identity, MFA, scope or last-owner controls. The app is intended for worldwide access by authorized users. The Philippines is the tentative registration country (see the assumption below); management establishments, class-specific statutory retention periods and verified processor/recovery settings remain open. PRIV-02 export implementation may proceed under P1/P3. No deployment, live erasure or cleanup execution was performed or authorized by recording this decision.


**Assumption / Open (2026-11-20):** the user expects the company to be registered in the Philippines; registration is tentative, not evidence of incorporation. Intended markets are the USA, Germany, Malta, UK and Philippines, with worldwide access by authorized users. Management establishments, class-specific retention obligations and processor locations remain to be verified. Export implementation can proceed under D40.


## D41 — Cloudflare R2 for staging and production

**Confirmed (2026-11-23):** the user chose to retain Cloudflare R2 for staging and use it for production object storage. This settles the provider portion of D04 and supersedes the earlier AWS S3 versus OVH Object Storage alternatives. Continue using Laravel's S3-compatible filesystem abstraction and the existing private, tenant-authorized attachment access model. D48 keeps this model for media kit portfolio images: they are streamed through the application while a kit is published, never from a public bucket or storage URL.

Production account/bucket separation, data location, credentials, budget, retention/deletion, encryption and backup/restore configuration still require preparation and verification. The existing staging integration is not production acceptance. Privacy-export archives currently use separate private local storage; this decision does not migrate them or change their data contract. Existing privacy, scanning, recovery and release gates remain.

This records the provider decision only; no production resources were provisioned, runtime configuration changed, objects migrated or deployment performed.

## D42 — Bring campaign briefs forward

**Confirmed (2026-11-28)** — start local implementation of a private Brand draft that can be shared with one selected active Partner. Other Partners cannot read the brief, and ending the relationship removes access. Broader M7 functionality retains its existing sequencing. See the [campaign brief contract](../m7/campaign-brief-contract.md).

## D43 — Source campaign on lead registrations

**Confirmed (2026-11-28) — approved; implemented** ([evidence](../m8/incentives-evidence.md)). A Partner owner or admin can give a lead registration one optional source campaign, chosen from briefs shared with that Partner on the same partnership. The Partner can set it when registering, change it or clear it later, including after the brief's due date. Each change records the link time and is audited. The Brand sees linked active registrations on the campaign, with stage progress and link dates, and can filter registrations by campaign. The Partner sees the source campaign read-only on their private lead. Private leads are never linked or exposed, and existing withdrawal, relationship and workspace visibility rules apply unchanged.

The Brand cannot set or confirm links in this scope. Brand accept/reject is required in the same release that makes incentives, lead protection or commissions depend on a source campaign. Crediting several campaigns per registration remains later work. **Confirmed (2026-11-28):** the user authorized building D43 now, together with D44, without waiting for pilot demand; award approval is the Brand confirmation step. Column, function and audit-event names in the [campaign lead link proposal](../m7/campaign-lead-link-proposal.md) are **Proposal / implementation defaults**, not additional confirmed decisions.

## D44 — Bring Brand incentives forward

**Confirmed (2026-11-28) — approved; implemented** ([evidence](../m8/incentives-evidence.md)). Bring the first part of M8-02 incentives forward as two records: an incentive (the Brand's offer, optionally linked to a campaign) and an incentive award (what one Partner earned through cited lead registrations). Partners earn rewards. Registrations are the evidence, and rewards to leads or customers are out of scope. Phase 1 lets a Brand share offers with selected active Partners. Phase 2 lets Partners claim awards and requires Brand approval for every award, which also confirms the D43 source campaign. Awards are recorded and marked fulfilled outside the platform. Payouts, withholding, Form 2307, tiers and automatic awards stay deferred under M8. **Confirmed (2026-11-28):** the user authorized implementation now, without waiting for pilot confirmation, and accepted the recommended answers to the open questions: build offers and awards together on top of D43; allow cash rewards as recorded obligations labelled "paid outside WeavDash"; a Partner sees only its own cap and remaining awards, never other Partners' counts or the total; keep the three reward types (cash, non-cash, percentage bonus). A registration may support awards for different incentives, but only one award per incentive. See the [incentives contract](../m8/incentives-contract.md). Table, function and audit names in the [incentives proposal](../m8/incentives-proposal.md) are **Proposal / implementation defaults**.

## D45 — Brand enablement: Partner setup and kit

**Confirmed (2026-11-29) — approved; Part A implemented** ([evidence](../m8/partner-setup-evidence.md)), **Part B not started.** Bring the first part of M8-02 enablement forward in two parts. **Part A, Partner setup, is built first:** the Partner keeps one profile (legal or business name, contact person, phone, email and mailing address; no tax or government IDs) and its payout methods, and shares them with each Brand it chooses. Contracts follow a template → sign → review flow: the Brand uploads a PDF template, the Partner signs outside WeavDash and uploads the signed PDF, and the Brand accepts it or asks for a new copy. Payout methods are bank transfer, GCash, Maya and PayPal. They are encrypted with a dedicated key, masked by default, fully revealed only to Brand owners and admins after password confirmation, and every reveal and change is audited. WeavDash records where to pay and never moves money (D12). **Part B, the enablement kit,** follows: captions, guides and links shared with all or selected Partners, with daily usage counts. The user accepted the recommended answers: contact and address only, with a tax ID requiring a privacy review first; contract PDFs up to 10 MiB, live in production only after production upload scanning is accepted; when a relationship ends the Brand loses payout details immediately and keeps the accepted contract and last shared profile; a changed payout method is flagged to the Brand until an owner or admin acknowledges it; the Brand sees per-Partner kit usage and the Partner is told; an "all active Partners" kit audience includes Partners who connect later; no email notifications in the first release. **Confirmed (2026-11-29):** the user chose to start now, without waiting for pilot Brands, beginning with a mockup of the Partner setup screens that is reviewed before implementation. Production use of Part A also requires workspace-owner MFA enforcement (D18) and accepted production upload scanning. Table, function and audit names in the [enablement proposal](../m8/enablement-proposal.md) are **Proposal / implementation defaults**.

## D46 — Partner hub roster shows measured columns only

**Confirmed (2026-11-29)** — the user approved UI review item UXR-04 (proposed option) and asked for this entry. It revises the roster part of the D21/D23 reference composition for the live Brand Partner hub.

- The roster shows only columns WeavDash measures: Partner (name, plus "since" date), Leads (30d), Total registered, Last active, and a row actions menu. Tier, Sales, Revenue and Health are no longer shown as columns that read "Unavailable" in every row.
- Rows say "Paused" when a partnership is paused and say nothing about status when it is active.
- Search filters as the user types. Column headers sort on the server, so paging stays correct.
- End partnership moves from a direct icon into the row menu (with View record and Lead registrations). It still uses the shared confirmation dialog.

D21's relationship model and D23's honest-unavailable rule are unchanged. No figure is invented, and the other reference-composition areas (summary tiles, side panel, the dev-only visual reference fixture) are not revised by this entry. Unmeasured figures return as columns when they are built. Implementation is tracked in the [UI review wave 4 evidence](ui-review-wave-4-evidence.md).

## D47 — Sign-in lands on Home, which carries the greeting

**Confirmed (2026-11-29)** — the user asked to move the date and greeting from My leads to Home, and to send people to Home after a successful sign-in.

- After sign-in, `/portal/enter` opens the selected workspace's Home: `/partner/home`, `/professional/home` or `/brand/home`. Pending partnership acceptance (`/partnerships/accept`), join links, the Brand request page and workspace selection are unchanged. Typing `/partner` still opens My leads.
- Home's heading is the local date and "Good morning / afternoon / evening, <first name>". The page title stays "Home", and the workspace stays named in the header. This applies to Partner, Professional and Brand Home.
- My leads is titled "My leads", which matches its navigation label. Its date line is removed. The dev-only reference fixture keeps the original D21 greeting composition for the visual reference test.

This revises the D21 reference composition for the live My leads header only. Implementation is tracked in the [Home layout evidence](home-layout-evidence.md).

## D48 — Media kit templates and structured sections

**Confirmed (2026-11-30)** — the user asked for media kit templates that creators pick and then fill in, and chose:
- **Kit:** a full structured kit, not only a new look.
- **Starter content:** fixed template text, not AI.
- **Who:** both Partner and Professional.
- **Templates:** three to start with.
- **Images:** portfolio images are part of the feature.
- **Staging images:** re-encoded, unscanned images may be shown publicly on staging only.

**What creators get**
- **Templates:** Classic, Spotlight and Minimal, defined once in `resources/data/media-kit-templates.json` and shared by PHP and the editor. A template sets the public layout and the order of sections.
- **Starter text:** written for Partner and Professional, with what to change in `[brackets]`.
  - Choosing a template never changes content.
  - Filling with starter text on a kit that has content asks for confirmation.
  - The server refuses to publish while any visible field still holds bracketed starter text.
- **Sections:** stored in `media_kits.sections`; each can be shown or hidden.
  - **Audience figures:** platform, followers, average views, engagement, plus a short note. Typed by the creator; not connected to or verified with any platform.
  - **Rates or services:** named packages with an optional price in one currency, or "on request".
  - **Brand partners or clients:** listed by the creator; not a record of WeavDash partnerships.
- **Public page:** the onboarding contract's public-fields rule now includes the visible sections, through `app_public_kit_layout`. Consent wording covers "the sections shown on the public kit"; consent is still asked on every save while published (unchanged, Assumption / Open in the media kit evidence).

**Portfolio images (second part)**
- **Access:** private storage with the existing access model (D41). Images are streamed through Laravel only while the kit is published and consented, and the workspace is neither closing nor suspended.
- **Re-encoding:** every image is decoded and re-encoded before storage, which drops metadata such as location.
- **Public display:** production shows only images with a clean scan. Staging may show re-encoded unscanned images while its unscanned-upload flags are on.

**Assumption / Open:**
- Production scanning capacity for images.
- Whether rates should be hidden by default for new kits.
- Adding media kit images (and Partner setup files) to the PRIV-05 upload reconciliation, which today covers onboarding uploads only.

Implementation is tracked in the [media kit templates evidence](../m3a/media-kit-templates-evidence.md).

## D49 — Entitlement usage near-limit threshold

**Confirmed (2026-12-06)** — the user confirmed 80% as the near-limit threshold on the Pilot entitlements / Workspace subscription page.

- A resource is **near limit** at 80% or more of its quota. Its usage card turns amber with an "N% used" badge, and the plan summary counts it under "Near limit".
- At 100% it is **at limit** ("Limit reached", red). A quota of 0 shows as "Not included" and is excluded from both counts.
- The threshold affects display only. Server-side quota enforcement still blocks new records only when the limit is reached, and nothing is sent or blocked at 80%.

Implemented as `NEAR_LIMIT_SHARE` in [`usage.ts`](../../src/resources/js/features/entitlements/usage.ts), shipped with the Pilot entitlements redesign (cyrusmanatad/prm#143).

## D08 pitch drafting consent

**Confirmed (2026-12-01)** for the optional pitch-drafting pilot:

1. **Draft with AI** opens an editable preview of the exact creator content Anthropic will receive. A public bio, brand name and pitch goal are suitable inputs. Exclude private CRM notes, contact details, rates and files from automatic input. Opening, editing or cancelling the preview sends nothing to Anthropic. Manual drafting remains available.
2. Identify Anthropic and Claude Haiku 5.5 beside the preview and summarize the retention terms for WeavDash’s account. Explain that **Generate draft** sends the displayed text to Anthropic and saves the result as a private, editable draft. Offer **Cancel**. Each generation, including regeneration, requires a fresh click on **Generate draft**.
3. Record the authorizing user, workspace, timestamp and consent wording version. Keep pitch text out of the consent log. Each authorization covers one transfer. Stopping AI use prevents future transfers but cannot recall text already sent.
4. Return the draft to its creator for review. Sending it to a brand requires the [existing approval and delivery flow](../m5/delivery-operations-contract.md).

**Proposal (2026-12-06) — handoff to Claude for implementation.** In the Partner and Professional portals, open **Automation and approvals → Write follow-up** and place **Draft with AI** beside **Message subject**. Claude may refine the placement, wording and interaction after reviewing the current composer on desktop and mobile. Record any proposed change to the confirmed consent or sending behavior here for review.

**Assumption / Open:** Confirm the applicable data processing and retention terms before using real creator data, and approve the pilot budget before integration.

## D50 — Media kit enquiry form

**Confirmed (2026-12-06)** — the user accepted all five recommended answers in the [kit contact proposal](../m3a/kit-contact-proposal.md):

1. **Contact method:** a kit enquiry form. Showing the creator's email or putting a lead link token on the public kit was rejected. The creator's contact details stay private (D03), and enquiries become CRM leads.
2. **Default:** "Accept enquiries from this kit" is off by default, and the editor prompts the creator to turn it on when publishing. The consent asked on every save while a kit is published covers it.
3. **Message:** an optional message of up to 1,000 characters, stored in the lead's private notes and never shown to Brands.
4. **Abuse limits:** 5 requests per minute per client, a cap of 20 enquiries per kit per day, a hidden honeypot field and a minimum fill time. No CAPTCHA in the first release; review after the pilot.
5. **Who:** both Partner and Professional kits, as in D48.

There are no email notifications in the first release. Route, table, function and audit names in the proposal are **Proposal / implementation defaults**. **Confirmed (2026-12-06):** the user authorized implementation; it is implemented locally ([evidence](../m3a/kit-contact-evidence.md)).

## D51 — Frontend rebuild in React

**Confirmed (2026-12-15)** — after an architectural review, the user approved the [frontend rebuild plan](../revamp/overview.md) for planning documents, the reference tag, the parity register and a baseline run. Feasibility spikes and all application work need a further go-ahead.

Laravel and PostgreSQL stay authoritative. React becomes the first pilot/production frontend, the marketing site is built from scratch, full parity is required with the admin console last, and team management is designed now and built later.

A conditional, provisional, deferred or proposed row below is **not** approved. Each needs its own answer at the point shown.

| # | Decision | Status | Condition or decision point |
|---|---|---|---|
| R1 | Supersede D02 (Vue/Inertia stack), the Vue parts of D16, and the exact-UI rule in D21–D24 and D46–D47. Business rules in them stay | **Approved** | – |
| R2 | Freeze Vue features. Backend security, M6 readiness and approved backend work continue. FUT-02 and D45 Part B get React screens only | **Approved** | – |
| R3 | `/api/app/*` compatibility layer | **Approved at G1 (2026-12-19)**: option C, shared route definitions | All six [R3 conditions](../revamp/phase-1-feasibility-report.md#recommendation-for-r3) are implementation requirements |
| R4 | Rename `src/` after cutover | **Approved** | – |
| R5 | TanStack Router | **Approved** | – |
| R6 | Marketing as a static export, no Node in production | **Approved** | – |
| R7 | Recorded fixtures checked by Zod; no OpenAPI or generated client | **Approved in principle** | Contract lifecycle in C6 working in CI at gate G3 |
| R8 | Short neutral app URLs with redirects from old and emailed ones | **Approved** | Every row of the redirect table tested (C8) |
| R9 | Merge Professional Hub into Home; group follow-up work | **Approved at G2 (2026-12-24)** | – |
| R10 | Remove "Soon" and "Unavailable" placeholders | **Approved** | – |
| R11 | Laravel contact endpoint for marketing | **Deferred** | Architecture defined in Part E. Mail link until you approve it separately |
| R12 | M6 pilot acceptance runs on React | **Provisional** | Revisit at gate G3 with the facts below |
| R13 | **New.** Identify the workspace per request instead of per session, on `/api/app` only | **Approved at G1 (2026-12-19)**: remediated option 2, request header | All seven [R13 conditions](../revamp/phase-1-feasibility-report.md#recommendation-for-r13) are implementation requirements |

### Gate G1 decision (2026-12-19)

**Confirmed:** the user approved gate G1, with R3 and R13 as above. Technical feasibility is accepted within the documented experimental scope. The approval covers the architecture and Phase 2. It does **not** certify any permanent implementation as secure, complete or production-ready.

- **R13 boundaries.** The original option 2 remains a confirmed **FAIL**; the remediated option 2 is accepted only against the executed feasibility criteria. The one-time link remediation is mandatory. The header selects context and authorizes nothing: server-side membership validation, authorization, tenant isolation and RLS stay enforced. Running session-changing steps alone in the client never replaces server-side enforcement.
- **Dependencies.** The [pinned set verified by S4](../revamp/phase-1-feasibility-report.md#recommended-versions) is approved, in those versions only. Any other package, including Tiptap, Sonner, Lucide, `uqr`, further Radix components, the shadcn CLI, Testing Library, axe and Prettier, is pinned and validated when it is introduced. No unnecessary dependencies.
- **Risks and gates.** The [proposed treatment](../revamp/phase-1-feasibility-report.md#remaining-validation-and-proposed-gates) is approved. It waives no security requirement: everything required before the permanent API merges stays mandatory.
- **Authorized:** Phase 2, tasks 2.1–2.5, and a written Level 3 plan for task 5.1. Pushes, pull requests and merges still need approval each time.
- **Not authorized:** Laravel, Vue or database changes; task 5.1 code (needs gate G2 and its own approval); Phases 3–5; staging, production or deployment changes; merging spike code.
- **Still deferred:** R7 and R12 (G3), R9 (G2), R11 (separate approval).
- **Extended 2026-12-19, Confirmed:** Phase 3 and the prototype tasks 4.1 to 4.3 are authorized in the order of the [execution plan](../revamp/phase-3-execution-plan.md), with its packages. The WebKit timeouts are a temporary baseline limit for starting Phase 3, not a permanent exception. Gate G2 stays mandatory before any production screen.

### Gate G2 decision (2026-12-24)

**Confirmed:** the user approved gate G2 in writing, on the prototype in `main` at `b55752a` (cyrusmanatad/prm#227). The approval covers the experience. It does **not** certify any screen as production-ready, and it starts no production work.

| Subject | Approved |
|---|---|
| R9 | The Professional Hub merges into Home, which opens with the attention queue. Follow-up work is one area |
| Navigation | The collapsible sidebar of [design D2](../revamp/design.md#d2-information-architecture), with Invoices and Payments under a folding Money group, and a bottom bar on phones |
| Lead record | A full page with its own address, instead of the drawer |
| Relationship thread | One timeline on each lead that joins its stage changes, messages and other history |
| Client onboarding form | One page, not steps |
| Partner record of a Brand | Tabs, not one long page |
| Saving a published media kit | A confirmation that lists exactly what becomes public replaces the consent tick on each save |
| Creating and editing | Adding a lead, starting onboarding, drafting an invoice and editing a draft open as dialogs, as the user asked in the review |

- **Evidence limits.** The user reviewed the prototype in the local preview. Completion of the scripted tasks at desktop and 390 px was not reported separately. WebKit, Firefox, real devices and screen readers were not tested.
- **Not decided at G2:** the points marked "Assumption / Open" and "to confirm" in the [status](../revamp/status.md). Each needs an answer before the production screen that depends on it.
- **Still not authorized:** task 5.1 code, which needs an approved Level 3 plan; Laravel, Vue or database changes; production screens; staging, production or deployment changes.
- **Still deferred:** R7 and R12 (G3), R11 (separate approval).

**R12: what decides pilot timing.** The pilot needs Waves 1–4, Phase 8 and cutover 10a if it runs on React. These M6 items do not depend on the frontend and can proceed now: recovery, hosting choice, monitoring, security fixes, staging migrations and privacy policy. These would be repeated if done on Vue first: pilot acceptance (M6-07), screen-reader, zoom and Safari reviews (M1-01 to M1-03) and final candidate checks (M6-08). At G3 the slice gives real effort data for an informed choice. A Vue pilot stays technically possible until then.

**Open questions that do not block the start:** production host and region (D04/M6-02), pricing (D06), analytics provider, legal text for privacy and terms, who approves marketing copy, and whether the logo stays burgundy while the interface is purple.

**Reference:** the frozen Vue application is tag `pre-frontend-revamp` (`1c3bddd`). Progress is in the [status](../revamp/status.md).

### Exception to R2: command dialog in the Vue headers (2026-12-31)

**Confirmed (2026-12-31):** the user approved one exception to the Vue freeze (R2): the React application's command dialog, in the headers of all three Vue portals (Partner, Professional and Brand).

- **Scope:** the header field becomes a "Search or go to" button that opens the dialog, also with Ctrl/Cmd K. It offers recent pages, sidebar destinations, starting a lead or client, a link to `/workspaces`, and a search that opens an existing list page with `q`. Behaviour and checks: [command dialog evidence](command-dialog-evidence.md).
- **Limits:** frontend only. No route, endpoint, shared prop, schema or dependency changes, and no cross-resource search.
- **Supersedes:** the "no search on Brand and Professional" point and the Partner header search behaviour of the [header contract](portal-header-alignment-handoff.md#implementation-instructions) (item 7).
- **Otherwise unchanged:** the Vue freeze stays.

### Exception to R2: Partner workspace redesign in Vue (2027-01-02)

**Confirmed (2027-01-02):** the user approved the [Partner workspace redesign plan](partner-redesign-plan.md) with its recommended answers P1 to P7. Design B comes first for every Partner page, then design C for the Brand page, Leads and Home. On the same day the user asked to continue through all steps without a go-ahead for each one. Features that are not drawn yet are still shown to the user before their step.

| # | Approved |
|---|---|
| P1 | These pages are built in the Vue application, for this plan only. The React rebuild stays on hold |
| P2 | The plan replaces the Partner layouts of D21 to D24 and D47. Their business, sharing and privacy rules stay |
| P3 | Work pages shared with the Professional portal get the new look there too. Professional keeps its own words, menu and Home |
| P4 | Publishing a media kit asks for consent in a dialog that lists what becomes public, instead of a tick box. The server keeps requiring consent |
| P5 | A one-click stage change asks first only when the lead is shared with a Brand. Private leads change at once, with Undo |
| P6 | The name of a lead's next step comes from its earliest open reminder. The database does not change |
| P7 | Any change to a lead keeps discarding its approved message. "Next week" warns first when the lead has one |

- **Menu:** Inbox, Autopilot and Earnings stay in the Partner menu, marked "Soon". R10 does not apply to them.
- **Limits:** no schema, permission or sharing change. Brand pages and the administration console stay as they are. No deployment is included.
- **Still open:** P8, whether the M6 pilot runs on Vue (R12).
- **Otherwise unchanged:** the Vue freeze stays.

## D52 — `/logout` is exempt from route throttling

**Confirmed (2026-12-18)** — the user accepted an explicit security exception to the backend route rule in [`src/app/AGENTS.md`](../../src/app/AGENTS.md) that state-changing and public routes are throttled. Introduced in cyrusmanatad/prm#198.

**Scope:** `POST /logout` only. It sits outside the `auth` group and has no `throttle` middleware. The exception does not extend to any other authentication route; sign-in, registration, password reset, "revoke all sessions" and identity checks keep their throttles.

**Rationale:** a sign-out may carry a session ID that an identity check replaced moments earlier. Inside the `auth` group it would be refused and leave the replacement signed in. A rate limiter needs the cache, and sign-out must work while the cache is unavailable or a limit is exhausted.

**Conditions, all met at `a2c74b2`:**

| Condition | How it is met | Evidence |
| --- | --- | --- |
| Sign-out works when limits are exceeded or the cache is down | No `throttle` middleware; sign-out needs only the database | `SessionLifecycleTest::test_sign_out_works_while_the_cache_is_unavailable` asserts both |
| CSRF, request-origin and session controls stay enforced | The route keeps the full `web` middleware group, including CSRF (a same-origin `Sec-Fetch-Site` header or a valid token) | Stale-token sign-outs were refused with 419 during verification |
| Repeated or unauthenticated requests are safe and end no unrelated session | It ends only the session named by the caller's own cookie, plus replacements recorded for that cookie in the last 5 minutes; repeating it ends nothing more | `test_signing_out_one_device_keeps_another_signed_in`, `test_a_signed_out_session_id_reused_by_a_guest_cannot_be_signed_in_again`, `test_sign_out_with_an_id_replaced_moments_ago_ends_the_current_session` |
| No disproportionate resource use | One session read, delete and guest-row write (as any guest page), one Redis read on a 1 s-timeout connection, and one delete per recorded replacement (each needs a throttled identity check) | Redis timeout tests in `SessionSuccessorRedisTest` |
| Infrastructure abuse protection still applies | Requests pass the same edge and web server as every other route | See residual risk |

**Residual risk:** an unauthenticated client can call `/logout` as often as it can load any guest page. Protection against such volume is left to the infrastructure layer. No request-rate rule is configured in the repository's web server files, and edge rules have not been verified. Other session limitations are not accepted by this decision; they are tracked separately.
