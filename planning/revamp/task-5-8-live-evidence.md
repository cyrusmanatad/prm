# Task 5.8 evidence, live part: the lead screens against a real Laravel

Date: 2026-12-27. Branch `revamp/5-lead-journeys`, from `main` at `16dbda99`. Rules: [T1 to T10 and C7](api-and-security.md#c7-authentication-authorization-and-tenancy). It covers what the evidence of tasks [5.3](task-5-3-evidence.md), [5.4](task-5-4-evidence.md), [5.5](task-5-5-evidence.md) and [5.6](task-5-6-evidence.md) left open. The rest of task 5.8 is not part of it.

## Scope

In `apps/prm` only. No dependency was added, and Laravel, Vue, contracts and CI are unchanged.

```
pnpm --filter @weavdash/prm build
python3 apps/prm/live/run.py node apps/prm/live/journeys.mjs chromium webkit phone
python3 apps/prm/live/run.py node apps/prm/live/journeys.mjs webkit --only="two people"
```

`run.py` starts a disposable Compose project with PostgreSQL, Redis and synthetic accounts, and removes it afterwards. Each journey makes its own people, workspaces and leads, so any selection can run.

| File in `apps/prm/live`  | Journeys | Content                                                                                                                                                                                                                                        |
| ------------------------ | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `journeys/sign-in.mjs`   | 12       | The journeys of task 5.4, unchanged                                                                                                                                                                                                            |
| `journeys/list.mjs`      | 7        | 57 leads on three pages: all eight orders to the end, every filter alone and together, signs such as `%` and `_`, Back, reload, a link opened by a colleague, leads that change or go between two pages, empty and no-result states            |
| `journeys/write.mjs`     | 9        | Every field, only a name, amounts up to 18 digits with and without decimals, a refusal that only Laravel gives, a taken name, editing, every stage with "Move back", next action in New York and India, a Professional with and without a plan |
| `journeys/conflicts.mjs` | 8        | Two people at one lead, a lead deleted meanwhile, every way out of a changed form, a lost answer, a request that never arrives, offline, a save slower than the 20 s of the client                                                             |
| `journeys/access.mjs`    | 10       | Viewer, a role or membership that ends before and during a write, leads of other workspaces                                                                                                                                                    |
| `journeys/isolation.mjs` | 11       | T1 to T5, T8 and T9 with two tabs or two workspaces                                                                                                                                                                                            |
| `journeys/session.mjs`   | 2        | The token cookie as the only proof, pages that the browser kept                                                                                                                                                                                |

**How it is checked**

- What a journey writes is read from PostgreSQL by an observer outside the application: fields, version, history and audit entries.
- Slow requests are held by locks in PostgreSQL. Where an answer is late or lost, Laravel's real answer is held or cut on the way. No answer is made up.
- Every answer that a browser gets is compared with the hand-written schemas, in all journeys. An unknown field or a changed value fails. Only the four fields that Laravel adds to a refusal in debug mode are left out.
- A journey that fails prints what each page showed and its last requests. The limit for a check is 15 s, because four tabs at a real Laravel need more than the usual five.
- The browser runs in the time zone of India, half an hour off the full hour from the server.

## T1 to T10

`src/scripts/check-api-surface.py` proves the side of the server with a client in Python. This is what the browser adds.

| ID  | What the browser adds                                                                                                                                                                                   | Where                              |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| T1  | A form for A, filled before another tab opened B and a Vue tab chose B, still writes to A only. The other tab writes to B                                                                               | `isolation`                        |
| T2  | No lead of A under B: with a read held in PostgreSQL, and with the answer for A delivered after B is open. The switch in one tab waits for the read of another                                          | `isolation`, 3 journeys            |
| T3  | The switch waits for the write, in the same tab and across tabs. One row in A. **In the same tab the result is not reported**, see below                                                                | `isolation`, 2 journeys            |
| T4  | A closed tab, a lost answer and a save slower than the client waits: complete or nothing, no second row, and the page finds out by reading again                                                        | `isolation`, `conflicts`           |
| T5  | Four tabs, two for A and two for B, add and read at the same time while Vue tabs choose workspaces: 16 leads, each once and in its workspace. The large number of requests stays with the Python client | `isolation`                        |
| T6  | A foreign workspace, an unknown one and a lead of another workspace look like unknown ones, word for word, and offer no form. Malformed headers cannot come from this client                            | `access`, `sign-in`                |
| T7  | A role reduced or a membership ended before a write: nothing is stored and the screen follows. Ended during a write: the write is stored first, then the workspace closes                               | `access`, 7 journeys               |
| T8  | The authenticator check waits for the slow read of another tab. Both tabs go on in one session. Invitation and Google steps are in Vue only                                                             | `isolation`                        |
| T9  | Signing out does not wait for a slow read or write. The late answer brings back no session, Back shows nothing private, and nothing private is in browser storage                                       | `isolation`, 2 journeys; `session` |
| T10 | Nothing: a browser cannot see database connections. The Python client proves it                                                                                                                         | –                                  |

## Left by task 5.3

- **Token cookie:** signing in and the authenticator check each bring another token, and each write sends the one of that moment. For this, the header `Sec-Fetch-Site` was removed on the way, so that Laravel had only the token to go by. Without the cookie Laravel refuses once, the typed text stays, and the next try is saved.
- **Back after signing out, from the browser's page cache:** proved in Chromium at both sizes. It is a real restore (`pageshow` with `persisted`). The page shows nothing private at that moment and asks Laravel again: the same person goes on, an ended session leads to sign-in, and another person gets their own workspace. If another tab signs out, Chromium gives the kept page up and loads it anew. **Not possible in WebKit:** Playwright's WebKit keeps no pages, so this journey reports `NOT RUN` there.
- **Hand-written shapes:** in one complete run 3,879 real answers of 30 kinds, all twelve requests of the client and their refusals, matched `contracts/answers.ts`. No difference was found.

## Commands and results

| Check                                                                                                                         | Result                                                 |
| ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `run.py`, all 58 journeys in Chromium and WebKit, at 1440x900 and 390x844, round 1                                            | 230 passed, 2 not run (page cache in WebKit), 0 failed |
| The same on a new stack, round 2                                                                                              | 230 passed, 2 not run, 0 failed                        |
| `test:browser --workers=2`, four projects, recorded answers                                                                   | 628 passed                                             |
| `pnpm test` in `apps/prm`                                                                                                     | 243 passed                                             |
| `format:check`, `check:links`, `check:workspace`, `check:contracts`, `typecheck`, `lint`, `test`, `build`, `check-secrets.py` | passed                                                 |

One round took 40 to 50 minutes. Earlier runs in WebKit found the fault below, a step without a time limit in the script (each journey now has two minutes), and checks that did not wait long enough for four tabs. One journey, "leaving with unsaved changes", failed once in WebKit right after signing in, before the failure report existed. It passed four times in a row afterwards, and in both rounds. The cause is taken to be the short limit, but was not seen.

## Faults found

| Fault                                                                                                                                                                                                                                                                                                                                                                                                                       | State                                                                                                                                                                  |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A promised message that never comes.** Leaving for another workspace while a lead is being saved said "You will see a message when that is known." A message never crosses to another workspace, on purpose, so a refused save was lost without a word                                                                                                                                                                    | Fixed for both forms: on the way out of the workspace the question says that there is no message and where to look. Two tests in `e2e/lead-form.spec.ts` failed before |
| **In WebKit a request without an answer never ended.** `src/lib/http/transport.ts` gave the signal only inside the `Request`. WebKit forgets that one when it collects garbage, a plain page without the app shows the same. The 20 s limit then did nothing and the form said "Adding…" for ever; a cancelled read went on, too, and a change of workspace waits for it. Unit tests and recorded answers could not show it | Fixed: the signal is given to `fetch` as well. A test in `e2e/lead-form.spec.ts` failed in both WebKit projects before and passed in Chromium                          |
| **Typed text is lost when the role changes.** Laravel refuses the save, the session learns of the new role and opens the workspace anew, and the form is gone. The same happens when the window gets the focus again, and also when the person gets **more** rights. Nothing wrong is stored                                                                                                                                | Fixed, see [below](#typed-text-after-a-change-of-role)                                                                                                                 |

## Typed text after a change of role

Date: 2026-12-27. Branch `revamp/5-role-change`, from `main` at `0396e766`. In `apps/prm` only; Laravel, Vue, contracts, CI and dependencies are unchanged.

**Rule:** if nothing but the role changed, an open form stays with what was typed. Every other change of the user, the workspace, its kind or experience, a lost membership and signing out start anew as before.

| Part                                                   | What it does                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lib/session/session.ts`                               | For another role the generation still rises and the cached data is still removed, so late answers are refused as before. `visit` rises with every other change of the workspace, but not with the role alone                                                                                                                             |
| `app/workspace-frame.tsx`, `lib/session/open-forms.ts` | A new generation draws the screens anew. Only a page with an open form stays, and only within the same visit. The list, and a page without an open form, start anew as before                                                                                                                                                            |
| Lead page                                              | Reads the lead again. Until that answer is here, nothing of the old reading stands behind the form. The form itself keeps the typed text and the details and version it last took over, including what a conflict showed. If Laravel cannot be asked, it stays, locked, until it answers. It closes if the new role may not see the lead |
| The three forms                                        | Cannot be saved until Laravel has said what the new role may do: then the read-only note, or saving again with the version it last took over. If Laravel cannot be asked, the form says so and offers "Check again"                                                                                                                      |
| A save that was under way                              | The form stays locked until it has ended, so that nothing is sent twice. Its answer is not shown: the form says that the role changed and that the result is not known                                                                                                                                                                   |

A form that was opened to add a lead and has nothing typed in it does not stay.

**Tests:** three new ones in `test/session.test.ts`; "only another role removes the data" and all other existing tests are unchanged. `e2e/role-change.spec.ts` has 29 tests with held answers. Against the app before the change, 25 of the 29 failed; those of the edit form failed there because of a mistake in the test, so they count only through the first planted fault below.

| Check                                                                                                                                                        | Result                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| `test:browser --workers=2` for `role-change`, `lead-form`, `lead-record`, `lead-list`, `workspace`, `shell`, `sign-in` and `messages`, one project at a time | 179 passed in each of the four projects, 716 in all |
| `format:check`, `check:links`, `check:workspace`, `check:contracts`, `typecheck`, `lint`, `test` (246 in the app), `build`, `check-secrets.py`               | Passed                                              |

**Size:** the first download has 197.7 kB of compressed JavaScript, before 197.6 kB. The proposed budget is 200 KB.

**Looked at** with temporary images, now deleted, at 1440x900 and 390x844: the edit sheet whose check failed, and the read-only form for a new lead. Nothing overlaps.

**Planted faults,** each alone in desktop Chromium, then removed:

| Fault                                             | Failed                                                                                                           |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Screens drawn anew for another role               | Unit 0, browser 16 or more                                                                                       |
| Cached data kept                                  | Unit 2, browser 6 or more                                                                                        |
| Generation does not rise                          | Unit 3, browser 6 or more                                                                                        |
| Late read accepted by the client                  | Unit 1, browser 0: removing the query already gives up its answer                                                |
| Result of a late save shown                       | Browser 6 or more                                                                                                |
| Form stays on any change                          | Browser 3                                                                                                        |
| Page stays without an open form                   | Browser 1                                                                                                        |
| Save offered before the answer for the new role   | Browser 3                                                                                                        |
| Save offered to a viewer                          | Browser 6 or more                                                                                                |
| Old lead shown behind the form                    | Browser 3                                                                                                        |
| Form stays although the role may not see the lead | Browser 1                                                                                                        |
| Submitting past the button, lead forms and dialog | Browser 0 at first, because the button already stops Enter. The test now also submits the form directly: 2 and 1 |

"Or more": the run was stopped after six failures.

**Security review** (2026-12-27, of `cf40a998`): safe to merge after two small corrections, both made here. The dialog of the next action stayed registered as open when its lead was gone, and could come back after a change of the role; its state is now cleared. The wording of C7 did not say which details a form keeps and how long. Nine tests were added to `e2e/role-change.spec.ts`: the two for the dialog failed before, and seven show that no other way of taking a form off the screen leaves it registered. `role-change` and `lead-record` then passed again: 55 in each of the four projects, 220 in all.

**Not verified:** partly typed dates and screen readers. The journeys against Laravel ran after the merge below.

### Together with the stage change from the list

Date: 2026-12-28. `main` at `fa6fbd90`, with [task 5.7](task-5-7-evidence.md), was merged into the branch. A running move is shown on top of the lead only when there is data of this role. The app needed no other change. The new tests therefore passed at once, and only the planted faults show that they can fail.

| New test, for a viewer and for an admin unless noted                               | What it shows                                                                                                                              |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| A move from the list is running, and a read of the list waits for its end          | The old stage stands there again, there is no message, and the late answer sends nothing                                                   |
| The menu is open, in the list and on the lead page                                 | It closes, nothing is sent, and there is no button until Laravel has answered for the new role                                             |
| "Move … back" is shown                                                             | The message goes before Laravel has answered                                                                                               |
| The edit form is open while the same lead is being moved                           | The typed text stays, the page behind it has the stage that Laravel says, and the late answer changes nothing                              |
| The order of the list, one test                                                    | It starts with the order of Laravel. After that a move keeps the rows, and returning later orders them anew                                |
| Three changes of the role while the screen hears nothing of the answers, one test  | The form stays, and the last role counts                                                                                                   |
| `test/lead-writes.test.tsx`: the role changes while a save gives up a running read | Nothing is read or cached for the new role. Without the second check in `reload()` of `api/writes.ts` it fails: a failed read stays behind |

**Between two drawings:** the session tells React at once, so each new role is drawn before the next answer can come. `Screens` compares visits and not single changes, so it would also be right if one were missed; no test can bring that about. A form counts as open once it has been drawn, and nobody can type in it before. If the lead is "not found" for a moment, the dialog of the next action goes, as decided in the review above.

**Planted faults,** each alone, then removed. The browser tests are the ten new ones, in desktop Chromium:

| Fault                                                              | Failed                                                                               |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| Moves of an earlier role still count as running                    | 4                                                                                    |
| The message stays when the role changes                            | 2                                                                                    |
| Cached data kept                                                   | 6                                                                                    |
| Page stays without an open form                                    | 3                                                                                    |
| Result of a late save shown                                        | 4                                                                                    |
| Second check in `reload()` missing                                 | Unit 1                                                                               |
| Request sent although the role changed while it waited             | Unit 2, browser 0: a read that was given up is not sent anyway                       |
| Form stays after one change of the role, but not after two at once | 0. Each change is drawn by itself, see above, so the test cannot show the difference |

| Check                                                                                                                                          | Result                                                                               |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `run.py` on one stack: the ten `access` journeys and "one who becomes a viewer" of `moves`, Chromium and WebKit, both sizes                    | 44 passed                                                                            |
| The same stack: all 66 journeys, Chromium at 1440x900                                                                                          | 66 passed                                                                            |
| `test:browser --workers=2`, all specs once                                                                                                     | desktop, phone and webkit-desktop 271 passed each; webkit-phone 270 passed, 1 failed |
| `role-change` after the correction of that test, desktop and phone                                                                             | 48 passed each                                                                       |
| `role-change` and `lead-move`, `--repeat-each=3`, webkit-phone                                                                                 | 339 passed                                                                           |
| The same, webkit-desktop                                                                                                                       | First run 328 passed, **11 failed**; second run 339 passed                           |
| `format:check`, `check:links`, `check:workspace`, `check:contracts`, `typecheck`, `lint`, `test` (261 in the app), `build`, `check-secrets.py` | Passed                                                                               |

- **The failure in webkit-phone** was a mistake in a new test: it changed the role while the session was still being checked, and the next return to the page joined that check. The test now returns once. All specs together did not run again after that.
- **The 11 failures in webkit-desktop** were in both specs, five of them in tests of task 5.7, and close together in time. Ten ran out of time at a first load, a click, or before the page existed; one still saw its form five seconds after "Save". Another session was building and testing on the same computer, and a load of 72 on 8 processors was seen during the run. The second run, with a load of 6 to 13, had none. That the load was the cause is likely but **not proved**. Hosted CI has not run.
- A new journey shows that text typed before the role was reduced can be saved with a later role.
- The first download has 196.9 kB of compressed JavaScript, `main` has 196.7 kB.

## Assumption / Open

- **T3 expects the result under A.** After a switch in the same tab nobody is told how the save ended. Whoever goes back to A sees it in the list.
- **A lead that moves up while someone pages.** With the order by last activity, a lead of a later page that gets a new activity stands above the pages already read. "Show more" does not bring it. The next reading of the list does, for example when the window gets the focus after 30 seconds.

## Planted faults

Each was put into the app alone, ran in desktop Chromium, and was removed again.

| Fault                                                                            | Failed in              |
| -------------------------------------------------------------------------------- | ---------------------- |
| A lead that comes twice is shown twice                                           | `list`                 |
| A refused cursor is not handled                                                  | `list`                 |
| The usual order of names turned round                                            | `list`                 |
| "Next action due" is not sent                                                    | `list`                 |
| Local time sent as UTC                                                           | `write`                |
| Money through a JavaScript number                                                | `write`                |
| A field missing in a schema                                                      | `write`                |
| The form takes a newer version silently                                          | `conflicts`            |
| A failed write is sent again by itself                                           | `conflicts`            |
| No question before leaving                                                       | `conflicts`            |
| A viewer gets the actions                                                        | `access`               |
| A malformed ID looks different from an unknown one                               | `access`               |
| All tabs share one workspace in the header                                       | `isolation`, T1        |
| Cached lists do not name their workspace, are not removed and late answers count | `isolation`, T2        |
| No lock across tabs                                                              | `isolation`, T2 and T8 |
| The switch does not wait for a running write                                     | `isolation`, T3        |
| Signing out only in the browser                                                  | `isolation`, T9        |
| The token of the first request is kept                                           | `session`              |
| A page from the page cache is not checked                                        | `session`              |

The cached lists were **not** found at first: the journey looked at B only after its list had come. It now looks while that list is held back, and fails. The journey with the late answer still passes with this fault, because the client also gives up the running read and waits for it before it switches.

No fault was planted in Laravel or PostgreSQL.

## Not verified

- A restore from the page cache in WebKit, see above, and a tab that a phone suspended.
- A browser that really sends no `Sec-Fetch-Site`. The header was removed on the way instead.
- An answer that refuses the lead list because of too many requests.
- Firefox, physical devices, screen readers and hosted CI. The journeys are not part of CI.
