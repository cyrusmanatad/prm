# Task 5.5 evidence: lead list

Date: 2026-12-27. Branch `revamp/5-5-lead-list`, based on `main` at `2b0bb8a0`. Rules: [C2 to C5 and C8](architecture.md#c4-state-ownership), [design D3 and D4](design.md#d3-interaction-model), [order and cursor of the API](../m2/pipeline-contract.md).

## Scope

In `apps/prm` only. No dependency was added, and Laravel, Vue, contracts and CI are unchanged. The look follows the approved prototype; nothing is imported from it.

| Place in `apps/prm/src` | Content |
|---|---|
| `components/data-table/` | `DataTable`, the only file that imports TanStack Table: a table from 48rem of its own width, stacked rows below, order by column, loading rows |
| `features/leads/screens/lead-list.tsx`, `features/leads/list/` | The page and its parts: filters, order, table, "Show more", states |
| `features/leads/lib/search.ts` | Order and "no filters" beside the existing address schema |
| `features/leads/api/queries.ts` | `leadListQuery`: the loaded pages of one list under one key |

**Not in this slice:** board and drag, bulk actions, contacts, onboarding start, Brand registration. The prototype changes the stage from a row menu; that needs the mutation of task 5.6 and follows in 5.7. There is no inactive control for any of them.

## Behaviour that was chosen

- **Loaded pages survive Back** for five minutes, in memory, with the place in the list. After 30 seconds they are read again from the first page while the old rows stay. A reload starts with the first page: the address holds filters and order, not the number of pages.
- **A refused cursor** (404, or 422 for the cursor) loads the same number of pages again from the first one and then continues. Rows and place stay. A second refusal says that the list changed in the meantime and offers a retry.
- **A repeated lead** is shown once, as the page read last has it.
- **"Show more"** moves the focus to the first lead that was not shown at the click, looking below the known leads first. If there is none and no further page, the focus goes to the last lead and "All leads are shown." is announced. It stays where the person moved it.
- **Search:** the address follows 250 ms after typing. Any other change of the address, such as Back, "Clear" or another filter, cancels a search that still waits. Starting a search adds one history entry, further letters replace it. Rows of the earlier filters fade at once and make room after 150 ms; they are never shown as the answer.
- **Order:** column titles for name, next action and last activity, and a field with all eight orders, because stacked rows have no titles and "added" has no column.
- **Read-only:** a note above the list and no way to add, both from `canWrite` of the list. The shell of task 5.4 must not repeat the note there.
- **Announced:** loading that lasts, its end once, being offline, and the result of a filter.
- **Totals and counts** come from Laravel. The client adds only the numbers of leads per stage, never amounts.

## Commands and results

Node 24.18.0 and pnpm 11.29.1.

| Check | Result |
|---|---|
| `pnpm check:links`, `check:contracts`, `check:workspace`, `format:check`, `typecheck`, `lint`, `build` | Pass |
| `pnpm test` | Pass. The app has 149 tests, 9 of them new |
| `python3 src/scripts/check-secrets.py` | Pass |
| `pnpm --filter @weavdash/prm test:browser`, Chromium and WebKit, desktop and phone | First commit: 124 passed with one worker. Earlier complete runs with 4 and 2 workers had 2 and 1 failures, see below |

**Failures under load:** two other checkouts ran their browser tests on the same machine (load 15 to 30). Three WebKit tests then ran into a time limit, a different one each time and one of them on the start page; a targeted repeat of the first failures timed out twice more. The page snapshot of the last failure shows the complete list, so it had come too late. WebKit on desktop then passed twice with one worker. Starvation is the likely cause, not a proven one; repeat the suite with the default number of workers on a quiet machine.

The browser tests use Laravel's recorded answers; changed ones pass through the API schema again. They cover keyboard use, focus, axe on five states, and sideways scrolling at 1440, 1024, 800, 390 and 320 px with long names and the largest amount.

**Looked at:** list, empty, no result and loading at 1440x900, 1024 and 390 px in Chromium, without a shell around them. Two changes came from it: stage and order share a line on phones, and the columns no longer move while loading. The screenshots are not kept.

**Size:** the list is 42.7 kB of compressed JavaScript in a file of its own; the proposed budget for a route is 80 KB.

## After the UI review

Findings M1 to M4 and L1 to L4 were correct and are fixed. Their tests were written first and failed before the fix, 13 in all; a fourteenth, for another filter, failed at first because of a mistake in the test.

| Finding | Now |
|---|---|
| M1 Dates of fading rows changed for a moment | Rows keep the time at which they were read |
| M2 A waiting search survived Back and "Clear" | Cancelled by every navigation that the field did not cause |
| M3 "Show more" lost or misplaced the focus | See the behaviour above |
| M4 Offline was not announced | Announced, also above old rows |
| L1 A running update was called a failure | Only a finished one is |
| L2 "We could not find this." | "The list changed in the meantime. Try again." |
| L3 The end of loading was not announced | The summary is announced once |
| L4 No read-only note | Shown above the list |

Tests were added for a filter chosen while more is loading, the focus after the person moved it, and names and roles of stacked rows; a planted fault made each fail. `e2e/lead-list.spec.ts` has 37 tests and passed with two workers in each of the four browser projects. The complete browser suite was not run again after these changes.

## Planted faults

Each was put in alone, made at least one test fail, and was removed again.

| Fault | Failing tests: unit, browser (desktop Chromium) |
|---|---|
| Rows of the earlier filters shown as the answer | 0, 2 |
| Every search step is a history entry | 0, 1 |
| The address resets the search field while typing | 0, 1 |
| Refused cursor not handled | 0, 2 |
| Repeated lead keeps its older copy | 1, 1 |
| Cursor missing in the request | 1, 5 |
| "Add a lead" shown to a viewer | 0, 1 |
| Clearing the filters drops the order | 0, 1 |
| Focus does not go to the first new row | 0, 2 |
| A failed update removes the rows | 0, 4 |
| Column titles lose the focus while loading | 0, 1 |
| Long names do not break | 0, 1 |
| Totals converted to numbers | 1, 1 |
| Offline not said | 0, 1 |

The tests of the first version were written after the code; the planted faults show that they can fail.

## Changed tests of others

- `e2e/app.spec.ts` expected one script file. The build now has several, so the planted render error is looked for in each.
- `e2e/workspace.spec.ts` prepares an answer for the list.

## Not verified

- A running Laravel with PostgreSQL, a real throttled answer, and a cursor refused by real data.
- The page inside the shell of task 5.4, and the place in the list after Back once the shell or the router handles scrolling.
- A physical phone, a screen reader, forced colours and text at 200%.

## First run of the pull request in CI (2026-12-27)

Two tests did not wait on the slower machine; the app is unchanged. One pressed a stage before its count was there. The other checked colours while rows were still fading in: all browser tests of leads now use one accessibility check, which first waits for animations that end.
