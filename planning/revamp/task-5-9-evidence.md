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
| `src/lib/trail.ts` (for the whole app)         | The visits of this tab, for "← Leads"                                                 |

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

### On the real Laravel, with 1500 leads

Medians from `live/journeys/board.mjs` in desktop Chromium: the committed Laravel with PostgreSQL in Docker on this shared computer. 1050 leads are in one column. "Together" ends when the last answer is there. The numbers on the screen move at once, before any answer. The computer was shared, so a quiet one is faster: earlier rounds took 4 to 6 s for a move as it is, and 1.1 s with the proposal.

| Action                                             | Requests | As it is: each, together | With the proposal: each, together |
| -------------------------------------------------- | -------- | ------------------------ | --------------------------------- |
| Open the wide board                                | 6        | 2.2 s, 6.0 s             | 0.27 s, 1.0 s                     |
| One move, until all is read again                  | 8        | 2.1 s, 5.7 s             | 0.26 s, 1.4 s                     |
| "Show 25 more" in the column of 1050               | 1        | 4.1 s, 4.5 s             | 0.20 s, 0.33 s                    |
| A move with four pages of that column loaded, once | 11       | 4.2 s, 19.2 s            | 0.27 s, 2.4 s                     |

One request alone, without a browser page beside it: 0.12 s for a list with 2 leads, 2.7 s for one with 1500.

**The cause is one line of two rules in the database.** The read rules of `pipeline_entries` and `pipeline_activities` call `app_has_membership(org_id)` for each row. One count over 1500 leads takes 600 ms, and a list runs several such queries. It is not the board: the table and the Vue list pay the same for each request.

**Proposal, not built:** ask once for each query. The rules already demand `org_id = app_org()`, so `(SELECT app_has_membership(app_org()))` gives the same answer and PostgreSQL keeps it for the whole query. The count then takes 4 to 7 ms and the page of rows 24 ms instead of 1.3 s. It was tried only on the disposable test database. It changes the tenant rules, so it is a task of its own with a plan, the PostgreSQL suites and the tenancy review. Most of what is left is the start of PHP, about 0.12 s for a request, times eight. An answer that joins the six lists is worth a thought only if that is still too slow on the real servers.

**A long column while dragging:** at first every card was drawn again at each step. With 300 cards the page stood still for about 900 ms when a card was picked up, and for 300 to 400 ms at each new column. Now only what changes is drawn: the longest frame is 64 ms with 300 cards and 50 ms with 25, and the median is 17 ms.

## Differences from the prototype

| Difference                                                                                                                                            | Reason                                                                                                                                                                        |
| ----------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cards stand by last activity, not by newest first                                                                                                     | The rows of Laravel have no date of creation, so the app could not tell where a moved card belongs, and it would jump after the save. It is also the usual order of the table |
| The table keeps "Last activity", the order field and sortable titles                                                                                  | The owner asked for them. The field stands beside the views, or beside the stages where that row is too short                                                                 |
| Results are said in the words of 5.7: "was not moved" with the reason and the stage it has now, where the prototype says "is still in" or "is now in" | They already exist on the lead page and in the table, and also cover an unclear answer, which the prototype does not have                                                     |
| "Saving…" and "Updating…" stand in the line of the numbers, and the menu button of a card turns while its move is saved                               | The prototype has no server, so nothing takes time there                                                                                                                      |
| A second move of the same lead waits until the first one is saved                                                                                     | Rule of 5.7: one move of a lead at a time                                                                                                                                     |
| Tab leaves a keyboard drag without a move                                                                                                             | In the prototype the library drops the card there, so moving the focus would save something                                                                                   |
| A press on the menu button or in the open menu never starts a drag                                                                                    | It moved the card by accident                                                                                                                                                 |
| After Escape, letting the mouse go does not open the lead                                                                                             | See above. The prototype does open it                                                                                                                                         |
| The narrow board stays at its stage when the last lead leaves it                                                                                      | Otherwise the page changes under the person                                                                                                                                   |
| A column can say "Not loaded" and has "Try again"                                                                                                     | The prototype has no server                                                                                                                                                   |
| The table of one stage says "It is no longer shown under …"                                                                                           | The row leaves the list there. The board does not say it                                                                                                                      |
| The table has "Show more", a column "Show 25 more"                                                                                                    | The table has it since 5.5                                                                                                                                                    |
| Several results in one message, whose button then names the lead                                                                                      | Several moves can run at once. The prototype replaces the message                                                                                                             |
| "Add a lead" is still a page                                                                                                                          | Task 5.10                                                                                                                                                                     |

The stages of the table take two rows at 1024 px. The prototype does the same.

**For the owner to decide:** the order of the cards. "Newest first" needs the date of creation in Laravel's rows.

## Files that others work on

`app/workspace-frame.tsx` (one class: a page can ask for more width), `app/main.tsx` (starts the trail), `lib/session/address.ts` (`view` stays in the return address), `components/messages/` (the place above the dock, `about`), `features/leads/record/states.tsx` ("← Leads"), `features/leads/api/writes.ts` (one argument after a conflict), and the specs `lead-form` and `role-change`.

## Commands and results

Node 24.18.0 and pnpm 11.29.1. All numbers here are of the final code, after the review and after no board test was skipped any more.

| Command                                                                                                                                     | Result                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile`, `format:check`, `check:links`, `check:workspace`, `check:contracts`, `typecheck`, `lint`, `test`, `build` | Pass                                                                                                     |
| `src/scripts/check-secrets.py`                                                                                                              | Pass                                                                                                     |
| All specs, Chromium desktop                                                                                                                 | 329 of 329                                                                                               |
| All specs, Chromium phone                                                                                                                   | 329 of 329                                                                                               |
| All specs, WebKit desktop, 2 workers                                                                                                        | 329 of 329                                                                                               |
| All specs, WebKit phone, 2 workers                                                                                                          | 328 of 328, one round earlier; then board, sign-in, shell, workspace and message specs again, 105 of 105 |
| Board and move specs three times, WebKit desktop and phone                                                                                  | 356 of 357 each. Both times the same test failed once, see below                                         |

The rounds before the last one had failures: one in Chromium desktop, seven in Chromium phone, two in WebKit desktop. The computer was busy with other work then.

- **Two were mistakes of the tests and are corrected.** "A large amount is not broken" measured before the letters of the app were loaded; it passed all 20 repeats after that. "Someone with one workspace" in the sign-in spec left the page while the board was still loading its code, which WebKit reports as an error; it failed 4 of 8 times alone and now waits for the cards.
- **The others were not explained one by one.** They passed when repeated alone (70 of 70 in Chromium) and in the last complete round. They ran out of time in the busy round.

If the code of the board does not load, the page says "This page could not be shown" and offers "Reload page". This is tested.

Sizes with `gzip -9`, before and after this task:

|                                                 | Before   | After    |
| ----------------------------------------------- | -------- | -------- |
| First load, scripts named in `index.html`       | 197.3 kB | 197.4 kB |
| Lead list                                       | 20.3 kB  | 23.6 kB  |
| Board with `@dnd-kit/core`, only with the board | –        | 16.7 kB  |
| Lead page                                       | 8.6 kB   | 8.9 kB   |

## Planted faults

Planted before the review. Each was put in alone, and removed again. Numbers are failing tests of `lead-board.spec.ts`, of those that are about the subject.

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

## After the UI review

| Finding                                                                                             | Now                                                                                                                                                                                                       |
| --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1: after a conflict or an unclear answer the card was in no column, and another lead had the focus | It stands in the column where it is now, before the lists are read again, with the focus. In the table of one stage the next lead has the focus, and a row that comes back after a refusal takes it again |
| F2, D4: after a move with the mouse or the menu the focus was off the screen                        | The page follows the card                                                                                                                                                                                 |
| F3: a message during a drag was hidden                                                              | It stands above the dock                                                                                                                                                                                  |
| F4: large amounts were broken inside the number                                                     | They get a line of their own. Only one that is wider than the card is broken                                                                                                                              |
| D1                                                                                                  | One stage of the board shows no last activity                                                                                                                                                             |
| D2                                                                                                  | "← Leads" goes back to the same entry of the history, with its place and the focus on the lead. The browser's Back does the same. A lead that was opened directly has a plain link                        |
| D3                                                                                                  | Search, stage, "Next action due", order and "Clear" replace the address, so Back leaves the list. The views and the two ends are steps, as in the prototype                                               |
| D6                                                                                                  | "Clear" moves nothing into another row at 1024, 1280 and 1440 px                                                                                                                                          |
| D7                                                                                                  | "Move back", "Move to Active". The name follows for screen readers, and stands on the button only beside other results                                                                                    |
| D8                                                                                                  | The board does not say that a lead is no longer shown                                                                                                                                                     |
| D11                                                                                                 | "Try again" after a rate limit, a fault of the server, an expired page or without a connection. Never after a conflict or an unclear answer                                                               |

Each has a test that failed before the change, except the plain link, which worked already.

**Found on the real Laravel:** a card was picked up before all columns had answered. The late columns did not come in until the drop, so nothing could be dropped there. A column that has no rows yet comes in during a drag now.

## After the first run on GitHub

PR 247 failed there in two tests. Both were short moments of the page, and both are reproduced and fixed in the page.

| Test                                             | Cause                                                                                                                                                                 | Proof                                                                                                                                    | Fix                                                                                               |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| "Nothing makes the page scroll sideways", WebKit | From 1440 px to 390 px in quick steps, the order field and the views were drawn once side by side, because the page had not measured itself again. They end at 405 px | With the measuring held back: 405 px in WebKit, 406 px in Chromium. The board did the same with the numbers of its columns, up to 420 px | These rows can wrap. The title line of a column wraps, and is cut only until the page is measured |
| "Long names and 30 workspaces", phones           | The list came back from 60 % to full colour in a transition, while it could already be used                                                                           | Transition stopped at its start: 5 texts with too little contrast. While the list loads: none, as it is inert                            | The rows fade, but new ones have their full colour at once, in the table and on the board         |

A person could see both for a moment: the first when a tablet is turned, the second after each change of a filter. The faded rows are hard to read, but they are the old ones, take no press and give way to grey bars after 150 ms.

New tests in `lead-list.spec.ts` hold the measuring and stop the transition, each for board and table; without the fix each fails. `expectNoSidewaysScroll` is now shared in `support/page.ts` and names the element that reaches out the farthest. `expectSound` waits for rows that are no longer faded.

After this change, 2026-12-29: all specs passed in the four projects, 333 of 333 in each. `long-names.spec.ts` ten times in both phone projects: 60 of 60. `lead-list.spec.ts` ten times in both WebKit projects: 880 of 880. The live journeys were not run again, as only classes changed in the page.

## After the second run on GitHub

One of the new tests failed there on the phone: the list with the new row had an opacity of 0.74.

- **Cause:** the page, not a transition that goes on. A narrow board reads the list of all stages first, which names the stage, and then the list of that stage. Between the two it showed the leads of all stages, faded and without taking a press. A log of each frame shows it: lead 1 (its stage), 1 and 2 (all stages), 3 and 4 (all stages, new filter), 3 (its stage). The test met lead 3 in the third step, in the middle of the fade-out.
- **For a person:** cards of other stages flashed for up to 150 ms at each new filter, at the first stage button and when the page opened.
- **Fix:** the list of one stage has its own memory (`useLeadRead(null)` while the stage is not known). The cards of the stage before stay faded until those of the new one come. No request more or less.
- **Tests:** a new one looks at every frame, "never shows the leads of all stages, also not faded". The test that failed now measures in one step, at the first moment in which the new row can be used. It still fails without the fix of the fading.

After this change, 2026-12-30, with 2 workers:

| Run                                                                               | Result             |
| --------------------------------------------------------------------------------- | ------------------ |
| The test that failed, 50 times on the Chromium phone, 10 times in the other three | 50 of 50, 30 of 30 |
| Both "full colour" tests on the phone with a processor slowed six times, 10 times | 20 of 20           |
| All specs, Chromium phone, Chromium desktop, WebKit phone                         | 334 of 334 each    |
| All specs, WebKit desktop                                                         | 333 of 334         |

"All five columns fit" ran out of its 30 s in WebKit desktop, in the first check of accessibility after the browser had started. It makes four such checks and needs 6 to 8 s otherwise. Alone it passed 10 of 10, and with all board and list specs 93 of 93. The cause was not found, and its limit was not changed.

## Changed tests of others

- `lead-list.spec.ts` and `lead-move.spec.ts` open the table by its address, and so do the tests about moves in `role-change.spec.ts`. What they check is unchanged. The live journeys of the list and of moves do the same.
- `sign-in.spec.ts` waits for the cards before it leaves the page.
- New behaviour after the review: "live in the address" and "is no step in the history" in `lead-list.spec.ts` (filters were steps); "is cancelled by Back" goes to a real step first; the buttons of messages in `lead-move`, `lead-board`, `lead-record` and `role-change.spec.ts`; the end of "Back, reload and a shared link" in the live journeys.
- `messages.spec.ts` waits for the first card. It uses the development server, which loads the page again when it finds a library that is new to it.
- `shell.spec.ts` goes offline only after the leads are there. A narrow board reads two lists, one after the other.

**`lead-form.spec.ts`, "another workspace is another page"** failed once, because the form was not there 5 s after the start of the first load. It is not the page: the form came with the entry, the script of the page, a shared script or either answer held back for 7 s, and also after a script or the list had failed once. If the session fails, the page says so and offers "Try again". The test counted the whole first load on a busy computer against the 5 s for one expectation. It now waits for the last answer that the form needs, and then the form has to stand. 40 of 40 passed with four at a time before that change.

**A race in the keyboard test**, seen once in a full run and then in 1 of 20 runs under load: an arrow key was lost. The library listens for arrows only from its next timer on, a moment after Space. A person cannot be that quick. The test waits for that timer now, and passed 24 times under the same load.

## Live journeys

`apps/prm/live/journeys/board.mjs` has nine journeys: columns against PostgreSQL, drag and back, keyboard, held saves, two people, a viewer, a small screen, and two with 1500 leads and the times above.

On one stack (`live/run.py`), 2026-12-28:

| Journeys                                 | Chromium            | WebKit               |
| ---------------------------------------- | ------------------- | -------------------- |
| Board, desktop                           | 8 of 8 that can run | 8 of 8               |
| Board, phone                             | 2 of 2              | 2 of 2               |
| List, moves, conflicts, isolation, write | Pass                | Pass                 |
| Sign-in, access, session                 | Pass                | Not run in this task |

Three older journeys failed first in both browsers, because they expected the page before the review or the table: the button of a message with two results, the contact on a card, and the word "lead", which is now also the name of a column. They were corrected and passed. The journey of the long column once took longer than its 120 s while other work ran beside it. It moves one lead now instead of three.

## Visual check

Prototype and app side by side in Chromium with the same leads at 1440x900, 1024 and 390 px: board, drag with the dock, after a move, table, and one end. Also long names and amounts, a message under the dock, and forced colours. Temporary images, deleted. Two faults were seen and mended: the order field pushed the stages into a second row, and columns kept room for a button that was not there. After the review again at 1024, 1440 and 390 px: the amounts, "Clear", the order field and a message above the dock.

## Not verified

- The times on other computers. The proposal for the database is only measured, not built or reviewed.
- A long press in WebKit with a real finger. There the test makes the touch events itself. Physical devices and screen readers.
- Hosted CI.
