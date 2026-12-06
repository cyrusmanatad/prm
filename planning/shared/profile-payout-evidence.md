# Profile and payout redesign

**Scope:** Partner Enablement › Profile and payout (`PartnerProfile.vue`, profile rules in `portal-theme.css`) and the Enablement tab list (`Enablement.vue`) for Partner and Brand. UI-only; validation, permissions, password checks, record versions and data contracts unchanged. **Date:** 2026-12-06. **Revisions:** `15aa43a` and `6faf2c3`, merged in [cyrusmanatad/prm#153](https://github.com/cyrusmanatad/prm/pull/153). **Confirmed:** owner approved the redesign mockup and asked for the Kit tab removal (2026-12-06).

## Change

| Area | Before | After |
|---|---|---|
| Details header | "Shared with" as plain text | Chip, plus "Last updated" from `profile.updated_at` |
| Contact, Address | Uppercase legends | Heading and one-line description per group; side column once the form is 720px or wider; address postal code and country split 1:2 |
| Save | Button below the fields | Save bar under a divider naming the Brands who will see the change |
| Payout method icon | Text badge ("BANK", "GCASH") | Icon per kind: bank, phone for GCash and Maya, wallet for PayPal |
| Preferred method | Neutral badge that read as an unselected radio | Accent border and tint, success "Preferred" badge |
| Edit, remove | Bordered buttons under the details | Borderless 44px icon buttons, top right; remove turns red on hover and still opens the password confirmation |
| Sharing status | Hint line | Footer row with icon ("Not shared with any Brand" when none) |
| Add payout method | Secondary button | Dashed slot |
| Security note | One paragraph | Titled three-item list |
| Enablement tabs | Placeholder "Kit · Soon" for Partner and Brand | Removed |

**Confirmed (2026-12-06):** the owner approved the Contact ("Who Brands reach about campaigns and payments.") and Address ("Where Brands send invoices and products.") descriptions.

**Proposal:** a "Make preferred" shortcut on each payout card. Not built: changing a method needs the password and there is no dedicated endpoint, so the preferred choice stays in the edit dialog.

## Verification

| Check | Result |
|---|---|
| `npm run format:check:changed` | Passed |
| `npm run typecheck` | Passed |
| `npm test` | 51 files, 313 tests passed |
| `npm run build` | Passed |
| Browser `enablement` (desktop + mobile), after rebuilding the local `app` image | 2 passed (run before the Kit tab removal) |
| Served bundle after the Kit removal and image rebuild | No Kit tab in the Enablement chunk |

The Playwright JSON reporter could not write `src/test-results/results.json` (root-owned file); test results are unaffected.

## Visual inspection (Partner)

| Viewport | Findings |
|---|---|
| Desktop project | Two columns; details form about 600px, so groups stack their heading above the fields. Preferred card, icons and security list render as designed. |
| Mobile project | Single column. First capture showed the save bar outside the card (negative margins assumed desktop card padding) and no bullet markers in the security list; both fixed and recaptured. |

Temporary screenshots were removed after inspection.

## Unverified

No WebKit run. Brand view of the tab list was not inspected visually. Not deployed to staging.
