# Home layout evidence

**Scope:** Partner and Professional Home (`features/home/HomeView.vue`, `css/home.css`), following the user's Home design (**Confirmed** 2026-11-29). The user approved building it "with fixes"; those fixes are listed below. Brand Home uses the same layout with its own tasks and figures. Branch `ui/home-redesign`, based on `8c93759`. Local stack only; not deployed.

This replaces the Home parts of UXR-11. Round 3 of the local review workspace (UXR-21…27) was retired after the merge (2026-11-29, at the user's request): its proposals, previews and Home mockups were removed, and the IDs are marked retired so they are not reused. No server or payload change: every element uses fields that `PortalHome` already returns.

## Changes

| Area | Before | After |
| --- | --- | --- |
| Heading | “Home” and the workspace name | Workspace name above “Home”; “Workspace overview · Updated …” and Refresh on the right |
| Figures | Behind an Analytics tab, below the prompt | Always visible under the heading. Open pipeline value lists one currency per line. Only Reminders due is tinted, because it asks for action. Each figure links through an arrow icon in its top-right corner (32px; 44px on touch and phones) named “View <figure>”, instead of a “View” text link (user request, 2026-11-29). |
| Needs attention | One row per reminder or next action. The same lead appeared twice. | One row per lead (reminders matched on `entry_id`), under day headings with a badge (“15 days overdue”, “Overdue today”, “Due today”). Chips list each item; a chip names its own day when it differs from the heading. One **Open** link per row. Onboarding and approvals sit under “Waiting for review”. |
| Count and filter | None | A “21 due” badge counts `reminderTotal + leadsDue`, not only the loaded rows. Filter chips (All / Reminders / Next actions) reuse `FilterChips`, with an empty message for each filter. |
| Prompt | Full-width card | Right-column card with a primary action; dismiss moves focus to the stage card heading |
| Leads by stage | In the Analytics tab | Right column; count and per-currency value per stage; Lost striped in the bar and set apart as “not in pipeline” |
| Recently updated | Analytics tab | Main column. Values and dates stay on one line, values align right, and overdue next actions get a badge. |
| Activity | Separate tab | Right column, grouped by day with an icon per kind; six entries shown, then “Show N more” |
| Tabs | Analytics / Activity, plus a disabled “Feed · Soon” | Removed |

### Fixes applied to the design

1. **Count:** the badge uses totals instead of the rows loaded on the page.
2. **Day headings:** items are grouped by calendar day, not by exact time.
3. **Overdue colour:** overdue items use the danger colours; amber is kept for “due” only.
4. **Highlighted figure:** the purple Open pipeline value card is plain. Only Reminders due is tinted.
5. **Currencies:** several currencies are stacked, one per line.
6. **Recent table:** cells no longer wrap.
7. **Grid:** one shared grid, so the right column lines up and activity is capped.
8. **Missing cases:** reminders not linked to a lead, onboarding and approvals, and an empty state for each filter.

### Accessibility fix found during the change

Vue's whitespace handling removed the leading space inside hidden link text, so names read “OpenHarbor Hotel” and “Viewopen leads”. The Open link and the figure icon links now use `aria-label`, and a unit test checks “View open leads”. The recent-table link builds its hidden text with a template string.

## Verification

Run 2026-11-29 on `ui/home-redesign`.

| Command | Result |
| --- | --- |
| `npm run format:check:changed` | pass (4 files) |
| `npm run typecheck` | pass |
| `npm test` | 49 files, 289 tests pass (`Home.test.ts`: 8 tests, rewritten for grouping, totals badge, filters, stacked currencies, activity limit, focus after dismiss) |
| `npm run build` | pass |
| `COMPOSE_PROJECT_NAME=weavdash npm run test:browser -- portal-home.spec.ts --project=desktop --project=mobile` (app image rebuilt from the branch) | 6 passed. Covers grouping, the Open link, filters, no tabs, activity, axe, touch targets, and no horizontal scroll at 390, 1024, 1440 and 1920px |
| `npx playwright test portal-header appearance enablement incentives campaigns accessibility --project=desktop --project=mobile` | 18 passed (specs that open Home) |

The Playwright JSON reporter could not write `src/test-results/results.json` (file permission in the working tree). The list reporter shows every test passing.

### Visual findings

Captured with a temporary seeded workspace: four leads with overdue next actions, linked reminders, one reminder without a lead, and USD and PHP values. The captures were inspected in a temporary directory and deleted.

- **1440×900:** the five figures are on one row. Needs attention shows day headings with “15 days overdue”, “8 days overdue” and “2 days overdue”. A lead's reminder and next action sit on one row with one Open link. The right column holds the prompt and then Leads by stage; Recently updated and Recent activity line up on the same grid row. Values and dates in the table stay on one line.
- **1024×900:** one column. The figures wrap three and two; the stage list and the table fit without scrolling.
- **390×844:** one column, two figures per row. The filter chips sit on their own line and Open moves under the chips. The table scrolls inside its border. Two defects were found and fixed:
  - Stacked currencies wrapped (“PHP / 40,000.00”). They now use a smaller size and stay on one line.
  - Activity day headings lost their top spacing, because `.wd-home h3` overrode them.

### Unverified

- **Visual checks:** only Chromium was checked. WebKit runs in CI.
- **Assistive technology:** no screen-reader pass beyond axe and the accessible names covered by tests.
- **Professional and Brand Home:** covered by the journeys and axe, but not inspected by eye.
- **Staging:** not deployed.

## Follow-up: greeting on Home, sign-in lands on Home (D47)

Branch `ui/home-greeting`, based on `738eedb`. Local stack only; not deployed.

| Area | Before | After |
| --- | --- | --- |
| Home heading | Workspace name above “Home” | Local date above “Good morning / afternoon / evening, <first name>” (just the greeting when the account has no name). The page title stays “Home”. |
| My leads heading | Date and greeting | “My leads”, matching the navigation label. The reference fixture is unchanged. |
| After sign-in | `/partner/leads`, `/professional` or `/brand` | `/partner/home`, `/professional/home` or `/brand/home` |

The date and greeting logic moved into a shared composable, `composables/useGreeting.ts`. It ticks every minute and stops on unmount; My leads (for its fixture) and Home both use it.

Updated expectations:
- **Backend:** `PortalTest`, `BrandApprovalTest` and `ProfessionalHubTest` assert the new destinations.
- **Browser:** `portal-home`, `professional`, `professional-ui`, `appearance` and `brand-lead-visibility` expect Home after sign-in, then open the page they test.
- **Unit:** the greeting tests moved from `PartnershipPaused.test.ts` to `Home.test.ts`.

### Follow-up verification

Run 2026-11-29 on `ui/home-greeting`, with the app and acceptance images rebuilt from the branch.

| Command | Result |
| --- | --- |
| `npm run format:check:changed`, `npm run typecheck`, `npm run build` | pass |
| `npm test` | 49 files, 291 tests pass |
| `vendor/bin/pint` (changed PHP) | pass |
| `phpunit -c phpunit.acceptance.xml --filter 'BrandApprovalTest\|ProfessionalHubTest\|HomeVisibilityTest\|JoinLinkTest\|OwnerMfaTest\|BrandLeadVisibilityTest'` | 54 tests, 1,735 assertions pass (real PostgreSQL RLS) |
| `phpunit --filter PortalEntryTest` | 2 tests pass |
| `npx playwright test portal-home professional professional-ui appearance brand-lead-visibility portals portal-header join-links --project=desktop --project=mobile` | 36 passed, 2 failed (see below) |

**Redirect fix found during the change:** ending a partnership or revoking an invitation also redirected through `/portal/enter`, so it would have landed on Home. The first browser run caught this in `portals`, `brand-lead-visibility` and `professional-ui`. `revoke()` now returns to the active workspace's own page (`/brand`, `/professional` or `/partner/leads`), as before, and those journeys pass.

**Failures not caused by this change:** `join-links.spec.ts:85`, desktop and mobile, expects a roster row named “Joining Partner Active partnership”. Since D46 (#121), roster rows no longer say “Active partnership”, so this expectation was already out of date. This change does not touch the roster.

**Visual check:** the Home and My leads headers were captured at 1440px and 390px, inspected and deleted.
- Home shows the date above “Good evening, <name>”, with “Workspace overview · Updated …” and Refresh to the right on desktop and below on phones.
- My leads shows “My leads” with its subtitle and actions.

**Not verified:**
- `tests/Integration/PortalTest.php` (including the changed Brand destination assertion). Four of its tests need the test-only `test_approved_brand` helper from `rls-fixtures.sql`, which is not installed in the local database. The README says it must only exist in a disposable database, so it was not installed.
- WebKit.
- Staging.
