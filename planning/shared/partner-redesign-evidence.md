# Partner workspace redesign: evidence

Scope: the [redesign plan](partner-redesign-plan.md) in the Vue application, under the [D51 exception](decisions.md#exception-to-r2-partner-workspace-redesign-in-vue-2027-01-02). One section per step. Nothing is deployed.

## B1: plain names, no dead cards (2027-01-02)

Branch `vue/partner-remove-placeholders`, from `main` at `d16c3583`. Frontend only: no route, server, permission or database change.

| Partner name before | Now |
|---|---|
| My leads | Leads |
| Contacts and reminders | Contacts |
| Onboarding requests | Onboarding |
| Automation and approvals, Automation preferences | Follow-ups |
| Private invoice drafts | Invoices |
| Manual payment records | Payments |
| Pilot entitlements | Plan |

- **Leads page:** the "Expected this month" and "Commissions earned" tiles, the "Today's next best actions" card and the Autopilot card are gone. They showed no data and their switches did nothing. The two cards are also gone from Professional's Client leads (P3). Open pipeline, Rewards earned and the brand partnerships stay.
- **Menu:** every entry stays. Inbox, Autopilot and Earnings remain marked "Soon", as the user decided while the step was built.
- **Other portals:** Professional keeps its own page names. Texts there that named a Partner page now name the Professional one, such as "Client leads" in the browser tab. Brand workspaces keep "Automation preferences" and "Pilot entitlements", which they can open from their settings.
- **Unchanged on purpose:** the server message about deleting a lead with onboarding history still says "Onboarding requests", because this step changes no server code.

### Checks

Run on 2027-01-02 on the local `weavdash` stack, with synthetic accounts.

| Check | Result |
|---|---|
| Component tests (`npx vitest run`) | 334 passed in 53 files |
| Types, formatting, production build, Markdown links | Pass |
| Browser, desktop and mobile Chromium, 31 spec files | 104 tests. 103 passed first time; `scheduled-delivery` timed out once on desktop while three groups ran together, then passed 3 of 3 |
| UI review | Two must-fix texts found and fixed: the "Start onboarding" dialog and the Professional browser tab. Three smaller ones fixed |
| By eye, Leads at 1440, 1024 and 390 px | No overflow. The partner card sits beside the board at 1440 and below it at 1024 |

- **Unrelated test fixed:** `BrandLeadVisibility.test.ts` expected the year 2026 in a date made from today, so it failed on `main` from New Year.
- **Left for B4:** the board still shows an "Automation unavailable" label, and its fifth column is still cut off.
- **Not verified:** WebKit beyond CI, screen readers and real devices.

## B2: one set of page parts (2027-01-02)

Branch `vue/partner-page-parts`, from `main` at `d16c3583`, with B1 merged in. Frontend only: no route, server, permission or database change.

- **New parts:** `PageHeading`, `ListLoading` and `StageMark` (five strands that fill as a lead moves forward, always beside the stage name).
- **New look for existing parts:** `page-parts.css` restyles buttons, fields, tables, badges, sections and empty messages, but only on a page that opts in with `wd-page`. A component test keeps every rule inside that scope.
- **First used on:** Brand sharing with its three dialogs, and the leads board (stage mark and loading list). Professional gets both, because it shares these files.
- **Board columns** are at least 166px wide, up from 150px, so that the mark, the longest stage name and its count fit.
- **Moved:** the list row ships with Home (B6) and the tab styling with Contacts (B7).

### Checks

| Check | Result |
|---|---|
| Component tests | 350 passed in 54 files |
| Types, formatting, production build, Markdown links | Pass |
| Browser, desktop and mobile Chromium, 12 spec files | 46 tests. 43 passed first time; `incentives` (desktop and mobile) and the portal sign-in test in `portals` (desktop) timed out while two groups and other checks ran together, then passed when run alone |
| Brand and admin pages | No style difference on Brand lead registrations, Brand requests and Platform accounts at 1440 and 390 px, measured before the review fixes, which stay inside `wd-page` |
| UI review | Two must-fix findings fixed: an open select no longer joined its list, and the stage mark could push the count out of a narrow column. Four of five smaller ones fixed |
| By eye | Leads at 1440 px and Brand sharing at 1280 and 390 px, in purple, without shared leads. Column headings measured at 1440 and 768 px: nothing cut off |

- **Left for B4:** the loading message sits inside the area marked busy, so a screen reader may skip it. This was so before B2.
- **Left for B10:** the Brand sharing table can overflow. This was so before B2.
- **Not verified:** WebKit beyond CI, screen readers and real devices.
