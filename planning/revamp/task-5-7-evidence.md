# Task 5.7 evidence: stage change from the list, cache and invalidation

Date: 2026-12-27. Branch `revamp/5-7-stage-from-list`, cut from `16dbda99`. Rules: [C5](architecture.md#c5-data-fetching), [C6 and C7](api-and-security.md#c6-laravel-integration). Look: the approved prototype.

## Scope

In `apps/prm` only. No dependency was added, and Laravel, Vue, contracts and CI are unchanged. Not in this slice: board, drag, bulk actions, deleting a lead.

| Place in `apps/prm/src/features/leads` | Content |
|---|---|
| `move/` | What the list and the lead page share: the stage menu, moving a lead, the messages and the texts for problems. Taken out of `record/` |
| `api/moves.ts` | The moves that are running, and reading a list only between them |
| `api/known-lead.ts` | A list with what is known about one of its leads: row, counts and totals. And whose turn the order is after each change of the list |
| `api/writes.ts` | What each write reads again |
| `list/order.ts` | The order of the rows that are drawn next |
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
| Conflict | "It was changed in the meantime", because it can also be the person's own change. The row shows the latest version. "Move … to Active" sends it again only if the person wants |
| Unclear answer | Never sent again. The lead is loaded, the row shows it, and the message says what its stage is now |
| Offline | Back at once, nothing is sent, also not later |
| Lead gone | Said. The row leaves with the next answer, and the focus goes to the next row |
| Role may not write | Said. The menus leave, and the focus goes to the name of the lead. If the session has the new role too, the workspace opens anew with the note for viewers and without the message |
| Workspace switched | The switch waits for the answer. Nothing is told or changed in the other workspace |
| List of one stage | The row leaves at once, so rows and numbers agree. The focus goes to the next row, or to the title. The message adds "It is no longer shown under Pitched." if that list is still open when the answer comes. The lead page never says it |
| List that the lead comes into | It has the lead and its number at once, also while the move runs. A lead that was just moved away returns to its old place |
| Order by last activity | The rows keep their order, see below |
| "Show more" is running | The page still comes, read again after the move |
| Update is running | An answer from before the move is never shown |
| Second move of the same lead | The button is busy until the first one has ended |
| Two leads, one refused | Only that one goes back. Its reason stays, also when the next move starts, and the newest result is added to the same message. Each result names its lead. A newest success keeps its "Move … back", which takes away only its own result. The message shows three results and says how many more changes had a problem. The same reason is said once |
| Open menu during an update | Rows, numbers and order stay until the menu is closed, also when the menu of another row is opened straight after it. "Saving…", offline and a failed update are still told, at a place where they move no row. A stage chosen then is sent with the version that the person saw, so a lead that changed meanwhile gives a conflict |
| A message replaces another | If its button had the focus, the new message as a whole gets it. For half a second its buttons do nothing and are marked as disabled, because the press can be meant for the old ones |
| Lead opened, or Back pressed, while it moves | The new stage is shown there too |

**Why lists wait for a move:** the numbers come with the last page. If that page is read while a move is being saved, it can already count the move although the row on an earlier page does not have it. The move would then count twice.

## Order of the rows

**Proposal (chosen after the UI review, for the owner to decide at G3):**

- The read that follows a change made here (move, next action, edit) brings new facts and numbers, but the rows on the screen keep their order. New leads come in where Laravel has them, and leads that are gone leave.
- Laravel's order applies again after another filter or order, when the person comes to the list anew, and after a refresh that no change here caused.
- No row changes its place while a menu in the list is open.

How it is read: when the person comes back from a lead that they just changed, the rows that are kept from before stand at once, and the read that follows the change does not move them. "Show more" moves no row either. A lead that left the loaded pages comes with its page again, at its place there. A lead that comes into a list that was loaded before stands first until Laravel gives it its place; the guess is never kept. The page does not scroll when rows change places (`overflow-anchor: none`).

**Where it is recorded:** in the list itself, in the cache. A write marks every loaded list (`followed`). When an answer replaces a list, `received` looks at that mark: a read that follows a change made here, or that adds a page, keeps the turn, and any other read begins a new one. The screen keeps its rows while the turn stays the same. It runs for each change of the cache, so it does not matter which ones the screen draws.

## Choices

- The lead page shows the new stage at once too. Otherwise a lead opened from the list would show the old one for a moment.
- The undo of an earlier move goes away when another change starts. A failure goes only when the same lead is changed again.
- Names in messages are cut after 40 characters, on their buttons after 20.
- A message about a failure is not replaced by the result of an action that ran at the same time.
- "Saving…" stands beside the summary, because a row that has left the list cannot show it.

## Commands and results

Node 24.18.0 and pnpm 11.29.1.

| Check | Result |
|---|---|
| `pnpm format:check`, `check:links`, `check:workspace`, `check:contracts`, secret scan | Pass |
| `pnpm typecheck`, `lint`, `test`, `build`, each with `--force` | Pass. The app has 257 unit tests, 14 of them new |
| `lead-move.spec.ts` (new), one project at a time with 2 workers | Pass: 65 tests in each of the four projects |
| `lead-list`, `lead-record` with `messages`, `lead-form`, the same way | Pass: 37, 21 and 40 in each of the four projects |
| All other specs, the same way | Pass: 60 in each of the four projects |

**Size:** the first load (`index.html` with its scripts, gzip -9) was 197.6 kB before the task and is 196.7 kB. The changes after the two UI reviews added 0.2 kB, for the focus and early presses in messages. The build divides shared parts differently now. The code of this task is in the files of the lead pages, which load later. The list is 20.3 kB (before 19.3) and the lead page 8.6 kB (8.3).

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

After the UI review, in the same way:

| Fault | Caught by |
|---|---|
| The rows take Laravel's order at once | 6 |
| The browser scrolls after a moved row | 1, on the phone |
| Rows change under an open menu | 3 |
| The held rows stay for another list | 1 |
| The end of one menu ends the hold of the next one | 1 in Chromium, 1 in WebKit on the phone |
| A notice about the list moves the rows under the menu, or "Saving…" stays | 1 each |
| A guessed place is kept | 1 |
| The number of further problems is not said, or a shared reason comes twice | 1 each |
| The newest success has no button, or its undo takes the failures away | 1 each |
| The buttons do not say that they wait | 1 |
| A lead that left the loaded pages returns to its old place with "Show more" | 1 |
| A restart after a refused cursor moves rows | 1 |
| A retry after a failed refresh keeps the old order | 1 |
| A list does not know the lead that comes in, during or after the move | 1 each |
| The next move clears the reason for another lead | 3 |
| A result about another lead does not name it | 1 |
| "No longer shown" does not look at the open list | 2 |
| Long names are not cut | 1, on the phone |
| The focus falls to the page when a message is replaced | 1 |
| A press meant for the old message counts | 1 |

Four of these were not caught at first. One test was made sharper, two guards were not needed and are gone, and one fault was planted wrongly at first. The limit of three results could drop the only failure; a test was added and it is mended.

## Against a real Laravel

`apps/prm/live/journeys/moves.mjs` has seven journeys, with the tools of [task 5.8](task-5-8-live-evidence.md). Stage, version and history are read from PostgreSQL.

| Journey | What it proves |
|---|---|
| A lead moves from its row, and back | Two versions, two entries in the history with the right words, and the other leads stay as they are. The rows stay, and a reload brings Laravel's order |
| Two people move one lead | A real conflict. Nothing is overwritten until the person presses "Move … to Active" |
| A viewer | No menu. Whoever becomes a viewer while the menu is open stores nothing and loses it |
| The list of one stage | The lead leaves, is in the other list, and comes back. The numbers are those of PostgreSQL |
| Numbers and totals | Two currencies and all stages. What the page works out while a lock holds the save is what PostgreSQL has afterwards, and what Laravel says after a reload |
| Several moves over more than one page | 57 leads: no row moves, "Show more" to the end has each lead once, and the next refresh has Laravel's order. The other way round, a moved lead comes with the last page |
| A save is held while another lead is moved | Both wait at a lock, the first lead is deleted meanwhile, and each result is told apart |

| Run | Result |
|---|---|
| The seven journeys, and "leads that change between two pages", in Chromium and WebKit at 1440x900 and 390x844 | 32 passed |
| All 65 journeys in Chromium, 1440x900 | 65 passed |
| The seven journeys once more after the fault below was mended, Chromium and WebKit, 1440x900 | 14 passed |

**Two faults that only this run found**, both with "Show more", and both mended:

- A lead that someone else renamed, and that came again on a later page, kept its old place and pushed another row out of the order. Now the new page decides. A unit test failed before.
- "Show more" pressed while the list was still read after a move brought Laravel's order for the rows above. A test in `lead-move.spec.ts` failed before.

The journeys of others have the new labels and the new text for a conflict. `chooseStage` went from `list.mjs` to `support/page.mjs`.

## A fault that only hosted CI found

Three tests in WebKit failed on the slow machine of GitHub, always in the same way: after a move here the rows had Laravel's order, and kept it.

- **Cause, proved:** the screen drew the list as invalidated only if there was a drawing between the change and the answer. TanStack Query tells the screen later, in a timer. With 16 busy loops on 8 cores one run of 16 failed here, too. Its trace shows the drawing of state 1 and then of state 3: the invalidated state 2 was never drawn, so the read counted as one for another reason. A person with a slow device would have seen the rows jump.
- **A test that forces it on every machine:** `holdDrawing` holds the timers without a delay, so that the answer is there before anything is drawn. Two tests failed on the old code. A unit test drives the cache without any screen.
- **Mended:** the cache records it, see [the order of the rows](#order-of-the-rows).
- **Also covered:** two moves with one read, a move during a refresh for another reason, a list that is not on the screen, Back, a read after a move that fails and is repeated, and "Show more" straight after a move.

**Under load:** `lead-move` and `lead-list` ran five times each in both WebKit projects, with the 16 busy loops that made the old code fail.

- `lead-list`: 370 of 370 passed.
- `lead-move`: 647 of 650 passed. No row was at a wrong place because of a drawing that was missed.
- One failure was a race in the test "Laravel's order again after another filter": it left the list before the read after the move was there, and then the rule for Back applies. This test and others like it now wait for a new fact in a row that only this read brings, and no longer for a fixed time. The 17 tests of the order then passed five times on WebKit phone (85).
- Two tests ran at the same moment and reached their limit of 30 s. The clock shows that the whole computer stood still for about half an hour in that run, which is the likely cause but not proved. Both passed 12 of 12 times afterwards, under the same load.

**Planted faults:** a write that does not mark the lists, or a mark that is ignored, fails all five tests with held drawing. Also caught: a next page that counts as Laravel's turn, no turn at all, a restart after a refused cursor that is not marked, and only the last of several new pages looked at.

**The next run of hosted CI** had the rows right and failed twice for other reasons, both in WebKit:

- `long-names.spec.ts` checked the page while the menu before was still closing. It now waits for the end of each menu, and so does `shell.spec.ts`.
- "ResizeObserver loop completed with undelivered notifications", once, when the stage field opened on the phone. Not reproduced here in 50 runs, and its source is not proved. The one observer of the app cannot change anything at that width, so it is most likely the menu library. The browser only tells the news one frame later. The tests let this one text pass in WebKit. Chromium runs the same tests and still may not say it.

**Other places that conclude something from one drawing to the next:**

| Place | Can it miss something? |
|---|---|
| "Show more" (`use-lead-list.ts`) | Yes: it took from the last drawing whether the list is being read, and could have stopped that read. No test could force it. It asks the cache now |
| `useKept` | No. It keeps what was drawn last, and that is what the person sees |
| `use-row-focus.ts` | No. It compares the rows on the page before and after, and the focus comes from events |
| `message-host.tsx` | No. A message that was never drawn had no button and no focus. If one goes and another comes between two drawings, the person saw a direct replacement, and it counts as one |
| Moves on top of the list | No. The version of the lead decides, not the moment |

## Changed tests of others

- `lead-form.spec.ts` has the new text "It was changed in the meantime", which the edit form and the dialog for the next action now use too.
- `lead-record.spec.ts` has the new labels and the new text for a conflict, and waits for the message before it looks at the requests, because the stage now changes before the answer.

## Visual check

The open menu at 1440x900 and 390 px, a running move at 1024 px and the result at 390 px, in Chromium, with temporary images that are deleted. Nothing overlaps or is cut off.

## Not verified

- The banner of the frame about a lost connection still pushes the whole page down, also under an open menu. The menu follows its button.
- Physical devices, screen readers and hosted CI.
- When the session finds another role, the workspace opens anew. The focus then starts at the top of the page, and the message about the move goes. That is how the frame treats every such change.
