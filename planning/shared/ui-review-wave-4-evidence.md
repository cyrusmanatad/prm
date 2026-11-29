# UI review wave 4 evidence

Scope: approved review item UXR-04 (Partner hub roster), from the 2026-11-27/29 UI/UX review, **Confirmed** by the user on 2026-11-29 with the proposed option. The roster part of the D21/D23 reference composition is revised by [D46](decisions.md#d46--partner-hub-roster-shows-measured-columns-only), recorded in the same change. Branch `ui/uxr-wave-4`, based on `ff8abb3` and independent of waves 1–3 (cyrusmanatad/prm#118, #119, #120). Local stack only; not deployed.

## Changes

| Area | Before | After |
| --- | --- | --- |
| Columns | Partner, Tier, Leads (30d), Sales, Revenue, Health, Last active, Action; four columns “Unavailable” in every row; `min-width: 820px` | Partner (name, “Since <date>”, Paused badge when paused), Leads (30d), Total registered, Last active, Actions; `min-width: 600px` |
| Row status | “Active partnership” on every row | Shown only when Paused |
| Row action | Direct End partnership icon | “Actions for <Partner>” menu: View record, Lead registrations, End partnership… (owners and admins only), using the shared confirmation |
| Search | Text field plus a Search button | Filters 300ms after typing stops; Enter applies at once; focus stays in the field; a status line announces “N partners match …” |
| Sorting | Fixed acceptance order | Column headers sort on the server: name A–Z; Leads (30d), Total registered and Last active highest or latest first. Clicking the active header returns to the default (partnership date). The header carries `aria-sort`. |

### Server

- `LeadRegistrations::roster()` takes an allowlisted `sort` (`since`, `name`, `leads_30d`, `leads_total`, `last_active`); any other value falls back to `since`.
- Figure orders put paused partnerships last, so the order does not reveal their hidden figures. Every order ends on `accepted_at, id`, so paging is stable.
- `PortalController` validates `sort` (422 for unknown values) and echoes it in `partnerFilters.sort`.
- The query reads the same partnership and registration rows as before; no new data is exposed.

Files: `app/Services/LeadRegistrations.php`, `app/Http/Controllers/PortalController.php`, `resources/js/features/portals/BrandDashboard.vue`, `features/portals/types.ts`, `planning/shared/decisions.md` (D46, with a pointer from D21).

### Notes

- The dev-only reference fixture branch of the Partner hub (`fixture`) keeps the original D21 composition for the visual reference test.
- The summary tiles and the “Segments unavailable” chip are outside UXR-04 and unchanged (UXR-02 was not approved).
- The proposal's open dependency is settled: total registered per Partner was already in the roster payload (`leads_total`).

## Verification

Run 2026-11-29 on `ui/uxr-wave-4` (working tree based on `ff8abb3`), with the app and acceptance images rebuilt from the branch.

| Command | Result |
| --- | --- |
| `docker compose --env-file src/.env run --rm -T acceptance vendor/bin/phpunit -c phpunit.acceptance.xml --filter 'BrandLeadVisibilityTest\|HomeVisibilityTest'` | 15 tests, 762 assertions pass (real PostgreSQL RLS). New checks: order by since, name, leads_total and leads_30d, fallback for an unknown value in the service, `partnerFilters.sort` echoed, 422 for `?sort=revenue` |
| `vendor/bin/pint` (changed PHP) | pass |
| `npm run format:check:changed`, `npm run typecheck`, `npm run build` | pass |
| `npm test` | 48 files, 280 tests pass (`BrandLeadVisibility.test.ts`: columns, menu, sorting, debounced search, a single visit on Clear search; `PartnershipPaused.test.ts` updated) |
| `npm run test:browser -- brand-lead-visibility portals accessibility brand-approval --project=desktop --project=mobile` | 16 passed (final run) |

Earlier runs failed in this change's own expectations:

- **Ambiguous locators:** the 30-day and total count links have similar names, so specs now match “… in the last 30 days”.
- **Clear search raced a delayed search:** a delayed search was still queued and replaced a later navigation. The roster now remembers the last search it sent, and a unit test covers a single visit.

Browser journeys now cover:

- the measured column headers, with no “Unavailable” in the roster;
- search as you type, with the URL, focus kept in the field and the announced count;
- End partnership from the row menu with the keyboard: Cancel focused, Escape returns focus to the menu button, and the last page empties;
- the Brand side of `portals.spec.ts` through the menu.

### Visual findings

The 1440×900 capture was inspected in a temporary directory and deleted. The 390×844 capture was taken but not inspected; the mobile journey's axe, scroll and touch-target checks passed.

- **1440px:** all five columns and the “⋯” buttons are visible without horizontal scrolling. Each name sits on one line with “Since Oct 20, 2026” beneath it.

Pre-existing and out of scope: on `/brand` the sidebar highlights both Partner hub and Campaigns.

### Unverified

- Sorting by Last active in the browser; the service orders are covered by acceptance for since, name, leads_total and leads_30d only.
- WebKit/Safari and real assistive technology.
