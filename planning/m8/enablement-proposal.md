# Brand enablement

**Confirmed (2026-11-29)** — approved as [D45](../shared/decisions.md#d45--brand-enablement-partner-setup-and-kit); Part A is implemented locally under the [Partner setup contract](partner-setup-contract.md); Part B is not started. This document proposes bringing the first part of Brand enablement forward from the deferred M8-02 scope ([remaining tasks](../shared/remaining-tasks.md)). It has two parts:

- **Part A — Partner setup:** a Brand collects what it needs to work with and pay a Partner: the Partner's details, a signed contract and a payout method.
- **Part B — Enablement kit:** a Brand shares ready-to-use material (captions, guides and links) and sees which items Partners use.

Items marked **Confirmed** were answered by the user on 2026-11-29, including the recommended answers to questions 2–8. Remaining **Proposal** items in the design sections are implementation defaults.

**Confirmed (2026-11-29):**

- Enablement includes Partner setup and the kit; **Partner setup is built first**.
- Contracts follow a template → sign → review flow.
- Payout methods: **bank transfer, GCash, Maya and PayPal**.
- No preference was given for personal information fields, so this proposal uses the recommended contact and address fields, with no tax or government IDs (see [open questions](#readiness-and-open-questions)).

## Problem

Before a Brand can work with a new Partner, it collects the Partner's details, gets a contract signed and records where to pay rewards. Today this happens over email and chat, contracts sit in inboxes, and bank details are pasted into messages. Brands also share captions, talking points and product links the same way, with no record of who has the current version or uses it.

The Brand **Enablement** item shows **Soon**. Approved incentives (D44) are paid outside WeavDash, so Brands need a reliable place to see where to pay a Partner.

**Mockup:** the Brand Home reference shows an *Enablement kit* with Brief, Captions, Assets and Training cards and usage figures. Briefs already exist as [campaign briefs](../m7/campaign-brief-contract.md) (D42). The mockup has no Partner setup screens; those would be designed in a new mockup before implementation.

## Sensitive data and recorded decisions

Part A collects the most sensitive data WeavDash would hold. It touches these recorded decisions:

| Decision | What it says | How this proposal fits |
|---|---|---|
| [D11 / D20](../shared/decisions.md#major-open-questions) | Collection is limited to business, contact, email, website and brief details; tax IDs, permits and shipping are excluded; future sensitive collection is open | Personal details stay at contact and address. Tax IDs remain excluded until a privacy review approves them. |
| [D07](../shared/decisions.md#major-open-questions) | Manual records and drafts first; integrated e-signature later | The Partner signs outside WeavDash and uploads the signed PDF, which is a manual record. No e-signature integration. |
| [D12](../shared/decisions.md#major-open-questions) | No custody of funds in the MVP | WeavDash stores where to pay, never moves money. Brands still pay outside WeavDash, as for incentives. |
| [Upload safety](../shared/staging-deployment.md#attachment-storage-and-production-boundary) | Production files need ClamAV scanning; staging allows only labelled unscanned test files | Contracts use the existing scanned, private attachment model on R2 ([D41](../shared/decisions.md#d41--cloudflare-r2-for-staging-and-production)). |
| D09 / D18 | Workspace-owner MFA is required before production | Revealing payout details relies on recent re-authentication; owner MFA must be enforced in production before Part A goes live there. |

## Part A — Partner setup

### Concepts

- **Setup profile.** The Partner keeps one profile and its payout methods in its own workspace, and chooses which connected Brands may see them. It enters its details once, not once per Brand.
- **Setup checklist.** For each Brand relationship, the Partner sees what that Brand asks for (details shared, contract signed, payout method shared) and its status. The Brand sees the same checklist per Partner.
- **Contract.** A template the Brand provides and the signed copy the Partner returns. It belongs to one relationship.

### Personal details

- **Proposal:** fields are legal or business name, contact person, phone, email and mailing address (street, city, province or state, postal code, country). No tax ID, birth date or government ID.
- The Partner shares its profile with a Brand explicitly. Sharing shows exactly which fields the Brand will see. Later edits update what that Brand sees, marked with an **Updated** date.
- Partner owners and admins edit the profile. Brand owners, admins and members can read a shared profile.

### Contract

**Confirmed:** template → sign → review.

1. The Brand uploads a contract template as a PDF, either one for all Partners or one for a specific Partner. Replacing a template keeps earlier versions.
2. The Partner downloads it, signs it outside WeavDash and uploads the signed PDF.
3. The Brand accepts the signed copy, or asks for a new one with a reason. Both actions use the shared confirmation dialog.
4. An accepted contract shows the accepted date, who accepted it, and both files for download on both sides.

- **States:** *awaiting signature → submitted → accepted*, or *submitted → changes requested → submitted*.
- **Files:**
  - **Proposal:** PDF only, up to 10 MiB, which is above the current 2 MiB onboarding limit because signed scans are often larger.
  - Files stay private, are downloaded only through tenant-authorized links, and are stored with checksums.
  - In production a file is downloadable only after a clean scan; on staging it carries the existing **Unscanned (staging only)** label.
- Every upload, replacement, acceptance and change request is audited.

### Payout method

**Confirmed:** bank transfer, GCash, Maya and PayPal.

| Method | Fields |
|---|---|
| Bank transfer | Bank name, account name, account number, optional branch |
| GCash | Registered name, mobile number |
| Maya | Registered name, mobile number |
| PayPal | Account name, PayPal email |

- **Methods and sharing:** a Partner can save several methods, mark one as preferred, and choose which method each Brand sees.
- **Security, as a proposal and an implementation default:**
  - **Encrypted at rest:** account numbers, mobile numbers and PayPal emails are stored encrypted. A masked version, such as `•••• 4821` or `0917 ••• 8834`, is stored separately for display.
  - **Masked by default:** everyone sees the masked value. Only Brand owners and admins can reveal the full value, after confirming their password (and MFA once enforced). Every reveal is audited with who, when and which Partner.
  - **Changes need confirmation:** adding or changing a method requires the Partner owner or admin to confirm their password, and is audited.
  - **Brands see changes:** when a shared method changes, the Brand sees a **Changed on [date] — confirm with the Partner before paying** flag until a Brand owner or admin acknowledges it. Changed payout details are a common fraud route, for example after an account takeover.
  - **Not in exports or logs:** full details never appear in logs, emails, notifications or CSV exports. The Brand's privacy export includes only masked values; the Partner's own export includes its full details.
- **No money movement:** WeavDash never validates, debits or pays an account. Incentive fulfilment stays a recorded action by the Brand.

### Screens

- **Brand, Programs › Enablement (Partner setup tab):**
  - a table of Partners with the status of details, contract and payout method
  - filters by status
  - a Partner setup panel to view details, download or review the contract, and reveal the payout method
  - a contract template area
  - a setup card on the existing Partner record
- **Partner, Programs › Enablement (Setup tab):**
  - the checklist for each connected Brand
  - the profile and payout methods form
  - contract download and signed upload
- **Mockup:** a new mockup for these screens is reviewed before implementation, as for campaigns and incentives.

## Part B — Enablement kit

Built after Part A. The behaviour below is unchanged from the first draft of this proposal.

- **Item types (Proposal):**
  - **Caption:** copy-ready text, up to 20 variants of up to 2,200 characters each
  - **Guide:** formatted text such as talking points, brand guidelines or an FAQ; this covers the mockup's *Training* card without courses or quizzes
  - **Link:** an external `https` address with a description
- **Files:** product photos and other files are shared through Link items to the Brand's own drive until file items are approved.
- **Sharing:**
  - Items are private drafts until shared, with an audience of all or selected active Partners.
  - An item can optionally be linked to a campaign, so a brief carries its kit.
  - Shared items stay editable, with an **Updated** date, and the audit log keeps the previous content.
  - Retiring an item hides it from Partners and keeps its usage for the Brand.
- **Usage:** opens, caption copies and link opens are recorded as daily counts per item and Partner. Link addresses are never fetched by the server and open with `rel="noopener noreferrer"`.
- **Screens:** an Enablement kit tab on both sides, with a **What Partners see** preview on the Brand form. Linked items also appear on the campaign record, and the Brand Home *Enablement kit* section shows real figures.
- **Not proposed:**
  - post tracking ("linked to 41 posts")
  - Partner comparisons ("register 2× more B2B leads")
  - course completion
  - emailed or automatic kit sending

## Data and access design

**Proposal / implementation defaults:**

- **Part A tables:**
  - `partner_setup_profiles`: one per Partner workspace, holding the contact and address fields.
  - `partner_payout_methods`: Partner workspace, method type, encrypted details, masked display value, preferred flag and version.
  - `partner_setup_shares`: per partnership, which profile and which payout method the Brand may see, the share date, and whether a change is awaiting acknowledgement.
  - `partner_contract_templates`: Brand workspace, optional partnership, version and the file reference.
  - `partner_contracts`: partnership, template version, state, signed file reference, reason, decision and version.
- **Part B tables:** `enablement_items`, `enablement_item_partners` and `enablement_usage` (daily counts), as in the first draft.
- **Access rules:** forced RLS on every table, following the [campaign brief](../m7/campaign-brief-contract.md) and [incentive](incentives-contract.md) patterns.
  - A Brand reads a Partner's profile and payout method only through an active share on an active, available relationship.
  - Encrypted payout details are returned only by a reveal function that checks the role and recent re-authentication, and records the reveal.
  - A Partner never sees another Partner's data or the Brand's other relationships.
- **Writes:** all writes go through security-definer functions with role, version and relationship checks. The runtime role cannot write these tables directly.
- **Encryption:** application-level encryption with a dedicated key held in private configuration, not the general application key, so it can be rotated separately. Key handling joins the pending [secret rotation](../shared/staging-deployment.md) work.
- **Relationship end (Proposal):**
  - The Brand loses access to payout details immediately.
  - It keeps the accepted contract and the profile as last shared, as a business record, under the retention rules still open in D11.
  - The Partner keeps its own data.
- **Privacy:** every table is included in the workspace privacy export (payout details masked for the Brand) and in the closure review. The privacy inventory adds each new table.

## Out of scope

- moving money, validating accounts, or payment-provider integration (M8-01)
- tax IDs, withholding and Form 2307 until a privacy review approves collection
- government ID uploads
- e-signature integration
- kit file uploads, ZIPs and video
- courses, quizzes and completion tracking
- post tracking and performance comparisons
- email or automated sending of kits
- AI-written captions

## Readiness and open questions

1. **Confirmed:** start now, as with D42–D44, beginning with a mockup of the Partner setup screens ([prototype](../../mockup/partner-setup/index.html)).
2. **Confirmed:** personal details are contact and address only. Adding a tax ID (needed later for withholding and Form 2307) requires a privacy review first.
3. **Confirmed:** contract files are PDF only, up to 10 MiB, and live in production only after production upload scanning is accepted.
4. **Confirmed:** when a relationship ends, the Brand loses payout details immediately and keeps the accepted contract and last shared profile as a business record.
5. **Confirmed:** a changed payout method is flagged to the Brand until an owner or admin acknowledges it.
6. **Confirmed:** the Brand sees per-Partner kit usage counts, and the Partner page states this plainly.
7. **Confirmed:** an "all active Partners" kit audience includes Partners who connect later.
8. **Confirmed:** no email notifications in the first release; in-app badges only.
9. **Before implementation:** a mockup of the Partner setup screens is reviewed. **Before production use of Part A:** workspace-owner MFA is enforced and production upload scanning is accepted.

## Verification gates

- **Part A, PostgreSQL RLS and integration:**
  - another Brand, and a Brand without an active share, cannot read profiles, payout methods or contracts
  - full payout details come only from the reveal function, for owners and admins with recent re-authentication, and every reveal is audited
  - viewers cannot write; stale versions are rejected
  - a changed payout method raises the Brand flag
  - ending a relationship removes payout access and keeps the accepted contract
  - contract files are private, scanned in production and labelled on staging
  - export and closure include every table, with payout details masked for the Brand
- **Security:**
  - payout details never appear in logs, notifications, emails or CSV exports
  - encryption uses the dedicated key
  - reveal and change actions require password confirmation
- **Part B:** the RLS, link safety and usage gates from the first draft.
- **Browser journeys at desktop and mobile widths, Chromium and WebKit:**
  - the Partner completes setup and the Brand reviews it, reveals a payout method and accepts or rejects a contract
  - the Brand shares kit items and the Partner uses them
  - confirmation dialogs follow the shared pattern, and axe reports no violations
- Formatting, type check, build, and the existing campaign, incentive, lead visibility and privacy suites pass.
