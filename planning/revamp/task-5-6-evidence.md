# Task 5.6 evidence: lead page, adding, editing and moving a lead

Date: 2026-12-27. Branch `revamp/5-6-lead-record`, cut from `2b0bb8a0`. Rules: [C5 and C8](architecture.md#c5-data-fetching), [C6 and C7](api-and-security.md#c6-laravel-integration). Look: the approved prototype.

## Scope

In `apps/prm` only. No dependency was added, and Laravel, Vue, contracts and CI are unchanged.

| Place in `apps/prm/src` | Content |
|---|---|
| `features/leads/api/writes.ts` | Add, change and move a lead. After a success, a conflict or an unclear result the lead is loaded again; nothing is ever sent twice by itself |
| `features/leads/screens/lead-record.tsx`, `new-lead.tsx` | The two addresses, with loading, failed, offline, not-found and read-only states |
| `features/leads/record/` | Lead page, stage menu, next action, history, form, amounts, merge after a conflict |
| `components/unsaved-changes/` | `useUnsavedChanges`: asks before another page or workspace, Back, closing a layer and closing the tab |

## Rules as built

- **Stage:** no confirmation, as in Vue. The message says what the move means and offers "Move back".
- **Next action:** the route for it (`/snooze`) is not open, so `PATCH` sends the lead unchanged with another date. The history therefore says "Details updated". Times are typed in the browser's time zone and sent in UTC, as in Vue. An untouched time is sent as it came.
- **Money:** text and BigInt only. After a conflict, amount and currency are kept or replaced together.
- **Conflict:** the form holds the version it was opened with, also when the page behind it loads a newer one. It names what changed, keeps what was typed, and shows the saved value at fields that both changed.
- **Unclear result:** the lead is loaded again. For a new lead, the page looks for the same name and lists what it finds.
- **Name taken:** when the name field is left while adding, the page looks for the same name once and says with a link that it exists. It stops nothing, and a failed check says nothing.
- **Leaving during a save:** the question says "Leave page", because the save cannot be taken back. It closes when the save ends, and the person stays on the page.
- **Role changed meanwhile:** an open form stays with what was typed, says that it is read-only and cannot be saved.
- **Not found:** missing, foreign and malformed IDs give the same page. A malformed one sends no request.

## Commands and results

Node 24.18.0 and pnpm 11.29.1.

| Check | Result |
|---|---|
| `pnpm check:links`, `check:contracts`, `check:workspace`, `format:check`, secret scan | Pass |
| `pnpm typecheck`, `lint`, `test`, `build`, each with `--force` | Pass. The app has 175 unit tests |
| `pnpm --filter @weavdash/prm test:browser`, before the review fixes | 176 passed with `--workers=3`. The run before, with 4 workers while two other checkouts were testing, had 1 failure of 176: in WebKit on a phone, the page was not there after 5 s. The same tests then passed 24 times in a row. The cause is not proven; a busy machine is likely |
| `lead-record.spec.ts` and `lead-form.spec.ts` after the review fixes, one project at a time with 2 workers | Pass: 208, 52 in each of the four projects |

The full browser suite was not run again after the review fixes. The browser tests cover Chromium and WebKit, desktop and phone, with keyboard use and axe checks.

**Size:** opening a lead loads about 227 kB of compressed JavaScript, of which 14.5 kB belong to that page only. The proposed budget is 200 KB for the first signed-in load. Task 5.8 measures it.

## Planted faults

Each was put in alone, made at least one test fail, and was removed again.

| Fault | Failing tests |
|---|---|
| No lock against a second submit | 3 |
| The form takes a newer version silently | 1 |
| The lead is not loaded again after a write | 9 |
| A late answer is shown after the workspace was opened anew | 1 |
| An ended session still asks about unsaved changes | 1 |
| No question before leaving | 3 |
| A failed write is sent again by itself | 12 |
| A viewer gets the actions | 2 |
| Local time sent as UTC | 1 |
| Money through a JavaScript number | 2 |
| An amount takes the currency of someone else | 1 |
| The error for the value is not placed at its field | 1 |

One more was **not** found: unlocking the form after a successful save. For a new lead the form also waits for the next page, which locks it by itself. For an edit the lock only matters while the sheet closes.

The tests were written together with the code and not strictly before it.

## UI review

Nine findings, all confirmed in the code and fixed. For the first six, tests with held answers failed before the change.

| Finding | Now |
|---|---|
| M1: the button of the next action lost the focus during a save | Keeps it, and opens nothing |
| M2: the focus was lost when the first date was set or someone else cleared it | Goes to "What comes next" |
| M3: a press during a save opened the stage menu afterwards | Opens nothing |
| L1: "Discard changes" during a save | See "Leaving during a save" |
| L2: the sheet vanished when the role changed | Stays, as do the dialog of the next action and the form for a new lead |
| L3: the error of the amount stayed after another currency | The amount is checked again after a first submit |
| L4: too many digits had the wrong text | "Use 16 digits or fewer before the decimal point." |
| L5: a button and a live region inside an alert | They stand below it |
| L6: no word about a name that exists | See "Name taken" |

The note of `ConfirmDialog` in `packages/ui` said not to use it for leaving a page. That held for the prototype, where drafts wait. Here the typed text is lost for good, so the note now names this case. `packages/ui/README.md` still has the old sentence.

## Visual check

Lead page, edit sheet with a conflict, and adding with an unclear result, at 1440x900, 1024 and 390 px, with temporary images that are deleted. After the review fixes, these were looked at again: the hint for a taken name (390 px), the unclear result (1440 px) and the read-only sheet (both). Nothing overlaps or scrolls sideways, also with very long texts. The pages have no outer margin until the shell of task 5.4 is there.

## Choices to confirm

- Adding was built as a page with all fields. That was wrong: the review at gate G2 had decided for the dialog of the prototype. [Task 5.10](task-5-10-evidence.md) replaced the page with that dialog.
- Editing is a sheet without an address of its own.
- A new lead starts with PHP, as in Vue. Since task 5.10 it starts with the currency of the latest lead that has a value, as in the prototype, and with PHP only if there is none.
- Whether a person may add a lead comes from `canWrite` of `GET /pipeline`, which loads the first page of the list for it.

## Left to task 5.4

- When the session reports another role, the workspace is mounted anew and typed text is lost. The fix above only covers a role that a lead answer reports.

## Not verified

- A running Laravel with PostgreSQL: the browser tests use its recorded answers.
- That a write refreshes an open lead list. The list of task 5.5 is not here yet.
- A switch of workspace with the real switcher. The tests use the history of the browser, and a change of role for late answers.
- Firefox, physical devices, screen readers and hosted CI.

## Found by CI on the first run of the pull request (2026-12-27)

- **A person who had left was taken to the new lead.** The address changes at once, but the old page stays until the code of the next one has loaded. A save that ended in between still counted the form as open. In the edit form, the message about a failed save then went to the page that was about to go. Both forms now decide by the address (`record/use-is-here.ts`). Two tests hold the code of the list page back; the one for adding failed on the old code in the same way as in CI.
- **A test pressed the menu button while the last menu was still fading out.** That menu takes the press as one outside and closes again. The test now waits until the menu is gone. A person would have to press again within about a tenth of a second, so the app is unchanged.
- Both fixed tests and the new ones passed 80 of 80 runs in the four browser projects.
