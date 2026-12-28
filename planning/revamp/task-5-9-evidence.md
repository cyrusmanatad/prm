# Task 5.9 evidence: the board of leads

Date: 2026-12-28. Branch `revamp/5-lead-board`, cut from `30d319e0`. Look and behaviour: the approved prototype (`apps/prototype/src/screens/leads`). Rules for writes and order: [task 5.7](task-5-7-evidence.md).

## Scope

In `apps/prm` only. Laravel, Vue, contracts and CI are unchanged. The approved `@dnd-kit/core` 6.3.1 is used now; it was already in the catalog. Not in this slice: "Add a lead" as a dialog (5.10).

| Place in `apps/prm/src/features/leads`         | Content                                                                               |
| ---------------------------------------------- | ------------------------------------------------------------------------------------- |
| `board/use-columns.ts`                         | One list of Laravel for each column                                                   |
| `board/board.tsx`                              | Dragging, the columns, the two ends and their dock. Loads on demand, with the library |
| `board/card.tsx`, `board/column.tsx`           | A card and a column. The second also draws the board while it loads                   |
| `list/view-switch.tsx`, `list/stage-steps.tsx` | Board or table, and one stage at a time                                               |
| `list/use-hold.ts`                             | Nothing moves under an open menu or a dragged card                                    |
| `lib/last-list.ts`                             | How the list was left, for "← Leads"                                                  |

## What it does

- The page opens on the board. Only `view=table` stands in the address, and it survives reload, Back, a shared link, sign-in and a visit to a lead.
- Search, "Next action due" and the stage work in both views and stay when the view changes. The order belongs to the table: the board ignores it but keeps it in the address.
- Five columns, each with the number and the value of its whole stage in each currency. Repeat Client and Lost stand below, and in a dock while a card is dragged.
- A card moves with the mouse, with a long press, with the keyboard from its handle, and with its menu.
- Where five columns do not fit, or a stage is in the address, there is one stage at a time with "previous" and "next".
- A viewer sees the same board without any handle, menu or drag.

| Situation                                                                     | Result                                                                                                           |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Drop on the same column, on nothing, Escape, Tab                              | Nothing is sent, and it is said that the card stays                                                              |
| Escape, and then the mouse is let go over the card                            | The lead does not open. The library alone forgets this click after 50 ms                                         |
| Refused, conflict, unclear answer, offline                                    | As in 5.7: the card goes back, or stands where it is now, with the reason. Nothing is sent again without a press |
| The lists are read again, or another move is refused, while a card is dragged | Cards and numbers stay until the drop. The message comes at once                                                 |
| The dragged lead was changed by someone                                       | It is sent with the version that the person saw, so Laravel answers with a conflict                              |
| The dragged lead was deleted                                                  | The card stays until the drop. Then the reason comes, and the focus goes to the next card                        |
| The same lead is in two columns that were read at different times             | The newest version decides, and the lead stands once                                                             |
| One column does not load                                                      | It says so and has "Try again". The others work                                                                  |

## Requests

`GET /pipeline` and `POST /pipeline/{entry}/stage` have no rate limit in Laravel's routes, so several requests at once refuse nobody.

| Opening                              | Requests                                                                                | Time to the first card |
| ------------------------------------ | --------------------------------------------------------------------------------------- | ---------------------- |
| Board with five columns              | 6: the whole list for the summary, the two ends and the rights, and one for each column | 578 ms                 |
| Board on a narrow screen             | 2, one after the other: the whole list, then the first stage that has a lead            | 387 ms                 |
| The same with a stage in the address | 1                                                                                       | 396 ms                 |
| Table                                | 1                                                                                       | 489 ms                 |

The time is the median of five openings with recorded answers from 700 leads, on this shared computer. It says nothing about Laravel. After a move the lead and the six lists are read, seven requests. A column with several pages loaded reads each of them again, as the table does since 5.5.

**Proposal, not built:** one Laravel answer with the numbers and the first page of every column would replace six requests, and the whole list would no longer bring 25 rows that the board does not show. Worth it only if the measurement on a real Laravel shows a need.

**A long column while dragging:** at first every card was drawn again at each step. With 300 cards the page stood still for about 900 ms when a card was picked up, and for 300 to 400 ms at each new column. Now only what changes is drawn: the longest frame is 64 ms with 300 cards and 50 ms with 25, and the median is 17 ms.

## Differences from the prototype

| Difference                                                                                  | Reason                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cards stand by last activity, not by newest first                                           | The rows of Laravel have no date of creation, so the app could not tell where a moved card belongs, and it would jump after the save. It is also the usual order of the table |
| A second move of the same lead waits until the first one is saved                           | Rule of 5.7: one move of a lead at a time                                                                                                                                     |
| Tab leaves a keyboard drag without a move                                                   | In the prototype the library drops the card there, so moving the focus would save something                                                                                   |
| A press on the menu button or in the open menu never starts a drag                          | It moved the card by accident                                                                                                                                                 |
| After Escape, letting the mouse go does not open the lead                                   | See above. The prototype does open it                                                                                                                                         |
| The narrow board stays at its stage when the last lead leaves it                            | Otherwise the page changes under the person                                                                                                                                   |
| A column can say "Not loaded" and has "Try again"                                           | The prototype has no server                                                                                                                                                   |
| Messages and their buttons have the words of 5.7, such as "Move Aster Coffee back"          | They already existed, and name the lead because several moves can run                                                                                                         |
| The page does not scroll after a move with the mouse. With the keyboard it follows the card | The rows should not move under the hand                                                                                                                                       |
| The table keeps "Last activity", the order field, sortable titles and "Show more"           | Built and reviewed in 5.5. The order field now stands beside the switch, or beside the stage on a narrow screen                                                               |
| Each filter is a step for Back                                                              | As in 5.5                                                                                                                                                                     |
| "← Leads" opens the list at the top. Back returns to the old place                          | It is a normal link. View and filters are kept                                                                                                                                |
| "Add a lead" is still a page                                                                | Task 5.10                                                                                                                                                                     |

**For the owner to decide:** the order of the cards. "Newest first" needs the date of creation in Laravel's rows.

## Files that others work on

`app/workspace-frame.tsx` (one class: a page can ask for more width), `lib/session/address.ts` (`view` stays in the return address) and `features/leads/record/states.tsx` ("← Leads" with view and filters).

## Commands and results

Node 24.18.0 and pnpm 11.29.1.

| Check                                                                                                                                                           | Result                                                                                                                                                                                                                              |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile`, `format:check`, `check:links`, `check:workspace`, `check:contracts`, `typecheck`, `lint`, `test`, `build`, `check-secrets.py` | Pass. The app has 260 unit tests, 3 of them new                                                                                                                                                                                     |
| All browser specs, phone in Chromium                                                                                                                            | 261 passed                                                                                                                                                                                                                          |
| All browser specs, desktop in Chromium                                                                                                                          | 260 passed, 1 failed: `lead-form.spec.ts`, "another workspace is another page", because the add page did not load within 5 s. It passed in the run before and then 12 of 12 times. The cause is not proved; the computer was shared |
| All browser specs, WebKit desktop and phone                                                                                                                     | 259 and 258 passed, none failed. 2 and 3 board tests were skipped there. They run everywhere since then, see the next line                                                                                                          |
| `lead-board.spec.ts` three times, WebKit desktop and phone, 2 workers                                                                                           | 114 and 114 passed                                                                                                                                                                                                                  |

An earlier WebKit run of the board failed 14 of 76 tests while the computer was out of memory, 12 of them because no card was there within 5 s. The runs above came later.

**Size** (gzip -9):

|                                                 | Before   | After    |
| ----------------------------------------------- | -------- | -------- |
| First load, `index.html` with its scripts       | 197.3 kB | 197.6 kB |
| Lead list                                       | 20.3 kB  | 23.3 kB  |
| Board with `@dnd-kit/core`, only with the board | –        | 16.7 kB  |
| Lead page                                       | 8.6 kB   | 8.6 kB   |

## Planted faults

Each was put in alone, and removed again. Numbers are failing tests of `lead-board.spec.ts`, of those that are about the subject.

| Fault                                                                      | Failing tests   |
| -------------------------------------------------------------------------- | --------------- |
| No rollback                                                                | 4               |
| A drop is sent twice                                                       | 1               |
| A viewer can drag                                                          | 3               |
| The numbers do not move with the card                                      | 1               |
| Cards move under a dragged card                                            | 4               |
| Cards move under an open menu                                              | 1               |
| The view is not in the address                                             | 3               |
| The page opens on the table                                                | 1               |
| "← Leads" forgets view and filters                                         | 1               |
| The card is drawn in its old column again after the drop, on a slow device | 1               |
| Letting the mouse go after Escape opens the lead                           | 1               |
| A drop on the same column is sent                                          | 1               |
| Tab drops the card                                                         | 1               |
| A press on the menu starts a drag                                          | 2               |
| A lead stands in two columns                                               | 1               |
| A second move while the first one is saved                                 | 1               |
| The focus is lost with the card                                            | 3               |
| A narrow screen reads all columns                                          | 1               |
| The number is that of the loaded cards                                     | 1               |
| The columns behind the dock win                                            | 1               |
| A drag goes on after its filters have changed                              | 1               |
| The order of the table is sent for the board                               | 1               |
| A finger drags at once instead of scrolling                                | 1, on the phone |

Two of these were not caught at first, the dock and the order. Both tests were made sharper. "No rollback" was planted wrongly at first.

The board tests were written before the code and failed on the old page. The test for the click after Escape came later, from the visual check, and failed before that was mended.

## Changed tests of others

- `lead-list.spec.ts` and `lead-move.spec.ts` open the table by its address. What they check is unchanged. The live journeys of the list and of moves do the same.
- `messages.spec.ts` waits for the first card. It uses the development server, which loads the page again when it finds a library that is new to it.
- `shell.spec.ts` goes offline only after the leads are there. A narrow board reads two lists, one after the other.

**A race in the keyboard test**, seen once in a full run and then in 1 of 20 runs under load: an arrow key was lost. The library listens for arrows only from its next timer on, a moment after Space. A person cannot be that quick. The test waits for that timer now, and passed 24 times under the same load.

## Live journeys

`apps/prm/live/journeys/board.mjs` has eight journeys: columns against PostgreSQL, drag and back, keyboard, held saves, two people, a viewer, a small screen, and 1500 leads with the time of each request. **They have not been run**, and neither have the changed older journeys, because another task used the only Laravel stack.

## Visual check

Prototype and app side by side in Chromium with the same leads at 1440x900, 1024 and 390 px: board, drag with the dock, after a move, table, and one end. Also long names and amounts, a message under the dock, and forced colours. Temporary images, deleted. Two faults were seen and mended: the order field pushed the stages into a second row, and columns kept room for a button that was not there. At 1024 px the stages of the table still take two rows, and with "Clear" the switch goes to a row of its own.

## Not verified

- Anything on a real Laravel, also the time with many leads.
- A long press in WebKit with a real finger. There the test makes the touch events itself. Physical devices and screen readers.
- Hosted CI.
