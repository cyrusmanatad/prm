# Media kit enquiry form evidence

**Scope:** [D50](../shared/decisions.md#d50--media-kit-enquiry-form), implemented 2026-12-06 on `main` at `e6d3e2b` with uncommitted changes. Local stack only; not deployed. Design: [kit contact proposal](kit-contact-proposal.md).

## Changes

- **Database** (`2026_12_06_000001_add_media_kit_enquiries`, [SQL](../../src/database/sql/media-kit-enquiries.sql)):
  - `media_kits.enquiries` (default off).
  - `kit_enquiry_receipts`: members can read it; the runtime cannot write it.
  - `app_public_kit_contact`: the kit title while it takes enquiries; does not count a view.
  - `app_capture_kit_enquiry`: checks published, consented, switched on and not closing. Locks the kit row, then applies idempotency and the 20-per-24-hours cap and writes the lead.
  - The pilot quota trigger also accepts a kit capture. The workspace closure inventory includes the receipts.
  - The rollback restores the previous inventory and trigger. It refuses if receipts exist or any kit has enquiries on.
- **Server:** `GET` and `POST /kits/{id}/contact` (`KitEnquiryController`, `KitEnquiries`).
  - Unavailable kits return 404, as the kit page does, including suspended workspaces.
  - A signed form value must be under 2 hours old. A filled hidden field, or a post within 3 seconds, is answered as sent and nothing is stored.
  - The daily cap and a full pilot lead quota both give "This creator isn't taking new enquiries right now. Try again tomorrow."
  - The lead's private notes start with "Sent from the enquiry form on your media kit." (or "portfolio"), followed by the message.
  - Sending allows 5 requests per minute per client. The page shares the kit page's allowance.
- **Public kit:** a filled **Contact** button in the top section, the same pill size as "Visit website" (34px on desktop; all link pills 44px on phones and touch screens). It is white on the dark Spotlight band. With packages, a **Send an enquiry** button follows Rates. "Rates on request" makes "Get in touch" an underlined link.
- **Contact page** (`KitContact.vue`): built from `FoundationShell`, `FormField` and the shared button, like `PublicLead.vue`. Adds an optional message with a character count, a hidden field and a consent line naming the creator. After sending, a confirmation card links back to the kit; the app toast announces the result.
- **Editor:**
  - "Accept enquiries from this media kit/profile" switch. The hint changes when the kit is published with enquiries off.
  - A notice when the daily limit is reached. The consent wording names "an enquiry form" when the form is on.
  - The preview shows the buttons and links to the form once the kit is saved and live.
  - "Leads received" includes enquiries.

**Deviations from the proposal:**
- No audit event: `audit_logs` requires an actor and a public capture has none, as with lead links. The receipt is the record.
- The source shows in the lead's notes rather than as a new Leads column.
- Professional workspaces need an active plan to save a kit, as before.

## Verification

- **Checks:**
  - `format:check:changed` (8 files) and `typecheck` pass.
  - `npm test`: 51 files, 313 tests, including the new `KitContact.test.ts` and two new `MediaKit.test.ts` cases.
  - `npm run build` and Pint pass.
- **Acceptance (PostgreSQL, runtime role):**
  - New `KitEnquiriesTest`, 5 tests:
    - switch, publication and suspension return 404, and the contact page does not count a view;
    - lead fields and notes, idempotent retry and a 409 conflict;
    - Leads received count, cross-workspace RLS read and a direct runtime write refused (42501), and the closure inventory;
    - hidden field, instant, expired, forged and other-kit forms;
    - daily cap and the 24-hour roll-off, the pilot quota, the Professional wording, and the 5-per-minute limit.
  - Related suites `KitEnquiries|MediaKit|PublicPresence|Professional|PilotEntitlement|PrivacyClosure|OnboardingSecurity`: 54 tests pass.
  - Full suite: 290 tests, with 2 failures outside this change. `PresentationDatasetTest` requires a fresh disposable database ("Use a fresh disposable database"). `SyntheticRecoveryTest::test_smtp_disconnect…` concerns SMTP recovery. Neither touches media kits. Neither was re-run on `main` for comparison.
- **Integration (`phpunit.pgsql.xml`):** not run before #149 merged. On `main`, CI then failed `OnboardingTest::test_lead_links_have_labels_statuses_lead_counts_and_pages`, which asserts the exact editor summary and now also receives `enquiryLimitReached`. The expectation was updated in a follow-up fix; `OnboardingTest` passes locally (13 tests). The 4 `PortalTest` cases need the CI-only `test_approved_brand` fixture and were not run locally.
- **Browser journeys:** `kit-enquiries.spec.ts` (new), `media-kit-templates.spec.ts` and `onboarding.spec.ts`, desktop and mobile: 8 passed, axe and mobile touch targets included. Fixed on the way:
  - the inline "Get in touch" link needed an underline (`link-in-text-block`);
  - the Contact button was 42px on mobile;
  - the hidden field and "Back to the media kit" link were caught by the touch-target check.
  - The JSON reporter still cannot write the root-owned `src/test-results/results.json`; results are unaffected.
- **Visual check:** a kit with enquiries on, at 1440×900 and 390×844, in Spotlight, Minimal and Classic (template class swapped in the browser); after matching the website pill, Contact, Visit website and Send an enquiry are all 34px tall on desktop and 44px on mobile. The contact page at both sizes. No sideways scrolling. Captures were inspected and deleted.

## Unverified

- The "Send an enquiry" button after rate packages is covered by markup and unit tests only; the browser journey uses "Rates on request".
- Staging and production rollout. The new migration has run only on the local database.
- Spam levels in real use. A CAPTCHA stays out until pilot traffic shows a need (D50).
