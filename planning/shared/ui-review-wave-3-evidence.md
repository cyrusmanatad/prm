# UI review wave 3 evidence

Scope: approved review item UXR-11 (Home “Needs attention”) from the 2026-11-27/29 UI/UX review, **Confirmed** by the user on 2026-11-29 with the proposed option. Branch `ui/uxr-wave-3`, based on `ff8abb3` and independent of waves 1 and 2 (cyrusmanatad/prm#118, #119). Local stack only; not deployed.

## Changes

Partner and Professional Home replace “Your tasks” (chips, plus a count of due leads) with **Needs attention**: one row per item, each opening its record.

| Row | Opens | Notes |
| --- | --- | --- |
| Overdue next action, by lead name (up to 5) | `…/leads?entry=<id>` (lead drawer) | “Overdue, due <date>” in text; the same rule as the board's Due next actions filter (due now or earlier) |
| Reminder due within a day | `…/contacts?entry=<id>` when it has a lead, otherwise `…/contacts?state=due` | “Overdue reminder, due …” or “Reminder due …” |
| Submitted onboarding to review | `…/onboarding?request=<id>` | unchanged |
| Follow-up drafts waiting for approval | `/automation` or `/professional/automation` | new; count of drafts in `draft` state |

- Overdue rows come first, oldest first, then upcoming reminders, onboarding and approvals.
- “View all due reminders (n)” and a new “View all leads with a next action due (n)” link appear when more exist.
- The empty state reads “Nothing needs attention…” and links to My leads or Client leads.
- Brand Home keeps “Your tasks” unchanged.
- The overview grid is stacked so the “Recently updated leads” table has the full width; dates in it no longer wrap. At 1440px and 1024px all four columns fit. On phones the table scrolls inside its own region, as before.

### Server

- `PortalHome::creator()` adds `tasks.dueLeads` (id, name, next_action_due; oldest first; limit 5) and `tasks.approvals`. `leadsDue` is unchanged.
- `ProfessionalHub::upNext()` adds `entry_id` to each reminder.
- All queries run in the request's tenant context and read only tables the Leads and Automation pages already read. Nothing new is exposed across workspaces; the acceptance test still asserts that a foreign workspace's data is absent.

Files: `app/Services/PortalHome.php`, `app/Services/ProfessionalHub.php`, `resources/js/features/home/HomeView.vue`, `features/home/types.ts`, `resources/css/home.css`.

### Deviations and notes

- “Due today” in the proposal is implemented as “due now or earlier” for leads (matching the board filter) and “within 24 hours” for reminders (the existing up-next rule). The server does not know the viewer's calendar day.
- Brand Home is unchanged; the proposal targeted Partner Home and noted Brand as a pattern only.

## Verification

Run 2026-11-29 on `ui/uxr-wave-3` (working tree based on `ff8abb3`), with the app and acceptance images rebuilt from the branch.

| Command | Result |
| --- | --- |
| `docker compose --env-file src/.env run --rm -T acceptance vendor/bin/phpunit -c phpunit.acceptance.xml --filter 'HomeVisibilityTest\|ProfessionalHubTest'` | 18 tests, 373 assertions pass (real PostgreSQL RLS; `HomeVisibilityTest` now asserts `dueLeads`, a reminder's `entry_id` and `approvals`) |
| `vendor/bin/pint` (changed PHP) | pass |
| `npm run format:check:changed`, `npm run typecheck`, `npm run build` | pass |
| `npm test` | 280 tests pass (`Home.test.ts`: order, links, approvals, view-all and empty state) |
| `npm run test:browser -- portal-home professional-ui accessibility partner-navigation crm --project=desktop --project=mobile` | 26 passed; after the final grid change, `portal-home` and `accessibility` reran: 10 passed |

`portal-home.spec.ts` now checks the “Needs attention” region, “Overdue reminder” and “Overdue” text, and that the lead row opens that lead's drawer.

### Visual findings

Captures at 1440×900, 1024px and 390×844 with three overdue leads and two reminders were inspected in a temporary directory and deleted.

- **Desktop:** five rows, name on the left and the overdue state in warning colour plus text on the right.
- **Phone:** the name and state wrap onto two lines per row.
- **Recently updated leads:** the table shows Brand, Stage, Value and Next action without clipping at 1440px and 1024px.

### Unverified

- Professional Home was checked through unit tests and `professional-ui.spec.ts`, not a dedicated capture.
- WebKit/Safari and real assistive technology.
