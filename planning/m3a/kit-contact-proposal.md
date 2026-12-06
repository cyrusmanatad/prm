# Media kit contact call to action proposal

**Approved 2026-12-06 as [D50](../shared/decisions.md#d50--media-kit-enquiry-form); implemented locally ([evidence](kit-contact-evidence.md)).** Route, table, function and audit names below remain **Proposal / implementation defaults**. This follows up the [public page review](media-kit-templates-evidence.md#follow-up-public-page-review-fixes). It needed the user's decision because it extends what a published kit exposes and accepts beyond [D48](../shared/decisions.md#d48--media-kit-templates-and-structured-sections).

## Problem

A published kit is shared with brands, but a brand reading it has no way to reach the creator. The rates section even says "Get in touch to discuss your campaign" (**Confirmed** in the current templates). The only channel is the website or social links, which many creators leave empty. That defeats the main job of the page.

## Constraints from the current code

- **Lead links are private, single-use capabilities.** Each link is a random 64-character token. The server stores only its hash, the creator sees it once, it expires after 30 days and it can be revoked. The token travels in the URL fragment (`/lead#token=…`) so it never reaches access logs.
- **A capture writes straight into the CRM.** `app_capture_lead` inserts a `pipeline_entries` row at the lead stage, plus a `public_lead_receipts` row tied to the link. Receipts are idempotent per link and key. `POST /lead` allows 5 requests per minute per client.
- **The public kit shows only consented public fields.** These come through `app_public_kit` and `app_public_kit_layout`. The creator's account email and contact details are not among them, and D03 keeps creator contacts private.

## Options

| Option | What a brand sees | Assessment |
|---|---|---|
| A. Show the creator's email (`mailto:`) | The address itself | Simplest, but it publishes contact details, invites scraping and spam, and needs a public-fields change and its own consent. Leads never reach the CRM. **Not recommended.** |
| B. Put a lead link token on the kit | "Contact" opens `/lead` with a token already filled in | Reuses the most code, but the token becomes public. That breaks the secret, shown-once, 30-day model: the call to action dies when the link expires or is revoked. **Not recommended.** |
| C. A kit enquiry form | "Contact" opens a short form tied to the kit | The creator's details stay private and enquiries land in the CRM like lead-link leads. Needs a new kit-scoped capture path with abuse limits. **Recommended.** |

## Recommendation (option C)

### Creator side
- A new **"Accept enquiries from this kit"** switch in the editor, off by default. Turning it on is covered by the existing consent asked on every save while a kit is published. The consent wording adds "and an enquiry form".
- Enquiries appear as leads in the Partner Leads screen (D24), with the source **Media kit**. The kit card's "Leads received" figure counts them alongside lead-link leads.
- There are no email notifications in the first release, in line with other first releases (for example D45). The creator sees new leads in the portal.

### Public page
- A **Contact** button in the kit's top section, next to "Visit website". In Spotlight it is the main button, filled with the accent colour. A second Contact button sits after Rates, and the "Get in touch…" text becomes that link.
- The button opens `/kits/{id}/contact`, a public page built from the same `FoundationShell`, `FormField` and shared button as `PublicLead.vue`. It has the same fields: client name, contact name, email and the consent checkbox. It adds an optional message of up to 1,000 characters and names the creator: "Send your details to {kit title}".
- After sending, the page confirms in place with the same wording style as `/lead`. Only the kit title and the brand's own input appear, and nothing reveals whether the creator exists or is active beyond what the kit already shows.
- If the switch is off, or the kit is unpublished or suspended, no button appears and the contact URL returns 404, like the kit itself.

### Server and data (**Proposal / implementation defaults**)
- `POST /kits/{id}/contact` calls a new security-definer function, `app_capture_kit_enquiry(kit, key, digest, brand, contact, email, message, new_id)`. It applies the same checks as the public kit (published, consented, enquiries on, workspace not closing or suspended) and writes the same `pipeline_entries` row.
- Receipts gain a source: either `public_lead_receipts.link_id` becomes nullable with `kit_id` and a check that exactly one is set, or a separate `kit_enquiry_receipts` table holds them. Idempotency is per kit and key.
- The message goes into the lead's existing private `notes` field (`pipeline_entries.notes`, up to 5,000 characters). That field stays under the CRM's existing RLS and is never copied into Brand-visible lead projections.
- Audit records `kit_enquiry.received` with no content. Privacy closure and export include the new rows wherever they cover lead receipts.

### Abuse limits
Unlike a lead link, this form is reachable by anyone who has the kit URL:
- 5 requests per minute per client (the same as `/lead`), plus a per-kit cap of **20 enquiries a day**. Once a kit reaches the cap, the form shows "This creator isn't taking new enquiries right now. Try again tomorrow." The creator sees that the cap was reached.
- A hidden honeypot field and a minimum fill time of 3 seconds reject simple bots without a third-party service.
- A CAPTCHA (for example Cloudflare Turnstile) is **not** in the first release: it sends visitor data to an outside service. Reconsider it only if staging or pilot traffic shows spam getting past the limits above.

## Decisions (**Confirmed** 2026-12-06: all five recommended answers accepted)

1. Approve option C, a kit enquiry form, rather than showing an email or embedding a lead link. *Recommended: yes.*
2. Enquiries switch off by default, with an editor prompt to turn it on when publishing. *Recommended: yes.*
3. Include the optional message field (stored as a private CRM note). *Recommended: yes, up to 1,000 characters.*
4. Per-kit daily cap of 20, with no CAPTCHA in the first release. *Recommended: yes; review after the pilot.*
5. Professional profiles get the same form, with the "Pricing on request…" text linking to it. *Recommended: yes, matching D48's "both Partner and Professional".*

## Acceptance (once approved)

- **Database (real PostgreSQL RLS):** another workspace cannot read enquiries. Suspended, closing, unpublished and switched-off kits return 404 and write nothing. The daily cap, idempotency conflicts and rollback are enforced in SQL, not only in PHP.
- **Interface:** labelled fields with errors next to them, visible focus, and success and failure announced. The form uses the shared components, and the button matches each template. Checked at 1440×900 and 390×844 with axe browser journeys for desktop and mobile.
- **Records:** decision recorded as a new D-number, evidence in `planning/m3a/kit-contact-evidence.md`, and the planning index and status updated.
