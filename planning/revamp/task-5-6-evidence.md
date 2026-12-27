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
- **Not found:** missing, foreign and malformed IDs give the same page. A malformed one sends no request.

## Commands and results

Node 24.18.0 and pnpm 11.29.1.

| Check | Result |
|---|---|
| `pnpm check:links`, `check:contracts`, `check:workspace`, `format:check`, secret scan | Pass |
| `pnpm typecheck`, `lint`, `test`, `build`, each with `--force` | Pass. The app has 174 unit tests |
| `pnpm --filter @weavdash/prm test:browser` | 176 passed with `--workers=3`. The run before, with 4 workers while two other checkouts were testing, had 1 failure of 176: in WebKit on a phone, the page was not there after 5 s. The same tests then passed 24 times in a row. The cause is not proven; a busy machine is likely |

The browser tests cover Chromium and WebKit, desktop and phone, with keyboard use and axe checks.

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

## Visual check

Lead page, edit sheet with a conflict, and adding with an unclear result, at 1440x900, 1024 and 390 px, with temporary images that are deleted. Nothing overlaps or scrolls sideways, also with very long texts. The pages have no outer margin until the shell of task 5.4 is there.

## Choices to confirm

- Adding is a page with all fields, because it has its own address. The prototype showed a dialog with folded details.
- Editing is a sheet without an address of its own.
- A new lead starts with PHP, as in Vue.
- Whether a person may add a lead comes from `canWrite` of `GET /pipeline`, which loads the first page of the list for it.
- "Discard changes" uses the shared confirmation dialog, whose own note says not to use it for leaving a page. Vue asks the same way.

## Not verified

- A running Laravel with PostgreSQL: the browser tests use its recorded answers.
- That a write refreshes an open lead list. The list of task 5.5 is not here yet.
- A switch of workspace with the real switcher. The tests use the history of the browser, and a change of role for late answers.
- Firefox, physical devices, screen readers and hosted CI.
