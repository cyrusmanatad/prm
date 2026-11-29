# UI review wave 2 evidence

Scope: two approved items from the 2026-11-27/29 UI/UX review (proposal IDs UXR-07 and UXR-12; **Confirmed** by the user on 2026-11-29 with the proposed option). Branch `ui/uxr-wave-2`, based on `ff8abb3` and independent of wave 1 (cyrusmanatad/prm#118). Local stack only; not deployed.

## Changes

| ID | Change | Files |
| --- | --- | --- |
| UXR-07 | On My leads, each Brand in “From your brand partners” has an “Actions for <Brand>” menu with Manage sharing and End partnership…. The plain “End partnership” text button is gone. The existing confirmation still names the Brand and the consequence, with Cancel focused. Owners and admins see End partnership; others see only Manage sharing. | `features/portals/PartnerDashboard.vue` (reuses `RowActionMenu`, `ConfirmationDialog`) |
| UXR-12 | Below 600px: the date, subtitle, summary tiles and next-best-actions card give way to one summary line (“Open pipeline: …”, plus Rewards when any have been delivered). The stage chips become a “Filter by stage” select with counts (same filter and URL), and the board becomes a list of two-line lead rows (name and value; stage, “Action due” or next date). The header buttons are now 44px tall. The board and chips are unchanged at 600px and wider. | `features/pipeline/PipelineBoard.vue`, `features/portals/PartnerDashboard.vue` |

The same `PartnerDashboard` and `PipelineBoard` serve Professional client leads, so the phone layout applies there too.

### Deviations and notes

- UXR-07 proposed a relationships strip from UXR-01, which was not approved. The menu sits on each Brand row in the existing panel.
- UXR-12 depended on UXR-02 (not approved). On desktop the “Unavailable” tiles remain; on phones they are replaced by the summary line.
- On phones, “View contacts and due reminders” is no longer on My leads. The board's “Due next actions” filter and the Contacts and reminders sidebar entry remain. **Assumption / Open:** whether phones need that link back.
- No drag on phones; the stage changes in the lead drawer, as on touch before.
- The disabled Autopilot switches are 46×28 on phones (below 44px). They are unchanged here; UXR-03 (not approved) would remove them.

## Verification

Run 2026-11-29 on `ui/uxr-wave-2` (working tree based on `ff8abb3`), local Docker stack rebuilt from the branch (`docker compose --env-file src/.env build app worker scheduler`).

| Command (from `src/`) | Result |
| --- | --- |
| `npm run format:check:changed` | 10 changed frontend files pass |
| `npm run typecheck` | pass |
| `npm test` | 48 files, 279 tests pass (`PipelineBoard.test.ts`: phone Stage select options and a new phone list test) |
| `npm run build` | pass |
| `npm run test:browser -- pipeline-phone pipeline pipeline-filtering pipeline-drag partner-navigation portals professional-ui ui-refinement accessibility portal-home --project=desktop --project=mobile` | 42 tests; every test passed in its latest run (see below) |

The first full run had 6 failures, the second 3, all in this change's own expectations: the first lead at 728px, the stage select named like the drawer's Stage field, Professional checks expecting the phone-hidden card, and page-wide touch targets that included the pre-existing Autopilot switches. Fixes: date and subtitle hidden on phones, the select renamed “Filter by stage”, specs updated, the touch check scoped to exclude the unchanged switches, and the header buttons set to 44px. The third run (`pipeline-phone`, `professional-ui`, `portals`, `partner-navigation`, `ui-refinement` on both projects) passed 20/20. `pipeline`, `pipeline-filtering`, `pipeline-drag`, `accessibility` and `portal-home` passed in the second run and were not rerun after the last change (44px header buttons).

Spec changes:

- **New `pipeline-phone.spec.ts`:**
  - At 390px the first lead row ends within 700px.
  - The board, chips and tiles are hidden, and the summary line is shown.
  - The Stage select filters through the URL.
  - There is no horizontal scroll at 390 or 320px, and new controls are at least 44px.
  - axe reports no violations, and a row opens the drawer.
- **Mobile project at 768px:** `pipeline-drag` and `pipeline-filtering` are about the kanban board, so they now run the mobile project at 768px (touch emulation kept) through a new `boardViewport` helper.
- **`partner-navigation`:** counts the visible lead buttons in either layout.
- **`portals` and `professional-ui`:** End partnership through the Brand's actions menu, with Cancel focused and focus returned to the menu button on Escape.

### Visual findings

Captures at 1440×900, 390×844 and 320px were inspected in a temporary directory and deleted.

- **Phone:** the greeting, two 44px buttons, “Open pipeline: PHP 4,500.00”, then the pipeline card with “Filter by stage · All (3)”, search, Due next actions and the lead rows. There is no sideways scroll.
- **Desktop:** unchanged apart from the Brand row's “⋯” button in the dark panel.

### Unverified

- WebKit/Safari and real assistive technology.
- Professional client leads were checked only through `professional-ui.spec.ts`.
- The phone list shows the current page of 25 leads with the existing Next 25 leads control, as the board did.
