# Frontend rebuild: parity register

Every capability of the frozen Vue application (tag `pre-frontend-revamp`) that the React application must keep. **PDF**, **Confirmed** and other labels stay in the linked contracts, which define the exact rules; "Must keep" is a short reminder and not a replacement.

**Status:** every row is **Not started**. Change it to *Kept*, *Improved* or *Removed with approval* when its module is signed off, with the new screen and test.

**How it was checked:** a script matched all 219 registered routes to exactly one row, and all 59 Inertia pages to a module. Rules were read from code and contracts; behaviour on screen is verified per module during delivery.

## B2. Module summary

Size is rebuild complexity. Audience: P Partner, Pro Professional, B Brand, Op operator.

| ID | Module | Audience | Capabilities that must survive | Size |
|---|---|---|---|---|
| F01 | Identity | all | Register and sign in per portal, verify, reset, Google sign-in and linking, authenticator with recovery codes, sign out everywhere, accent | M |
| F02 | Workspaces, Brand approval | all | Switch, create, rename; reviewed Brand requests with resubmission | M |
| F03 | Home, Professional Hub | P, Pro, B | Attention queue, figures, stage summary, recent activity, CSV exports | M |
| F04 | Leads and pipeline | P, Pro | Seven stages, board and list, filters, per-currency totals, activity, snooze, start onboarding, optional Brand registration | XL |
| F05 | Contacts, reminders | P, Pro | Search, bulk link/export/delete, complete, reopen, snooze | L |
| F06 | Outreach templates | P, Pro | Placeholders, merge from lead, copy or open in email | M |
| F07 | Automation | P, Pro | Draft, approve, send, discard; schedules with consent; history; preferences | L |
| F08 | Onboarding | P, Pro + public | One-time link, versions, correction, accept, revoke, documents; public save and submit | L |
| F09 | Media kit, lead links, enquiries | P, Pro + public | Three templates, structured sections, images, publish consent, lead links, enquiry form | XL |
| F10 | Partner hub, invitations, join links | B, P | Roster, email invitation, reusable link/code, end partnership | L |
| F11 | Brand sharing, registrations | P, Pro share; B reads | Explicit registration, shared edit, withdrawal, shared profile | L |
| F12 | Campaign briefs | B, P | Draft, share once with one Partner, linked leads | M |
| F13 | Incentives, awards | B, P | Offers, claims with evidence, approve, reject, fulfil, reverse | L |
| F14 | Partner setup | B, P | Details, encrypted payouts with password reveal, contract review | L |
| F15 | Finance | P, Pro owner | Invoice drafts, receipts, allocation, reversal, void | L |
| F16 | Entitlements | owner | Plan, term, usage with the 80% warning | S |
| F17 | Privacy | all | ZIP export, closure and cancellation | M |
| F18 | Support access | owner, Op | Request, approve, time-limited audited view | S |
| F19 | Platform console | Op | Directory, access control, plans, health, audit, operators, Brand and privacy queues, dry-run cleanup | XL |

**Main workflows:**
1. Capture lead → pitch → negotiate → start onboarding → client submits → accept.
2. Brand invites Partner → Partner accepts → registers leads → Brand sees progress → Partner claims reward → Brand approves and records fulfilment.
3. Schedule prepares a follow-up → creator approves the exact text → sends. A logged reply cancels it.
4. Invoice draft → record receipt → allocate → reverse or void.
5. Register → verify → authenticator → workspace, with invitation or Brand-approval branches.

## Capability register

### F01 Identity

- **Contracts:** [Portal](../m3a/portal-contract.md), [Owner MFA](../m1/owner-mfa-contract.md)
- **Vue pages:** `Auth`, `AccountGoogle`, `AccountAuthenticator`, `AccountAppearance`, `Error`
- **Browser specs:** foundation, portals, adversarial, owner-mfa, appearance, accessibility
- **PostgreSQL tests:** OwnerMfaTest, GoogleLoginAccessTest, IdentityAccessTest, AppearancePreferenceTest

| ID | Capability | Must keep | Status |
|---|---|---|---|
| F01a | Register per portal, with a Brand name shown when joining | Brand registration creates no workspace; the chosen portal grants no access | Not started |
| F01b | Sign in and sign out | Session replaced at sign-in; generic failure message; rate limit and lockout on sign-in; sign-out not throttled (D52) and also ends a session that was just replaced | Not started |
| F01c | Verify email and resend | Signed, limited link; unverified accounts reach nothing else | Not started |
| F01d | Forgot and reset password | Reset link used once; other sessions ended | Not started |
| F01e | Google sign-in, registration and linking | Linking needs an explicit step from a signed-in account | Not started |
| F01f | Authenticator: set up, challenge, recover, new recovery codes | Owners blocked until passed; recovery codes shown once and used once; session replaced after a successful check | Not started |
| F01g | Sign out of all sessions | Password checked; every session ended | Not started |
| F01h | Accent preference | Purple default, Burgundy optional, saved per account | Not started |
| F01i | Account summary (JSON) | Own identity only | Not started |

### F02 Workspaces and Brand approval

- **Contracts:** [Brand approval](../administration/brand-approval-contract.md)
- **Vue pages:** `Workspaces`, `BrandRequests`, `BrandRequest`
- **Browser specs:** foundation, brand-approval, portals
- **PostgreSQL tests:** BrandApprovalTest, RoleAuthorizationTest, ConcurrentMembershipTest

| ID | Capability | Must keep | Status |
|---|---|---|---|
| F02a | List, create, switch and rename workspaces | Only active memberships selectable; owner or admin renames | Not started |
| F02b | Request a Brand workspace, track, answer and resubmit | Only an approved request creates a Brand workspace; applicants see only their own | Not started |

### F03 Home and Professional Hub

- **Contracts:** [Professional hub](../professional/hub-contract.md)
- **Vue pages:** `Home`, `Professional`
- **Browser specs:** portal-home, professional, professional-ui
- **PostgreSQL tests:** HomeVisibilityTest, ProfessionalHubTest

| ID | Capability | Must keep | Status |
|---|---|---|---|
| F03a | Home per experience: attention queue, figures, stages, recent activity | Role and experience limits; no invented figures; currencies never added together | Not started |
| F03b | Professional Hub and plan access | Plan state controls access; merging into Home is R9, approved at G2 | Not started |
| F03c | CSV exports: leads, contacts, reminders, invoices, payments | Finance files for owners; exports audited | Not started |

### F04 Leads and pipeline

- **Contracts:** [Pipeline](../m2/pipeline-contract.md)
- **Vue pages:** `Portal`
- **Browser specs:** pipeline, pipeline-filtering, pipeline-drag, pipeline-phone, partner-navigation
- **PostgreSQL tests:** PipelineRoleTest, LoggedReplyTest, PipelineTest

| ID | Capability | Must keep | Status |
|---|---|---|---|
| F04a | List and board with filters, sort and paging | Seven stored stages; totals per currency | Not started |
| F04b | Create, edit and delete a lead | Viewer read-only; version conflict refused; quota enforced; delete confirmed | Not started |
| F04c | Change stage | Explicit, versioned and recorded; never starts onboarding by itself | Not started |
| F04d | Snooze the next action | Version checked | Not started |
| F04e | Log activity and replies | A logged reply cancels the matching scheduled follow-up | Not started |

### F05 Contacts and reminders

- **Contracts:** [CRM](../m2/crm-contract.md)
- **Vue pages:** `Crm`
- **Browser specs:** crm
- **PostgreSQL tests:** CrmRoleTest, CrmTest

| ID | Capability | Must keep | Status |
|---|---|---|---|
| F05a | Contacts: search, create, edit, delete, link to leads | Delete confirmed; links stay inside the workspace | Not started |
| F05b | Bulk link and delete | Limited and confirmed; all or nothing | Not started |
| F05c | Reminders: complete, reopen, snooze | Version checked | Not started |
| F05d | CSV export of contacts and reminders | Filtered list or up to 100 selected; rate limited and audited | Not started |

### F06 Outreach templates

- **Contracts:** [Templates](../m2/outreach-template-contract.md)
- **Vue pages:** `OutreachTemplates`
- **Browser specs:** outreach-templates
- **PostgreSQL tests:** OutreachTemplateRoleTest, OutreachTemplateTest

| ID | Capability | Must keep | Status |
|---|---|---|---|
| F06a | Templates with placeholders, merge from a lead, copy or open in email | Missing values shown, not guessed; WeavDash sends nothing here | Not started |

### F07 Automation and follow-ups

- **Contracts:** [Drafts](../m5/follow-up-drafts-contract.md), [Approval](../m5/approval-basis-contract.md), [Schedules](../m5/schedules-contract.md), [Delivery](../m5/scheduled-delivery-contract.md), [Replies](../m5/logged-reply-contract.md)
- **Vue pages:** `Automation`
- **Browser specs:** automation, follow-up-drafts, approval-basis, scheduled-delivery, logged-reply, notifications
- **PostgreSQL tests:** FollowUpDraftTest, FollowUpApprovalTest, BusinessScheduleTest, ScheduledNotificationTest, MailBudgetTest

| ID | Capability | Must keep | Status |
|---|---|---|---|
| F07a | Write, edit, approve and discard a draft | Any edit needs new approval; own records only | Not started |
| F07b | Send an approved draft | Exact approved text and recipient; never sent twice; unknown outcomes shown | Not started |
| F07c | Hand off a draft as a file | Changes state although it is a GET; never prefetch | Not started |
| F07d | Schedules: create, edit, revoke, history | Explicit consent, named timezone, stop on reply | Not started |
| F07e | Automation overview and notification preferences | Own preferences only | Not started |

### F08 Onboarding

- **Contracts:** [Onboarding](../m3/onboarding-contract.md), [Lifecycle](../m5/onboarding-lifecycle-contract.md), [Email](../m5/onboarding-email-contract.md)
- **Vue pages:** `OnboardingAdmin`, `OnboardingForm`, `OpenInvitation`
- **Browser specs:** onboarding, onboarding-lifecycle, onboarding-notifications
- **PostgreSQL tests:** OnboardingLifecycleTest, OnboardingSecurityTest, OnboardingTest

| ID | Capability | Must keep | Status |
|---|---|---|---|
| F08a | Create a request and its one-time link; list requests | Started explicitly; link shown once and stored only as a hash | Not started |
| F08b | Ask for correction, accept, revoke, renew | Versions kept; old links stop working; revoke confirmed | Not started |
| F08c | Open the link as a client | Token stays in the fragment and is exchanged once | Not started |
| F08d | Fill, save and submit the form | No account needed; explicit sharing consent; only the approved fields | Not started |
| F08e | Client documents: upload, view, remove | Type, size and count limits; upload switch; scan before release | Not started |
| F08f | Creator opens a document | Only after a clean scan where required; proxied through Laravel | Not started |

### F09 Media kit, lead links and enquiries

- **Contracts:** [Onboarding and public presence](../m3/onboarding-contract.md), [Enquiry form](../m3a/kit-contact-proposal.md)
- **Vue pages:** `PublicPresence`, `PublicLead`, `KitContact`
- **Browser specs:** media-kit-templates, kit-enquiries
- **PostgreSQL tests:** MediaKitTemplatesTest, MediaKitImagesTest, KitEnquiriesTest

| ID | Capability | Must keep | Status |
|---|---|---|---|
| F09a | Edit the kit: three templates, sections, starter text, social accounts | Changing template keeps content; starter text blocks publishing | Not started |
| F09b | Publish and unpublish | Consent on each save while published; unpublish confirmed | Not started |
| F09c | Portfolio images | Re-encoded on upload; public only with a clean scan | Not started |
| F09d | Public kit page | Server-rendered and published fields only; stays in Blade | Not started |
| F09e | Enquiry form | Off by default; daily cap, honeypot, minimum time; becomes a private lead | Not started |
| F09f | Lead links and public lead capture | Link shown once, revocable; a repeated submission creates one lead | Not started |

### F10 Partner hub, invitations and join links

- **Contracts:** [Portal](../m3a/portal-contract.md), [Brand lead visibility](../shared/brand-lead-visibility-contract.md)
- **Vue pages:** `Portal`, `AcceptPartnership`, `JoinBrand`, `BrandPartner`
- **Browser specs:** portals, join-links, brand-lead-visibility
- **PostgreSQL tests:** JoinLinkTest, PartnershipSecurityTest, PortalTest

| ID | Capability | Must keep | Status |
|---|---|---|---|
| F10a | Partner roster with search, sort and paging | Measured columns only (D46) | Not started |
| F10b | Partner record | Shared data only; creator private data never shown | Not started |
| F10c | Invite by email, revoke, accept | Owner or admin; single use; matching recipient | Not started |
| F10d | Reusable join link and code | Owner or admin issues and disables; partner confirms before joining | Not started |
| F10e | End a partnership | Confirmed; private records of both sides kept; shared access ends | Not started |

### F11 Brand sharing and registrations

- **Contracts:** [Brand lead visibility](../shared/brand-lead-visibility-contract.md), [Campaign link](../m7/campaign-lead-link-proposal.md)
- **Vue pages:** `BrandSharing`, `BrandLeadRegistrations`
- **Browser specs:** brand-lead-visibility
- **PostgreSQL tests:** BrandLeadVisibilityTest

| ID | Capability | Must keep | Status |
|---|---|---|---|
| F11a | Register a lead with a Brand, edit shared fields, withdraw | Explicit and per lead; private notes never shared; withdraw confirmed | Not started |
| F11b | Link a registration to a campaign | Partner only; optional; same partnership (D43) | Not started |
| F11c | Shared Partner profile | Partner chooses the fields | Not started |
| F11d | Brand lead list and detail | Read-only; registered leads only | Not started |

### F12 Campaign briefs

- **Contracts:** [Campaigns](../m7/campaign-brief-contract.md)
- **Vue pages:** `Campaigns`
- **Browser specs:** campaigns
- **PostgreSQL tests:** IncentiveTest

| ID | Capability | Must keep | Status |
|---|---|---|---|
| F12a | Draft, edit and share a brief | Shared with one active Partner; a shared brief cannot be edited | Not started |
| F12b | Read briefs and linked leads | Access ends with the partnership | Not started |

### F13 Incentives and awards

- **Contracts:** [Incentives](../m8/incentives-contract.md)
- **Vue pages:** `Incentives`
- **Browser specs:** incentives
- **PostgreSQL tests:** IncentiveTest

| ID | Capability | Must keep | Status |
|---|---|---|---|
| F13a | Create, edit, share and end an offer | Owner or admin; selected active Partners; end confirmed | Not started |
| F13b | Claim with registered leads as evidence | One active award per registration per incentive; only the Partner's own cap is shown | Not started |
| F13c | Approve, reject, fulfil, reverse | Every award needs Brand approval; WeavDash never moves money | Not started |
| F13d | Offers and awards list | Partners see only their own | Not started |

### F14 Partner setup

- **Contracts:** [Partner setup](../m8/partner-setup-contract.md)
- **Vue pages:** `Enablement`
- **Browser specs:** enablement
- **PostgreSQL tests:** PartnerSetupTest

| ID | Capability | Must keep | Status |
|---|---|---|---|
| F14a | Profile and per-Brand sharing | No tax or government IDs; Partner chooses each Brand | Not started |
| F14b | Payout methods | Encrypted; password on each change; last digits only in lists | Not started |
| F14c | Contract template, signed upload, review | PDF only, 10 MB; scan rules; accept or ask for a new copy | Not started |
| F14d | Brand reveals payout details and acknowledges changes | Owner or admin; password each time; audited; never cached | Not started |
| F14e | Setup overview | Status per Brand or Partner | Not started |

### F15 Finance

- **Contracts:** [Finance](../m4/finance-contract.md)
- **Vue pages:** `Invoices`, `Payments`
- **Browser specs:** finance, professional-ui
- **PostgreSQL tests:** FinanceIsolationTest, InvoiceDraftTest, ManualPaymentTest

| ID | Capability | Must keep | Status |
|---|---|---|---|
| F15a | Invoice drafts: create, edit, void | Owner only; drafts, not tax invoices; exact minor units; void confirmed | Not started |
| F15b | Record a receipt, allocate, reverse, void | Never over-allocate; one currency; idempotency key; history kept | Not started |

### F16 Plan and usage

- **Contracts:** [Finance](../m4/finance-contract.md)
- **Vue pages:** `Entitlements`
- **Browser specs:** professional
- **PostgreSQL tests:** PilotEntitlementTest

| ID | Capability | Must keep | Status |
|---|---|---|---|
| F16a | Plan, term and usage | Amber at 80%, limit at 100% (D49); the server enforces quotas | Not started |

### F17 Privacy

- **Contracts:** [Privacy](../m3/privacy-contract.md)
- **Vue pages:** `PrivacyExports`, `PrivacyClosures`
- **Browser specs:** privacy-exports, privacy-closure
- **PostgreSQL tests:** PrivacyExportTest, PrivacyClosureTest

| ID | Capability | Must keep | Status |
|---|---|---|---|
| F17a | Request, prove identity for and download an export | Password and authenticator; 15-minute proof; workspace export for owners | Not started |
| F17b | Request and cancel closure | Effects explained; confirmed; access limited while closing | Not started |

### F18 Support access consent

- **Contracts:** [Administration](../administration/contract.md)
- **Vue pages:** `WorkspaceSupport`
- **Browser specs:** administration
- **PostgreSQL tests:** PlatformGovernanceTest

| ID | Capability | Must keep | Status |
|---|---|---|---|
| F18a | Owner approves, declines or ends support access | Purpose, areas and time limit shown; only an active owner decides | Not started |

### F19 Platform console

- **Contracts:** [Administration](../administration/contract.md), [Brand approval](../administration/brand-approval-contract.md), [Delivery](../m5/delivery-operations-contract.md)
- **Vue pages:** `PlatformSecurity`, `PlatformDenied`, `PlatformOverview`, `PlatformAccounts`, `PlatformAccount`, `PlatformWorkspaces`, `PlatformWorkspace`, `PlatformPlans`, `PlatformPlan`, `PlatformAssign`, `PlatformAssignments`, `PlatformNotifications`, `PlatformNotification`, `PlatformOperations`, `PlatformAudit`, `PlatformAuditEvent`, `PlatformOperators`, `PlatformSupport`, `PlatformSupportGrant`, `PlatformCleanup`, `PlatformCleanupBatch`, `PlatformCleanupRun`, `PlatformBrandRequests`, `PlatformBrandRequest`, `PlatformPrivacy`
- **Browser specs:** administration, delivery-operations, brand-approval
- **PostgreSQL tests:** PlatformConsoleTest, PlatformGovernanceTest, DeliveryOperationsTest

| ID | Capability | Must keep | Status |
|---|---|---|---|
| F19a | Operator authenticator and step-up | 15-minute step-up; some actions need a fresh password and code | Not started |
| F19b | Overview | Shows only what the capabilities allow | Not started |
| F19c | Account and workspace directory | Metadata only; no tenant-private content | Not started |
| F19d | Suspend, reactivate, sign out, reset authenticator | Reason required; confirmed; audited | Not started |
| F19e | Plans and assignments | Audited; existing records kept on downgrade | Not started |
| F19f | Delivery problems | Unknown outcomes need a recorded decision | Not started |
| F19g | Jobs and health | Read-only | Not started |
| F19h | Audit log | Append-only; filtered by capability | Not started |
| F19i | Operators and capabilities | Owner capability only; last-owner protection | Not started |
| F19j | Support access | Needs workspace owner approval; time-limited and audited | Not started |
| F19k | Data cleanup | Dry run only; nothing is deleted | Not started |
| F19l | Brand requests | Approve, ask for information or decline with a reason | Not started |
| F19m | Privacy requests | Reviewed by an authorized person; never grants content access | Not started |

## Cross-cutting behaviour

| ID | Behaviour | Status |
|---|---|---|
| X1 | Destructive and access-revoking actions use a confirmation that names the record and consequence, with Cancel focused first | Not started |
| X2 | Validation errors move focus and are announced | Not started |
| X3 | Result messages after each action, and distinct loading, empty, error and disabled states | Not started |
| X4 | Read-only view for viewers; plan-paused state for Professional | Not started |
| X5 | Labels, keyboard use and focus return; no axe violations | Not started |
| X6 | Desktop and 390 px layouts | Not started |
| X7 | Private pages are not stored by the browser; nothing private after sign-out | Not started |
| X8 | Friendly messages for denied, missing, expired, throttled and failed requests | Not started |

Covered today by the accessibility, confirmation-errors, flash-feedback, portal-header, ui-refinement and adversarial specs.

## Route map

Routes marked – are framework or health routes without a product screen.

| Parity | Method | URL |
|---|---|---|
| F01a | GET | `/register` |
| F01a | POST | `/register` |
| F01a | GET | `/{portal}/register` |
| F01a | POST | `/{portal}/register` |
| F01b | GET | `/` |
| F01b | GET | `/login` |
| F01b | POST | `/login` |
| F01b | POST | `/logout` |
| F01b | GET | `/{portal}/login` |
| F01b | POST | `/{portal}/login` |
| F01c | POST | `/email/verification-notification` |
| F01c | GET | `/verify-email` |
| F01c | GET | `/verify-email/{id}/{hash}` |
| F01d | GET | `/forgot-password` |
| F01d | POST | `/forgot-password` |
| F01d | POST | `/reset-password` |
| F01d | GET | `/reset-password/{token}` |
| F01e | GET | `/account/google` |
| F01e | POST | `/account/google` |
| F01e | GET | `/account/google/select` |
| F01e | GET | `/auth/google` |
| F01e | GET | `/auth/google/callback` |
| F01e | GET | `/auth/google/register` |
| F01f | GET | `/account/authenticator` |
| F01f | POST | `/account/authenticator/enroll` |
| F01f | DELETE | `/account/authenticator/enroll` |
| F01f | POST | `/account/authenticator/recover` |
| F01f | POST | `/account/authenticator/recovery-codes` |
| F01f | POST | `/account/authenticator/verify` |
| F01g | DELETE | `/sessions` |
| F01h | GET | `/account/appearance` |
| F01h | POST | `/account/appearance` |
| F01i | GET | `/account` |
| F02a | GET | `/portal/enter` |
| F02a | PATCH | `/workspace` |
| F02a | POST | `/workspace/select` |
| F02a | GET | `/workspaces` |
| F02a | POST | `/workspaces` |
| F02b | GET | `/brand/requests` |
| F02b | POST | `/brand/requests` |
| F02b | GET | `/brand/requests/{brandRequest}` |
| F02b | PATCH | `/brand/requests/{brandRequest}` |
| F03a | GET | `/{experience}/home` |
| F03b | GET | `/professional` |
| F03c | GET | `/professional/exports/{resource}` |
| F04a | GET | `/partner` |
| F04a | GET | `/partner/leads` |
| F04a | GET | `/pipeline` |
| F04a | GET | `/professional/leads` |
| F04b | POST | `/pipeline` |
| F04b | PATCH | `/pipeline/{entry}` |
| F04b | DELETE | `/pipeline/{entry}` |
| F04c | POST | `/pipeline/{entry}/stage` |
| F04d | POST | `/pipeline/{entry}/snooze` |
| F04e | POST | `/pipeline/{entry}/activities` |
| F05a | GET | `/crm` |
| F05a | GET | `/partner/contacts` |
| F05a | POST, DELETE | `/pipeline/{entry}/contacts` |
| F05a | GET | `/professional/contacts` |
| F05a | POST | `/{kind}` |
| F05a | PATCH | `/{kind}/{record}` |
| F05a | DELETE | `/{kind}/{record}` |
| F05b | POST | `/contacts/bulk` |
| F05c | POST | `/reminders/{record}/{action}` |
| F05d | GET | `/crm/exports/{resource}` |
| F06a | GET | `/outreach-templates` |
| F06a | POST | `/outreach-templates` |
| F06a | PATCH | `/outreach-templates/{template}` |
| F06a | DELETE | `/outreach-templates/{template}` |
| F06a | GET | `/partner/outreach-templates` |
| F06a | GET | `/professional/outreach-templates` |
| F07a | POST | `/automation/drafts` |
| F07a | PATCH | `/automation/drafts/{draft}` |
| F07a | POST | `/automation/drafts/{draft}/{action}` |
| F07b | POST | `/automation/drafts/{draft}/send` |
| F07c | GET | `/automation/drafts/{draft}/handoff` |
| F07d | POST | `/automation/schedules` |
| F07d | PATCH | `/automation/schedules/{schedule}` |
| F07d | DELETE | `/automation/schedules/{schedule}` |
| F07e | GET | `/automation` |
| F07e | PUT | `/automation/preferences` |
| F07e | GET | `/professional/automation` |
| F08a | GET | `/onboarding-requests` |
| F08a | POST | `/onboarding-requests` |
| F08a | GET | `/partner/onboarding` |
| F08a | GET | `/professional/onboarding` |
| F08b | POST | `/onboarding-requests/{record}/{action}` |
| F08c | GET | `/onboarding` |
| F08c | POST | `/onboarding/session` |
| F08d | GET | `/onboarding/form/{record}` |
| F08d | PATCH | `/onboarding/form/{record}` |
| F08d | POST | `/onboarding/form/{record}/submit` |
| F08e | POST | `/onboarding/form/{record}/documents` |
| F08e | GET | `/onboarding/form/{record}/documents/{document}` |
| F08e | DELETE | `/onboarding/form/{record}/documents/{document}` |
| F08f | GET, POST | `/onboarding-requests/{record}/documents/{document}` |
| F09a | PUT | `/media-kit` |
| F09a | GET | `/partner/media-kit` |
| F09a | GET | `/professional/profile` |
| F09a | GET | `/public-presence` |
| F09c | GET | `/kits/{record}/images/{image}` |
| F09c | POST | `/media-kit/images` |
| F09c | GET | `/media-kit/images/{record}` |
| F09c | PATCH | `/media-kit/images/{record}` |
| F09c | DELETE | `/media-kit/images/{record}` |
| F09d | GET | `/kits/{record}` |
| F09e | GET | `/kits/{record}/contact` |
| F09e | POST | `/kits/{record}/contact` |
| F09f | GET | `/lead` |
| F09f | POST | `/lead` |
| F09f | POST | `/lead-links` |
| F09f | DELETE | `/lead-links/{record}` |
| F10a | GET | `/brand` |
| F10b | GET | `/brand/partners/{relationship}` |
| F10c | POST | `/partner-invitations` |
| F10c | DELETE | `/partner-invitations/{record}` |
| F10c | GET | `/partnerships/accept` |
| F10c | POST | `/partnerships/accept` |
| F10c | POST | `/partnerships/prepare` |
| F10d | GET | `/join` |
| F10d | POST | `/join/accept` |
| F10d | POST | `/join/prepare` |
| F10d | GET | `/join/select` |
| F10d | POST | `/partner-join-link` |
| F10d | DELETE | `/partner-join-link` |
| F10e | DELETE | `/partnerships/{record}` |
| F11a | POST | `/lead-registrations` |
| F11a | PATCH | `/lead-registrations/{registration}` |
| F11a | DELETE | `/lead-registrations/{registration}` |
| F11a | GET | `/partner/brand-sharing` |
| F11a | GET | `/professional/brand-sharing` |
| F11c | PUT | `/partner-shared-profile` |
| F11d | GET | `/brand/lead-registrations` |
| F11d | GET | `/brand/lead-registrations/{registration}` |
| F12a | POST | `/brand/campaigns` |
| F12a | PATCH | `/brand/campaigns/{campaign}/{action}` |
| F12b | GET | `/{experience}/campaigns/{campaign?}` |
| F13a | POST | `/brand/incentives` |
| F13a | POST | `/brand/incentives/{incentive}/end` |
| F13a | PATCH | `/brand/incentives/{incentive}/{action}` |
| F13b | POST | `/partner/incentives/{incentive}/claims` |
| F13c | PATCH | `/brand/incentive-awards/{award}/{action}` |
| F13d | GET | `/{experience}/incentives/{incentive?}` |
| F14a | PUT | `/partner/enablement/profile` |
| F14a | PUT | `/partner/enablement/shares/{partnership}` |
| F14b | POST | `/partner/enablement/payout-methods` |
| F14b | PATCH | `/partner/enablement/payout-methods/{method}` |
| F14b | DELETE | `/partner/enablement/payout-methods/{method}` |
| F14c | POST | `/brand/enablement/submissions/{submission}/{action}` |
| F14c | POST | `/brand/enablement/templates` |
| F14c | GET | `/enablement/files/{kind}/{file}` |
| F14c | GET | `/partner/enablement/brands/{partnership}` |
| F14c | POST | `/partner/enablement/contracts/{partnership}` |
| F14d | POST | `/brand/enablement/partners/{partnership}/acknowledge` |
| F14d | POST | `/brand/enablement/partners/{partnership}/reveal` |
| F14e | GET | `/{experience}/enablement` |
| F15a | GET | `/finance/invoices` |
| F15a | POST | `/finance/invoices` |
| F15a | GET | `/finance/invoices/{invoice}` |
| F15a | PATCH | `/finance/invoices/{invoice}` |
| F15a | POST | `/finance/invoices/{invoice}/void` |
| F15a | GET | `/professional/finance/invoices` |
| F15b | POST | `/finance/allocations/{payment}/{action}` |
| F15b | GET | `/finance/payments` |
| F15b | POST | `/finance/payments` |
| F15b | POST | `/finance/payments/{payment}/{action}` |
| F15b | GET | `/professional/finance/payments` |
| F16a | GET | `/workspace/entitlements` |
| F17a | GET | `/account/exports` |
| F17a | POST | `/account/exports` |
| F17a | POST | `/account/exports/verify` |
| F17a | GET | `/account/exports/{export}/download` |
| F17b | GET | `/account/closure` |
| F17b | POST | `/account/closure` |
| F17b | POST | `/account/closure/{closure}/cancel` |
| F18a | GET | `/workspace/support-access` |
| F18a | POST | `/workspace/support-access/{grant}` |
| F19a | GET | `/admin/security` |
| F19a | POST | `/admin/security/enroll` |
| F19a | POST | `/admin/security/verify` |
| F19b | GET | `/admin` |
| F19c | GET | `/admin/accounts` |
| F19c | GET | `/admin/accounts/{account}` |
| F19c | GET | `/admin/workspaces` |
| F19c | GET | `/admin/workspaces/{workspace}` |
| F19d | POST | `/admin/accounts/{account}/reset-authenticator` |
| F19d | POST | `/admin/accounts/{account}/sign-out` |
| F19d | POST | `/admin/{kind}/{reference}/{action}` |
| F19e | GET | `/admin/assignments` |
| F19e | POST | `/admin/assignments` |
| F19e | GET | `/admin/assignments/create` |
| F19e | GET | `/admin/plans` |
| F19e | GET | `/admin/plans/{plan}` |
| F19f | GET | `/admin/notifications` |
| F19f | GET | `/admin/notifications/{notification}` |
| F19f | POST | `/admin/notifications/{notification}/resolve` |
| F19g | GET | `/admin/operations` |
| F19h | GET | `/admin/audit` |
| F19h | GET | `/admin/audit/{source}/{event}` |
| F19i | GET | `/admin/operators` |
| F19i | POST | `/admin/operators` |
| F19j | GET | `/admin/support-access` |
| F19j | POST | `/admin/support-access` |
| F19j | GET | `/admin/support-access/{grant}` |
| F19j | POST | `/admin/support-access/{grant}/end` |
| F19k | GET | `/admin/cleanup` |
| F19k | POST | `/admin/cleanup` |
| F19k | GET | `/admin/cleanup/runs/{run}` |
| F19k | GET | `/admin/cleanup/{batch}` |
| F19k | POST | `/admin/cleanup/{batch}/marks` |
| F19k | POST | `/admin/cleanup/{batch}/runs` |
| F19l | GET | `/admin/brand-requests` |
| F19l | GET | `/admin/brand-requests/{brandRequest}` |
| F19l | POST | `/admin/brand-requests/{brandRequest}/decision` |
| F19m | GET | `/admin/privacy-requests` |
| F19m | POST | `/admin/privacy-requests/{closure}` |
| – | GET | `/storage/{path}` |
| – | PUT | `/storage/{path}` |
| – | GET | `/up` |
