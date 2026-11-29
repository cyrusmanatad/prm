# Partner setup — verification

**Scope:** D45 Part A, Partner setup, implemented locally on `feat/partner-setup` (based on `8624e6e`) under the [contract](partner-setup-contract.md), from the reviewed [mockup](../../mockup/partner-setup/index.html). Date: 2026-11-29. Not merged or deployed.

## Commands and results

| Gate | Command | Result |
|---|---|---|
| Formatting | `npm run format:check:changed` | Pass (19 files) |
| Types | `npm run typecheck` | Pass |
| Component tests | `npm test` | Pass, 48 files and 278 tests, including new `PartnerSetup.test.ts` (7) and updated navigation tests |
| Build | `npm run build` | Pass |
| PHP style | `vendor/bin/pint --test` | Pass |
| Unit and feature | `php artisan test` | Pass, 61 tests |
| PostgreSQL integration | `phpunit -c phpunit.pgsql.xml` | Pass, 45 tests |
| Acceptance (runtime role, real row security), fresh database | `phpunit -c phpunit.acceptance.xml` | Pass, 276 tests and 6,689 assertions, 3 skipped. New `PartnerSetupTest` passes 6 tests and 130 assertions |
| Browser journeys | `enablement`, `portal-home`, `partner-navigation` and `incentives` specs, on desktop, mobile and webkit-desktop | Pass, 18 runs |
| Migration | apply, roll back and reapply locally | Pass |

### What the acceptance tests cover

- Profile sharing as a snapshot: it follows edits and is cleared when sharing stops. Other Brands see nothing, and stale versions are refused.
- Payout secrets are stored only as ciphertext, with masked display values. Wrong passwords and viewers are refused.
- Brand members see masked values. Only owners and admins can reveal, with the password, and each reveal is audited and served with `no-store`.
- A label-only edit is not flagged; a new account number is flagged until acknowledged.
- Ending a relationship removes payout access at once and keeps the last shared profile in the Brand's "Relationship ended" list.
- Contract flow: refused without a template, PDF only, one open copy at a time, a reason required for a new copy, the earlier copy superseded, and accepted. Downloads stay scoped to the two workspaces.
- Outside staging, files wait for a clean scan before download. A pending file is rescanned on download.
- The Partner export includes its decrypted payout values. The Brand export has no methods and only masked shares. The closure inventory covers all six tables.

### What the browser journey covers

1. The Brand uploads a template.
2. The Partner saves details, is refused with a wrong password, then adds a bank account and shares it.
3. The Partner uploads a signed copy.
4. The Brand reviews it, reveals the account number with the password, and requests a new copy with a reason.
5. The Partner re-uploads, and the Brand accepts through the confirmation dialog, where Cancel has focus.

Each major screen passed an axe check with no violations and no horizontal overflow.

## Visual inspection

Chromium at 1280×720 and 390×844, captured to temporary files outside the repository and deleted after review: the Brand review panel, the Partner profile and payout methods, and the Partner contract page.

- Fixed during review: the Partner contract page had no level-one heading (axe); "Contract with {Brand}" is now the page `h1`.
- Fixed during review: the panel History entries stacked the date, a separator and the text on separate lines; they now use the shared timeline layout.
- Fixed during testing:
  - adding a payout method sent version 0, which the rule rejected without a visible message
  - a SQL parameter named `state` clashed with the `state` column
  - ended relationships became unreadable to the Brand; the Partner's name is now stored on shares and submissions
- Observation, not changed: stacked flash toasts can cover the top of the page on phones. This is the shared toast container, as noted for incentives.

## Unverified gates and deployment notes

- WebKit mobile and real Safari were not run for the new journey.
- No screen-reader pass beyond axe and the focus checks in the journeys.
- MFA on reveal waits for workspace-owner MFA enforcement (D18). Reveals and payout changes currently check the password on every request.
- **Before staging:**
  - add `PARTNER_SETUP_KEY` to `staging.env`; payout methods fail closed until then
  - extend the staging backup to copy `partner-setup/` objects alongside onboarding documents
- **Before production:** accepted upload scanning and owner MFA enforcement (D45).
