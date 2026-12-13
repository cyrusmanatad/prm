# Partner setup — contract

**Confirmed (2026-11-29):** implements Part A of [D45](../shared/decisions.md#d45--brand-enablement-partner-setup-and-kit) from the reviewed [mockup](../../mockup/partner-setup/index.html). The [proposal](enablement-proposal.md) holds the background and accepted answers. Part B (the kit) is separate work. Names below are **Proposal / implementation defaults**.

## Records

| Table | Owner | Holds |
|---|---|---|
| `partner_setup_profiles` | Partner workspace | Legal or business name, contact person, phone, email, street, city, region, postal code, country; version |
| `partner_payout_methods` | Partner workspace | Type (`bank`, `gcash`, `maya`, `paypal`), non-secret label fields (bank name, branch, account or registered name), encrypted secret (account number, mobile number or PayPal email), masked display value, preferred flag, version |
| `partner_setup_shares` | Relationship | Whether the profile is shared, its snapshot as last shared, share dates |
| `partner_payout_shares` | Relationship | The shared method, a masked snapshot (type, labels, masked value), the change flag (`changed_at`, previous masked value) and its acknowledgement |
| `partner_contract_templates` | Brand workspace | Default template (no relationship) or one for a relationship; version, file name, object key, checksum, size, scan state |
| `partner_contract_submissions` | Relationship | Signed copy against a template version; state (`submitted`, `changes_requested`, `accepted`, `superseded`), reason, decision, file fields and scan state |

## Rules

- **Who acts:**
  - Partner owners and admins edit the profile and payout methods, change sharing, and upload signed copies.
  - Brand owners and admins upload templates, accept or request a new copy, reveal payout details and acknowledge changes.
  - Other members of either workspace read. Viewers cannot write.
- **Profile sharing:** the share row stores a snapshot that is refreshed whenever the Partner saves the profile, for active relationships only. The Brand reads only the snapshot. Stopping sharing clears it. After a relationship ends, the snapshot stays readable to the Brand as the last shared profile, and later edits no longer reach it (M6-05 S3-01, [evidence](../m6/security-review-evidence.md#s3-01-fix-profile-edits-reaching-ended-relationships)). Snapshots refreshed after an end before that fix were cleared (**Confirmed**, user decision 2026-12-12).
- **Payout sharing:**
  - Shares at most one method per relationship. The Brand reads the masked snapshot only while the relationship is active and both workspaces are available, enforced by row security.
  - The full secret comes only from `app_reveal_payout(relationship)`. It requires a Brand owner or admin and an active share, writes the `payout_method.revealed` audit entry, and returns the ciphertext, which PHP decrypts.
  - Saving a shared method with a different secret or type sets the change flag and keeps the previous masked value. A Brand owner or admin clears the flag with `app_acknowledge_payout_change`.
- **Password confirmation:** revealing, and adding, changing or removing a payout method, require the current account password, checked by the server on each request. There is no remembered confirmation window. MFA is added once workspace-owner MFA is enforced (D18).
- **Encryption:**
  - Secrets are encrypted in PHP with AES-256-GCM, using `PARTNER_SETUP_KEY`, a dedicated base64 key in private configuration rather than `APP_KEY`.
  - Without the key, payout features fail closed with a clear message. Masked values and the last four characters are computed before encryption.
  - Secrets never enter logs, flash messages, notifications, Inertia page props or CSV exports. The reveal endpoint returns JSON to the requesting Brand owner or admin only, with `Cache-Control: no-store`.
- **Contracts:**
  - The applicable template is the latest relationship-specific version, otherwise the latest default.
  - A Partner uploads a signed copy when there is no open submission, or after changes were requested. A new upload supersedes a submission that had changes requested.
  - The Brand accepts a submitted copy or requests a new copy with a required reason.
  - The latest submission decides the status: none → *awaiting signature*.
- **Files:**
  - PDF only, up to 10 MiB. Stored on the private `onboarding` disk under `partner-setup/{org}/{id}` with a SHA-256 checksum.
  - The scan state follows [upload safety](../shared/staging-deployment.md#attachment-storage-and-production-boundary): `unscanned` on staging, otherwise `pending`, then `clean` or `rejected` after an inline ClamAV scan. A pending file is rescanned when someone tries to download it.
  - Downloads check row visibility, the scan state and the checksum, and are served as attachments with `nosniff` and a sandbox CSP.
- **Relationship end:**
  - The payout share stops being readable and revealable.
  - The Brand keeps the profile snapshot as last shared, templates and submissions. Profile edits after the end do not reach it.
  - The Partner keeps its profile, methods and own submissions, but can no longer download that Brand's template or upload to it.
- **Audit:** profile saved, method added, changed and removed, share changed, payout revealed, change acknowledged, template uploaded, signed copy uploaded, contract accepted, new copy requested.
- **Privacy:**
  - All six tables join the workspace closure inventory.
  - The export includes the workspace's own rows as row security shows them. A Partner's own methods include the decrypted secret. Brand-side payout shares show only masked values.

## Routes

| Method and path | Who | Purpose |
|---|---|---|
| `GET /{brand|partner}/enablement` | members | Brand: Partner setup list (`?partner=` opens the panel), `?tab=templates`; Partner: `?tab=setup|profile` |
| `GET /partner/enablement/brands/{partnership}` | Partner members | Contract page for one Brand |
| `PUT /partner/enablement/profile` | Partner owner/admin | Save profile |
| `POST /partner/enablement/payout-methods` | Partner owner/admin + password | Add method |
| `PATCH`, `DELETE /partner/enablement/payout-methods/{id}` | Partner owner/admin + password | Change or remove method (remove uses the confirmation dialog) |
| `PUT /partner/enablement/shares/{partnership}` | Partner owner/admin | Share profile and choose a payout method, or none |
| `POST /partner/enablement/contracts/{partnership}` | Partner owner/admin | Upload signed PDF |
| `POST /brand/enablement/templates` | Brand owner/admin | Upload default or relationship template |
| `POST /brand/enablement/submissions/{id}/{accept|changes}` | Brand owner/admin | Decide a signed copy (version checked) |
| `POST /brand/enablement/partners/{partnership}/reveal` | Brand owner/admin + password | JSON with the full payout details |
| `POST /brand/enablement/partners/{partnership}/acknowledge` | Brand owner/admin | Clear the change flag |
| `GET /enablement/files/{template|submission}/{id}` | either side, by row visibility | Download a template or signed copy (no portal prefix) |

## Deployment notes

- `PARTNER_SETUP_KEY` must be added to staging and production private configuration, through the generator for new installs and added by hand for the existing staging, before payout methods are used there.
- The staging backup must copy `partner-setup/` objects as well as onboarding documents.
- Production use needs accepted upload scanning and owner MFA enforcement (D45).

## Verification gates

- **Acceptance against the runtime role and real row security:**
  - isolation between Brands, Partners and non-shared relationships
  - viewers denied; stale versions rejected
  - the snapshot is refreshed and cleared; the payout share hides on relationship end
  - reveal needs a role, the password and an active share, and is audited
  - change flag and acknowledgement
  - contract flow states
  - file checks: checksum, scan state, type and size
  - secrets absent from props, exports for the Brand, and logs
  - export and inventory coverage
- **Component tests** for the Brand panel and the Partner forms.
- **Browser journeys** at desktop and mobile widths, Chromium and WebKit: the Partner completes setup; the Brand reviews, reveals and decides. The shared confirmation pattern applies, and axe reports no violations.
- Formatting, type check, build, Pint, and the existing suites pass.
