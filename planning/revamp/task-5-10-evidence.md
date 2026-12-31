# Task 5.10 evidence: adding a lead in a dialog

Date: 2026-12-28. Branch `revamp/5-add-dialog`, cut from `3d9621c5`. The approved prototype (`apps/prototype/src/screens/leads/form.tsx`) is the contract. The review at gate G2 had decided for its dialog, and task 5.6 built a page instead.

Only `apps/prm` and the shared dialog in `packages/ui` changed. No dependency was added; Laravel, Vue, contracts and CI are unchanged.

## As built

- **Ways to it:** "Add a lead" in the list and in the empty list, the create menu and the command menu open the dialog over the page that is open, also over a lead. The links keep their address, so another tab still works.
- **Old links:** `/w/<id>/leads/new` becomes the address of the list, with the dialog over it. A viewer gets the list with its note.
- **The page behind** keeps its scroll position, filters and data. The focus goes back to the control that opened the dialog. If that is gone, it goes to the title of the page.
- **Folded fields** open by themselves when one of them has an error, from the form or from Laravel.
- **Draft:** Escape, a press outside, Close and another page keep what was typed, without a question. Cancel and adding throw it away. It lives in the memory of `CreateDialogHost`, which is keyed by the visit: another workspace, another person and every new start of the session end it.
- **During a save** Escape, Close, Cancel and a press outside do nothing, and Close looks disabled. Only another page closes the dialog, after a question. "Add a lead" in the command menu returns to the open dialog. The result then comes as a message.
- **A result that is not clear** stands apart from the typed text, in a list of its own. Every form shows all of them, also one that was already open, until a lead with that name is added or the person presses Cancel. A later refusal, or a lead with another name, does not remove them.
- **A form that was left** writes nothing more, except for the result of its save. Each form writes only to its own draft, so an empty form erases nothing. Cancel throws away only the text of its own form and the warnings it showed. Text of an unclear save that comes back later says "We do not know whether it was added."
- **A save that is still running** is named in a new form when the same name is typed: "Dune Studio is still being added." It warns and does not block.
- **The name** is looked up 250 ms after the last key, and at once for a kept draft. Adding never waits for it. An answer that comes during a press is shown after it, so that the button does not move away.
- **Errors** go away when their field is changed and are looked for again at the next submit, also in the edit form. There, an email without an ending can stay if it was saved like that.
- **Changed role:** the dialog stands beside the screens. The page behind is drawn anew for the new role and shows nothing of the old one. The form stays, locked until Laravel has said what the new role may do. A save that was running is told as unclear, also when it succeeded, because its answer belongs to the old role. Another workspace or another visit learns nothing of it. The form no longer needs `useKeepForm`, which now only serves the lead page.
- **Who may add** comes from a list that was already read for this role, or from `GET /pipeline`. The answer is a query of its own under the keys of the workspace.
- **An edit form with changes under the dialog** (the command menu opens over it) is kept, and asked about before the new lead opens.
- **Loading:** the form loads on demand. Until then the dialog shows rows, and after a failure "Reload page". An error in the form leaves the page behind alone.

## Found on the way: a script that failed once

WebKit keeps a failed `modulepreload` and uses it again, even after a reload, so a screen whose script failed once did not come back. That concerned every page that loads on demand. A real 503 and a server that then answered showed it; without the preload links the page came back. `vite.config.ts` now writes these links only for the first page. A page on demand therefore asks for its shared scripts one step later.

## Differences from the prototype

| Prototype | Here | Reason |
|---|---|---|
| Limit of the plan, a line without a link | Left out | No data for it in this app yet. Laravel's refusal is shown in the form |
| "Share with a connected Brand" | Left out | No data for it in this app yet |
| "There is already a lead with this name" at every key | 250 ms after the last key | It is a search in Laravel, not in memory |
| Next action: "The day this comes up on Home again." | "When it comes up again, in your local time." | There is no Home yet |
| Currency: of the latest lead with a value, else EUR | The same, from the lists that were read in this visit and role, else PHP. Over a lead that was opened directly it can change once, when the first answer comes, but never a chosen one or one beside an amount | PHP is the default in Vue. Not all leads are in memory |
| Order of the currencies: EUR, USD, GBP, PHP and so on | PHP first | The order of Vue |
| An error of the amount stays when the currency changes | It goes away | It is about the last currency |
| Closes at once | Fades out in 120 ms | The shared dialog of this app |
| After a refused save the focus stays | It goes to the notice | A screen reader then reads it |
| The create menu has an entry for each area | One entry | The other areas do not exist yet |
| Escape and Close also work while it is adding | They do nothing until the save has ended | An answer can take 20 seconds here, and may be a refusal |
| Leaving never asks | It asks when leaving the workspace or closing the tab with text in the open dialog, and when leaving the page during a save | The draft ends with the visit |
| - | "You cannot add leads", offline, the check of the role, unclear result, loading and failed form | States that only a real server has |

A draft in a **closed** dialog is lost without a question when the person leaves the workspace or closes the tab. The prototype has no such case.

## Tests

The tests of the page moved to the dialog. Two had to change their meaning:

- "Asks before typed text is lost" inside the workspace became "waits for the next time", because the text is no longer lost there. The question for leaving the workspace and for closing the tab is still tested.
- After a new lead, the list behind the dialog is read at once, because it is shown. If the lead opens before the answer, the read is broken off and comes again with the list.

New: `e2e/add-dialog.spec.ts`, and "behind the dialog that adds a lead" in `e2e/role-change.spec.ts`. They cover heights down to 256 px and widths down to 320 px, which stand for a phone with an open keyboard and for 200% zoom. No real phone was used.

**Planted faults, first round:** 13 were tried one at a time, and 12 were caught: a draft that outlives the visit, Cancel that keeps it, a draft offered during a save, details that stay folded, closing during a save, no question during a save, a question inside the workspace, lost focus, saving before Laravel said who may, a hint that moves the button, a page that scrolls to the top, and a forgotten unclear result. The one not caught, a dialog that stays over another page, has two guards. Without both it is caught.

## After the two reviews

A look at security found no fault of isolation, but unclear results that could get lost. A UI review found nine points. All are built. Each new test was run and seen failing before the change, except three. "Chosen again while it is open" and "Enter does not wait for the check of the name" were proved with a planted fault. "Nothing of it comes to another workspace" is a guard that also held before.

- **Unclear results:** the answer during the fade-out, with a second form open (empty and with text), after Ctrl+K during a save, two results together, and a role change before the answer, for an admin and a viewer. Each counts one POST for each press of the button.
- **UI:** the open dialog chosen again, the hint while typing, an old answer about a name, a press while the hint comes, the currency after a lead was added and over a lead opened directly, a double click at 60, 130 and 200 ms, Close during a save, the email texts, and errors that go away.

**Planted faults, second round:** 13, one at a time, and 12 were caught. The hint for the last name was caught only after its test was made stricter. Not caught then: a result told in another workspace, because the app enters another workspace only after the running save has been answered. The check of the visit is still needed in one case, see the third round.

**Found by the full run:** choosing a currency once did nothing, and the list stayed open. It came again once in 25 runs. The first version of the wait for the end of a press drew the form anew at every press. Now it does not, and the test passed 120 times in a row. That this was the cause is likely, not proven.

## Third round

- **The failure on GitHub** (phone, "editing a lead › cannot be saved until Laravel has said what the new role may do") was the test and not the page. Measured at every frame, also with a processor 8 times slower: when only the role changes, the sheet does not move and its opening motion does not play again. The sheet slides in for 200 ms after "Edit", and the test pressed "Save changes" during that. With the motion stretched to 8 seconds the old test failed with the same message, and the new one passed. The tests now wait until the form has come in, and one of them checks that it stands still when the role changes.
- **The four low points** of the second look at security are built: the name that is still being added, the warning that stays when another name is added, Cancel, and the edit form. Changes that were left while they were being saved are now told as unclear after a change of the role. Each test was seen failing first.
- **The check of the visit** (`useIsSameVisit`) is needed when the workspace changes from partner to professional: it opens at once as a new visit while the save is still running. That is tested for adding and editing. Both tests passed before, and both failed with the check planted away.
- **Planted faults:** 4 more, all caught.
- **Results** (`add-dialog`, `lead-form` and `role-change`, 137 tests): desktop, phone and webkit-phone pass. webkit-desktop had one failure, "a read of the old role that arrives late is never shown", while the board was tested in another checkout. It then passed 15 times. All other checks pass. The full suite follows after the board is merged, so the table below is that of the second round.
- **Size:** the first page is now 198,402 bytes, and the dialog 3.5 kB.

## Together with the board (task 5.9)

Joined on 2026-12-31. The dialog opens over the board as over the table, and an old link opens it over the board.

- **What the board reads:** a wide board is six lists, one for the numbers and one for each column. With a new lead, all six are read at once behind the dialog. Those that the page of the lead breaks off are read again when the board is shown, so each is read once or twice. The table reads one list instead. Added from the page of a lead, each list is read once, when the board is shown.
- **Found and corrected:** "← Leads" from a new lead brought the person to the board without the focus on the new card, because the board first shows what it had. The focus now waits until the lists are read.
- **Tested:** the new card in its column with its number, "← Leads" from the board and from the page of a lead, no drag through the dialog, and the focus back on "Add a lead".
- **Results:** eleven specs, 387 tests, in Chromium desktop and phone: 386 pass in each. The one failure was a test that still took `/leads/new` for a page. It is corrected and passes in both, also with the tests of the dialog over the board. Two unit tests ran out of time while the browser specs ran beside them; alone, all 266 pass. The first page is now 198,981 bytes.
- **On a running Laravel (2026-12-31):** next section.

## On a running Laravel

`live/run.py` with the committed Laravel, PostgreSQL and Redis, on the branch that has the board too. 2026-12-31.

| Journeys | Chromium desktop | WebKit desktop | Chromium phone | WebKit phone |
|---|---|---|---|---|
| Write, conflicts | Pass | Pass | Pass | Pass |
| Access, isolation | Pass | Pass | Pass | Pass |
| Board | Pass | Pass | Pass | Pass |
| List, moves | Pass | Pass | Not run | Not run |

The desktop runs of write, conflicts, access and isolation, and those of write and conflicts in Chromium at phone size, were made before the correction below, which only concerns the narrow board. After it ran again: the board in both browsers at phone size, and the journeys that add from the board in both on the desktop. The journeys with 1500 leads and the drag need a wide screen and are not run on a phone.

Not every first run was clean. Besides the faults below, the first journey of the fresh stack ran out of its time at sign-in, and a WebKit phone run was broken off by slow answers while other checkouts were testing (load 11 to 13). Both passed when they were repeated.

**A fault of the app, corrected:** on a phone the board starts with the first stage that has a lead. After adding, "← Leads" chose it from the numbers read before, so it stayed at Pitched and the new lead was not there. Numbers from before a change of the person no longer decide it. A lead that someone else added meanwhile does not move the page to another stage. Both have a test in `lead-board.spec.ts`; the first one failed before the change. The desktop had no such fault.

After the correction: `lead-board`, `add-dialog` and `role-change` with 134 tests pass in Chromium desktop and phone, and `lead-board` with 54 in WebKit desktop and phone. The first page is 198,982 bytes, one more than before.

**New journeys:**

- Adding from the board and from the page of a lead: one lead in PostgreSQL, in its column, and "← Leads" puts the focus on it.
- The answer to adding is lost on the way: the page finds the lead, and it stands once in PostgreSQL and once on the board. A save that PostgreSQL holds longer than the page waits was covered before.
- The next lead starts with EUR after a lead in EUR.
- The check of the name: twelve keys without a pause make one request. 70 names one after the other make 70 requests (in Chromium in less than a minute), all answered with 200. Laravel has no limit on this address, and the answers name none.

**Faults of the journeys, corrected:** they looked for the header behind the open dialog, which is hidden from assistive technology; they expected the address of the board behind a dialog over the table; "signing out during a slow write" had no earlier page for Back, because the dialog is no step in the history; and one moved a lead before the page knew the new role. A move that runs while the role changes is dropped on purpose, also its message, and the page can then show the old stage until the lead is read again.

## Commands and results

Node 24.18.0 and pnpm 11.29.1, on the code of the second round.

| Check | Result |
|---|---|
| `pnpm format:check`, `check:links`, `check:workspace`, `check:contracts`, `typecheck`, `lint`, `test`, `build`, secret scan | Pass. The app has 262 unit tests |
| `test:browser`, each project once, 2 workers, 316 tests | phone: 316 pass. desktop: 315. webkit-desktop: 314. webkit-phone: 314 |
| `add-dialog`, `lead-form` and `role-change` three times, 396 tests | webkit-phone: 396 pass. webkit-desktop: 395 |

**No full run but that of phone was clean.** Another checkout was testing (load 10 to 18), and the computer was suspended for three hours during the run of webkit-phone. The failures:

- desktop, `lead-list.spec.ts` "shows each lead with its facts": the text is found twice, on the page and in the copy for screen readers, if that copy comes early. This task did not change the test. It then passed 10 times.
- webkit-desktop, "the newest success stands beside the reasons of failures" (`lead-move.spec.ts`) and a time limit in `long-names.spec.ts`. Each then passed 10 times on a quiet machine.
- webkit-phone, two time limits in the specs of the dialog. Both tests passed in the three-fold run.
- webkit-desktop, three-fold run: the script of the form had not loaded after 5 seconds. The test then passed 10 times on a quiet machine.

That the load was the cause is likely, not proven. A WebKit run of the first round at a load of 78 was stopped and is not counted.

**Size** (gzip): the scripts of the first page went from 196,857 bytes before the task to 197,834 in the first round and 198,211 in the second, of a proposed 200 kB. The dialog loads another 3.4 kB, and 20.9 kB that it shares with the edit form.

**Looked at in the first round** beside the prototype, with temporary images that are deleted: 1440x900 and 390x844 folded and open, and the app alone at 320x640. Apart from the table above they match.

## Not proved

- Signing out with the button of the same tab while the form is open: the dialog covers that button.
- A real phone and a real Safari.
- The small changes of look in the second round (Close during a save, the hint while typing) were checked by tests, not by eye.
