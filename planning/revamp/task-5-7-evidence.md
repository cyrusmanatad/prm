# Task 5.7 evidence: stage change from the list, cache and invalidation

Date: 2026-12-27. Branch `revamp/5-7-stage-from-list`, cut from `16dbda99`. Rules: [C5](architecture.md#c5-data-fetching), [C6 and C7](api-and-security.md#c6-laravel-integration). Look: the approved prototype.

## Scope

In `apps/prm` only. No dependency was added, and Laravel, Vue, contracts and CI are unchanged. Not in this slice: board, drag, bulk actions, deleting a lead.

| Place in `apps/prm/src/features/leads` | Content |
|---|---|
| `move/` | What the list and the lead page share: the stage menu, moving a lead, the messages and the texts for problems. Taken out of `record/` |
| `api/moves.ts` | The moves that are running, and reading a list only between them |
| `api/known-lead.ts` | A list with what is known about one of its leads: row, counts and totals |
| `api/writes.ts` | What each write reads again |
| `list/use-row-focus.ts` | Where the focus goes when its row or its menu leaves |

`DataTable` has a place for a menu at the end of a row, as in the prototype.

## Which queries a write touches

| Write | The lead | Lists of leads | "Access" query of the add page | Anything else |
|---|---|---|---|---|
| Add | Nothing. The page of the new lead reads it | All marked as old | No | No |
| Edit | Read once | All get the new facts and are marked as old | No | No |
| Move, from the list or the lead page | Read once | The same | No | No |
| Next action | Read once | The same | No | No |

- **Marked as old** means: the list on the screen is read once at once, every other one once when it is shown next.
- **"Lists"** includes the check for leads with the same name on the add page.
- **After a conflict, a lead that is gone or an unclear result:** the same as after a success. **After "no access":** the lead and the lists are marked as old, because their answers say who may write. **After any other refusal, or offline:** nothing.
- **Another workspace:** never. Its keys differ, and a write from an earlier visit changes nothing.

## How a move works

A running move is not in the cache. The screens put it on top of what Laravel said last, in the row and in the numbers. When it is refused it is simply no longer there, so the row is exactly what it was, also with several moves or lists. After a success the lead as Laravel has it goes into every loaded list, then the move ends. A version decides: a list that already has a newer one stays as it is.

| Situation | Result |
|---|---|
| Refused, rate limit, expired page | Back at once, with the reason. Nothing is read again |
| Conflict | The row shows the latest version. "Move to …" sends it again only if the person wants |
| Unclear answer | Never sent again. The lead is loaded, the row shows it, and the message says what its stage is now |
| Offline | Back at once, nothing is sent, also not later |
| Lead gone | Said. The row leaves with the next answer, and the focus goes to the next row |
| Role may not write | Said. The menus leave, and the focus goes to the name of the lead. If the session has the new role too, the workspace opens anew with the note for viewers and without the message |
| Workspace switched | The switch waits for the answer. Nothing is told or changed in the other workspace |
| List of one stage | The row leaves at once, so rows and numbers agree. The focus goes to the next row, or to the title. The message adds "It is no longer shown under Pitched." |
| Order by last activity | The row keeps its place until Laravel's answer gives it another one. The focus goes with it |
| "Show more" is running | The page still comes, read again after the move |
| Update is running | An answer from before the move is never shown |
| Second move of the same lead | The button is busy until the first one has ended |
| Two leads, one refused | Only that one goes back. Its reason stays, and the success of the other is added to the same message |
| Open menu during an update | Stays open with the new stage and sends the new version. If the lead is gone, the focus goes to the next row |
| Lead opened, or Back pressed, while it moves | The new stage is shown there too |

**Why lists wait for a move:** the numbers come with the last page. If that page is read while a move is being saved, it can already count the move although the row on an earlier page does not have it. The move would then count twice.

## Choices

- The lead page shows the new stage at once too. Otherwise a lead opened from the list would show the old one for a moment.
- The undo of an earlier move goes away when another change starts.
- A message about a failure is not replaced by the result of an action that ran at the same time.
- "Saving…" stands beside the summary, because a row that has left the list cannot show it.

## Commands and results

Node 24.18.0 and pnpm 11.29.1.

| Check | Result |
|---|---|
| `pnpm format:check`, `check:links`, `check:workspace`, `check:contracts`, secret scan | Pass |
| `pnpm typecheck`, `lint`, `test`, `build`, each with `--force` | Pass. The app has 246 unit tests, 3 of them new |
| `lead-move.spec.ts` (new), one project at a time with 2 workers | 36 tests in each project. Desktop, phone and WebKit desktop passed. WebKit phone had 1 failure, see below, and passed after the change to that test |
| `lead-list`, `lead-record`, `lead-form`, the same way | Pass: 37, 17 and 37 in each of the four projects |
| All other specs, the same way | Pass: 63 in each of the four projects |

**The one failure:** when an update moves a row whose menu is open, WebKit on a phone reports "ResizeObserver loop completed with undelivered notifications". It came in 12 of 12 repeats, and in none of 5 when the row kept its place. The menu follows its button and takes the new room, and the browser measures it once more in the next frame. Everything the test looks at was right, so this one test now allows exactly this text.

**Size:** the first load (`index.html` with its scripts, gzip -9) was 197.6 kB and is 196.5 kB. The build divides shared parts differently now. The code of this task is in the files of the lead pages, which load later. The list is 19.9 kB (before 19.3), the lead page 8.6 kB (8.3), and both share 1.1 kB for moving.

## Planted faults

Each was put in alone, made at least one test fail, and was removed again. Numbers are failing tests of `lead-move.spec.ts` in desktop Chromium.

| Fault | Failing tests |
|---|---|
| No rollback | 5 |
| No invalidation | 17 |
| Everything about leads invalidated | 5 |
| A move is sent twice | 26 |
| The list of another stage keeps the lead | 3 |
| Other loaded lists keep the old row | 7 |
| Counts and totals do not change with the row | 12 |
| An old version replaces a newer one | 1 unit test |
| Lists do not wait for a move | 1 |
| A page read while a move began is used | 1 |
| "Show more" is forgotten after a move | 2 |
| The focus is lost with the row | 5 |
| A success replaces the reason of a failure | 1 |
| The result is told in another workspace | 1 |
| A viewer gets the menu | 3 |
| The lead page shows the old stage during a move | 2 |

The fault "a page read while a move began is used" was not caught at first; a test was added for it.

The browser tests of the moves were written before the code, except the one for a page read while a move began. Those for going back to the list failed on the old code. Those for edits, next actions, moves and new leads on their own pages passed on it: the requests were already right there.

## Changed tests of others

- `lead-record.spec.ts` waits for the message before it looks at the requests, because the stage now changes before the answer.

## Visual check

The open menu at 1440x900 and 390 px, a running move at 1024 px and the result at 390 px, in Chromium, with temporary images that are deleted. Nothing overlaps or is cut off.

## Not verified

- A running Laravel with PostgreSQL: the tests use its recorded answers.
- Physical devices, screen readers and hosted CI.
- When the session finds another role, the workspace opens anew. The focus then starts at the top of the page, and the message about the move goes. That is how the frame treats every such change.
