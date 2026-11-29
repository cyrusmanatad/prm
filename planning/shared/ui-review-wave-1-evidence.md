# UI review wave 1 evidence

Scope: four approved items from the 2026-11-27/29 UI/UX review (proposal IDs UXR-05, UXR-06, UXR-14, UXR-15; **Confirmed** by the user on 2026-11-29 with the proposed option for each). Branch `ui/uxr-wave-1`, based on `ff8abb3`. Local stack only; not deployed.

## Changes

| ID | Change | Files |
| --- | --- | --- |
| UXR-05 | Lead drawer and Add lead ask “Discard changes?” before unsaved input is lost: Close, Escape, Cancel, links inside the drawer that leave the lead, and page reload or tab close (browser `beforeunload`). Saves, activity reloads and visits that keep the open lead are not guarded. A clean form closes at once. | `features/pipeline/LeadManager.vue`, `components/ConfirmationDialog.vue`, `composables/useConfirmation.ts` |
| UXR-06 | Drawer Delete moved from beside Close into a “⋯” More menu (“Delete lead…”), which opens the same `Delete permanently` confirmation. Hidden for viewers and for leads with onboarding history, as before. | `LeadManager.vue`, `components/RowActionMenu.vue` |
| UXR-14 | Next action shows the chosen time in words under the field (“Tue 1 Dec, 9:00 AM · in 2 days · your local time”; the year is added outside the current year) through its existing `aria-describedby` hint; the matching shortcut shows as pressed. | `features/pipeline/EntryFields.vue`, `features/pipeline/leadFields.ts` |
| UXR-15 | Incentive form errors are shown after Save draft or Share and withdrawn as soon as each field is fixed; the “Check N fields” count updates and the summary disappears when all are fixed. A field that is wrong again shows its error when the user leaves it. Focus moves to the summary only on a submit, not while typing. | `features/incentives/IncentiveForm.vue` |

### Shared component changes

- `confirmAction(…, { local: true })`: for actions that only change the page (no request expected), the shared `ConfirmationDialog` runs the action and closes instead of waiting for an Inertia request. Cancel stays first and focused; the action label is explicit (“Discard changes”).
- `ConfirmationDialog` no longer tries to return focus to a trigger inside a closed `<dialog>`; it falls back to the page heading as before.
- `RowActionMenu` `inline` prop renders the menu in place instead of in `<body>`, so it works inside the modal lead drawer (top layer).

### Deviations from the proposals

- UXR-05 proposed “Keep editing” as the cancel label. The **Confirmed** confirmation rule in `AGENTS.md` asks for an explicit action label and **Cancel**, so the dialog uses Cancel / Discard changes.
- UXR-05 acceptance included browser Back. Inertia restores history without a cancellable event, so Back is not guarded. In-app links, Close/Escape/Cancel and reload/tab close are guarded. **Assumption / Open:** whether Back needs a guard.
- The unsaved check in the drawer also counts an unsent activity draft.

## Verification

Run 2026-11-29 on `ui/uxr-wave-1` (working tree based on `ff8abb3`), local Docker stack rebuilt from the branch (`docker compose --env-file src/.env build app worker scheduler`).

| Command (from `src/`) | Result |
| --- | --- |
| `npm run format:check:changed` | 12 changed frontend files pass |
| `npm run typecheck` | pass |
| `npm test` | 49 files, 282 tests pass (new: `PipelineDue.test.ts`; `LeadDrawer.test.ts` updated with two guard tests) |
| `npm run build` | pass |
| `npm run test:browser -- pipeline.spec.ts ui-refinement.spec.ts incentives.spec.ts confirmation-errors.spec.ts pipeline-filtering.spec.ts crm.spec.ts accessibility.spec.ts --project=desktop --project=mobile` | 22 passed (5.5 min) |

The first browser run failed in the three changed specs because the app container still served assets baked into its image before the change; it passed after the image rebuild.

Browser journeys now cover: Close and Escape on a dirty drawer open “Discard changes?” with Cancel focused and keep the edit; Cancel returns focus to Close and Escape to the edited field; Delete through the More menu with Cancel focus and focus return to the menu button; the menu button is ≥44px on phones and sits before Close in keyboard order; the next-action wording after reload; the incentive summary count dropping from 4 to 3 as the amount is filled and disappearing once all fields are fixed. axe scans in these specs report no violations.

### Visual findings

Captures at 1440×900 and 390×844 were inspected in a temporary directory and deleted. The drawer header shows title, stage and value with the “⋯” and × buttons; no Delete text beside Close. The incentive form shows no error summary once fields are valid.

### Unverified

- Browser Back from a dirty drawer (not guarded; see deviations).
- `beforeunload` prompt text and behaviour are browser-controlled and were not exercised in Playwright.
- WebKit/Safari and real assistive technology were not run.
- `CampaignDraft.vue` and `PartnerProfile.vue` were not changed; UXR-15 suggested the same error rule there.
