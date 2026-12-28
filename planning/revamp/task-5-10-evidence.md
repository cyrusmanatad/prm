# Task 5.10 evidence: adding a lead in a dialog

Date: 2026-12-28. Branch `revamp/5-add-dialog`, cut from `3d9621c5`. The approved prototype (`apps/prototype/src/screens/leads/form.tsx`) is the contract. The review at gate G2 had decided for its dialog, and task 5.6 built a page instead.

Only `apps/prm` changed, and one line in `packages/ui`. No dependency was added; Laravel, Vue, contracts and CI are unchanged.

## As built

- **Ways to it:** "Add a lead" in the list and in the empty list, the create menu and the command menu open the dialog over the page that is open, also over a lead. The links keep their address, so another tab still works.
- **Old links:** `/w/<id>/leads/new` becomes the address of the list, with the dialog over it. A viewer gets the list with its note.
- **The page behind** keeps its scroll position, filters and data. The focus goes back to the control that opened the dialog. If that is gone, it goes to the title of the page.
- **Folded fields** open by themselves when one of them has an error, from the form or from Laravel.
- **Draft:** Escape, a press outside, Close and another page keep what was typed, without a question. Cancel and adding throw it away. It lives in the memory of `CreateDialogHost`, which is keyed by the visit: another workspace, another person and every new start of the session end it.
- **During a save** nothing closes the dialog. Leaving the page still asks, and the result comes as a message. A save that failed or stayed unclear after that waits for the next time, and says that it is unclear. While it runs, nothing is offered that could add the lead twice.
- **Changed role:** the dialog stands beside the screens. The page behind is drawn anew for the new role and shows nothing of the old one. The form stays, locked until Laravel has said what the new role may do. The form no longer needs `useKeepForm`, which now only serves the lead page.
- **Who may add** comes from a list that was already read for this role, or from `GET /pipeline`. The answer is a query of its own under the keys of the workspace.
- **An edit form with changes under the dialog** (the command menu opens over it) is kept, and asked about before the new lead opens.
- **Loading:** the form loads on demand. Until then the dialog shows rows, and after a failure "Reload page". An error in the form leaves the page behind alone.

## Found on the way: a script that failed once

WebKit keeps a failed `modulepreload` and uses it again, even after a reload, so a screen whose script failed once did not come back. That concerned every page that loads on demand. A real 503 and a server that then answered showed it; without the preload links the page came back. `vite.config.ts` now writes these links only for the first page. A page on demand therefore asks for its shared scripts one step later.

## Differences from the prototype

| Prototype | Here | Reason |
|---|---|---|
| Limit of the plan, with a link | Left out | No data for it in this app yet. Laravel's refusal is shown in the form |
| "Share with a connected Brand" | Left out | No data for it in this app yet |
| "There is already a lead with this name" while typing | After the name field is left | It is a search in Laravel, not in memory. A press on a button of the dialog does not count as leaving, because the hint would move the button away |
| Next action: "The day this comes up on Home again." | "When it comes up again, in your local time." | There is no Home yet |
| Currency: of the latest lead with a value, else EUR | The same, from the list that was read last, else PHP | PHP is the default in Vue. Over a lead that was opened directly, no list may be known yet |
| Escape and Close also work while it is adding | They wait for the end of the save | An answer can take 20 seconds here, and may be a refusal |
| Leaving never asks | It asks when leaving the workspace or closing the tab with text in the open dialog, and when leaving the page during a save | The draft ends with the visit |
| - | "You cannot add leads", offline, the check of the role, unclear result, loading and failed form | States that only a real server has |

A draft in a **closed** dialog is lost without a question when the person leaves the workspace or closes the tab. The prototype has no such case.

## Tests

The tests of the page moved to the dialog. Two had to change their meaning:

- "Asks before typed text is lost" inside the workspace became "waits for the next time", because the text is no longer lost there. The question for leaving the workspace and for closing the tab is still tested.
- After a new lead, the list behind the dialog is read at once, because it is shown. If the lead opens before the answer, the read is broken off and comes again with the list.

New: `e2e/add-dialog.spec.ts`, and "behind the dialog that adds a lead" in `e2e/role-change.spec.ts`. They cover heights down to 256 px and widths down to 320 px, which stand for a phone with an open keyboard and for 200% zoom. No real phone was used.

**Planted faults:** 13 were tried one at a time, and 12 were caught: a draft that outlives the visit, Cancel that keeps it, a draft offered during a save, details that stay folded, closing during a save, no question during a save, a question inside the workspace, lost focus, saving before Laravel said who may, a hint that moves the button, a page that scrolls to the top, and a forgotten unclear result. The one not caught, a dialog that stays over another page, has two guards. Without both it is caught.

## Commands and results

Node 24.18.0 and pnpm 11.29.1, on the final code.

| Check | Result |
|---|---|
| `pnpm format:check`, `check:links`, `check:workspace`, `check:contracts`, `typecheck`, `lint`, `test`, `build`, secret scan | Pass. The app has 261 unit tests |
| `test:browser`, each project once, one after another with 2 workers | Pass: 294 in each of desktop, phone, webkit-desktop and webkit-phone |

An earlier desktop run had one failure of 294, in "another workspace opened during a move" (`lead-move.spec.ts`), while other checkouts were testing. It then passed 8 times in a row and in the final run. A busy machine is likely, but not proven. A WebKit run at a load of 78 was stopped and is not counted.

**Size** (gzip): the scripts of the first page went from 196,857 to 197,834 bytes, of a proposed 200 kB. The dialog loads another 3.0 kB, and 20.9 kB that it shares with the edit form.

**Looked at** beside the prototype, with temporary images that are deleted: 1440x900 and 390x844 folded and open, and the app alone at 320x640. Apart from the table above they match.

## Not proved

- The live journeys in `apps/prm/live` that add a lead were adapted, but **not run**: another task had the only Laravel stack. Signing out with an open form is no longer in them, because the dialog covers that button.
- A real phone and a real Safari.
- Together with the board of `revamp/5-lead-board`, which was built at the same time.
