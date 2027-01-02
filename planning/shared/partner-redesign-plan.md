# Partner Workspace Redesign Plan (Vue)

Status: **Confirmed (2027-01-02)**, written against `main` at `d16c3583`. The user approved the plan with the recommended answers P1 to P7 ([decision](decisions.md#exception-to-r2-partner-workspace-redesign-in-vue-2027-01-02)) and then asked to continue through all steps. Results are in the [evidence](partner-redesign-evidence.md).

## What was asked

- **Confirmed (2027-01-02):** the redesign is built in the Vue application in `src/`. The React rebuild stays on hold.
- **Confirmed (2027-01-02):** plan design B for every Partner page first, then design C for Home, Leads and the Brand page. No code yet.
- **Reference:** the private Claude Design canvas "WeavDash Partner workspace: design comparison" ([brief](../revamp/task-prompts/partner-design-audit.md)). A is the current app, B the refined version and C the reimagined version.

Design C for the lead record, Payments and the top menu was recommended but not selected. Those pages stay on B. Adding them later needs a new go-ahead.

## Decisions

P1 to P7 are **Confirmed (2027-01-02)** as recommended. P8 is **Assumption / Open**.

| # | Question | Recommendation | Needed before |
| --- | --- | --- | --- |
| P1 | May these pages be built in Vue although [D51](decisions.md#d51--frontend-rebuild-in-react) R2 freezes it? | Yes, for this plan only, recorded as an exception like the command dialog | Any step |
| P2 | B departs from older approved Partner layouts: the exact reference UI and five columns (D21, D22), the coloured header (D23), the lead drawer (D24) and the greeting on Home (D47). Replace them? | Yes, for the Partner portal only. Keep their business, sharing and privacy rules | Any step |
| P3 | Nine work pages (Leads, Contacts, Onboarding, Brand sharing, Templates, Follow-ups, Invoices, Payments and Media kit) use the same files in the Professional portal. Does Professional get the new look on those pages? | Yes, with its own words, its own menu and its own Home. Two versions of each page would double the upkeep | B4 |
| P4 | How does publishing a media kit ask for consent? | A dialog that lists what becomes public, instead of the tick box. The server keeps requiring consent | B11 |
| P5 | C lets you change a lead's stage with one click. A Brand sees the new stage of a shared lead at once. Ask first? | Confirm only when the lead is shared. Private leads change at once, with Undo in the message | C2 |
| P6 | C's Home names the next step of each lead, but a lead stores only a date | Use the earliest open reminder linked to the lead. It already has a title and a done mark, so the database does not change | C2 |
| P7 | Any change to a lead, even a note or "Next week", discards its approved message, and a waiting message must be saved again ([contract](../m5/approval-basis-contract.md)). Keep this rule when Home shows messages? | Keep the rule. Warn before "Next week" on a lead that has a message | C3 |
| P8 | R12 says the M6 pilot provisionally runs on React, which is on hold. Does the pilot run on Vue? | Decide before M6 pilot acceptance. This plan works either way | Not blocking |

## How the work is organised

- One step is one pull request: branch from the latest `origin/main`, merge when CI is green, then clean up.
- Steps run in the order shown, because most of them touch the same shared styles. Only independent pages (marked "can run beside") may run at the same time, in separate worktrees.
- Nothing is deployed by this plan. Between steps, `main` holds a mix of old and new pages, so staging should wait until all B steps are merged, unless the user approves an earlier rollout.
- No step changes the database. If one turns out to need it, work stops and the user is asked.
- Each step can be undone by reverting its pull request, since no stored data changes.

**Size** compares the steps with each other. It is not a time estimate.

## Part 1: design B

| Step | Result | Main files | Server | Size |
| --- | --- | --- | --- | --- |
| B1 | Plain page names; no dead cards on Leads | `portalNavigation.ts`, `PartnerDashboard.vue` | None | S |
| B2 | One set of page parts | `components/`, one new style file | None | M |
| B3 | New frame: short menu, phone bottom bar | `PortalShell.vue`, `PortalNav.vue`, `portal-shell.css` | None | M |
| B4 | Leads: board fills the page, plus a table | `PartnerDashboard.vue`, `PipelineBoard.vue`, `PipelineColumn.vue` | None | L |
| B5 | Lead record as a full page | `LeadManager.vue`, `EntryFields.vue` | None | L |
| B6 | Home: work first | New Partner view beside `HomeView.vue` | None | M |
| B7 | Contacts and Reminders as two tabs | `Crm.vue` | None | M |
| B8 | Follow-ups, Schedules and Templates together | `Automation.vue`, `features/automation`, `OutreachTemplates.vue` | None | L |
| B9 | Onboarding as one list | `OnboardingAdmin.vue` | None | M |
| B10 | One page per Brand | New page; parts of `BrandSharing.vue`, `features/campaigns`, `features/incentives`, `features/enablement` | New read-only page address | L |
| B11 | Media kit with folded sections | `PublicPresence.vue`, `features/media-kit` | None | L |
| B12 | Money: Invoices and Payments as tabs | `Invoices.vue`, `Payments.vue`, `FinanceLayout.vue` | One more figure on Invoices | M |
| B13 | Settings in one place | `WorkspaceScreen.vue`, `AccountAppearance.vue`, `Entitlements.vue`, `PrivacyExports.vue` | To confirm | L |
| B14 | Remove old styles, final check | `foundation.css`, `portal-theme.css`, `records.css` | None | M |

### B1. Plain names, no dead cards

- **Confirmed (2027-01-02):** Inbox, Autopilot and Earnings stay in the Partner menu, marked "Soon". The user decided this while B1 was being built.
- Remove the two "Unavailable" tiles, the "Today's next best actions" card and the switched-off Autopilot card from My leads.
- Give pages plain names: Leads, Contacts, Follow-ups, Onboarding, Invoices, Payments and Plan. Addresses do not change, so emailed links keep working.
- The Brand portal's "Payouts" entry is out of scope.

This step has the best ratio of value to risk and could be released alone.

### B2. One set of page parts

- Extend existing components first: `Button`, `FormField`, `DataTable`, `TabNav`, `StatusBadge`, `ContentSection`, `EmptyState`, `ConfirmationDialog`.
- Add only what is missing: page heading with actions, five-strand stage mark, and a list-shaped loading state. The list row with one action ships with Home in B6, and the tab styling with Contacts in B7, where each is first used.
- Use the `--wd-*` tokens, so the Burgundy choice keeps working.
- Each new part ships with its first real use and component tests.
- New parts apply only where a page opts in. The Brand portal and the admin console must look the same before and after.

### B3. New frame

- **Assumption / Open:** where Inbox, Autopilot and Earnings go in this shorter menu. They stay until the user decides.
- Light sidebar: Home, Leads, Contacts, Follow-ups, Onboarding, Brands, Media kit, Money, then Settings. The workspace name at the top holds switching, new workspace and sign out.
- Phone: bottom bar with Home, Leads, Follow-ups, Brands and More.
- Until B10, B12 and B13 exist, Brands opens Brand sharing, Money opens Invoices and Settings opens Workspaces. Campaigns, Incentives, Enablement, Payments and Templates stay reachable through a small link row on those pages. No page may become unreachable.
- Money stays hidden from people who do not own the workspace.
- Keep the command dialog, the skip link, the remembered collapsed state and the "paused" and "subscription" notices.

### B4. Leads

- Heading with the open total per currency, then search, Due now, and Board or Table.
- Five columns fit at 1280 px. Repeat clients and lost leads sit below. Phones show a list.
- Keep dragging, keyboard moves, filters in the address, paging and the sharing step when adding a lead.
- Rewards earned moves to the Brand page in B10. Until then it stays as one line, so the figure is never lost.

### B5. Lead record

- A full page instead of the drawer, at the address already used today (`/partner/leads?entry=…`). No new route, and old links keep working.
- Order: next step, what happened, then contact, note, onboarding and sharing at the side. Editing opens in a dialog.
- Keep stale-version messages, logged replies, snooze, linked contacts, delete, and the read-only view for viewers.

### B6. Home

- Heading such as "Four things need you today", then one list: reminders, due leads, answers to check and messages to check.
- Reminders offer "Done". Leads offer "Next week" and "Open". Messages open Follow-ups, because Home only knows how many wait.
- Leads without a reminder read "Next action due". The app must not invent a step name.
- A separate Partner view, so the Brand and Professional Home pages do not change.

### B7. Contacts

- Two tabs. Email addresses never break inside a word, and repeated lead notes go.
- **Draw first:** selecting several rows and bulk actions are not in the design yet. Keep them, with export, sorting and the done box.

### B8. Follow-ups

- Tabs: To check, Schedules, Templates. The whole message is visible before Approve. Approve and Send stay two confirmed steps.
- **Draw first:** writing a new message, downloading it as a file, and email history.
- Notices and timezone stay on this page until B13. Emails link to `/automation`, so that address must keep working.

### B9. Onboarding

- One list of all requests with who is waiting for whom. Opened answers sit beside the decision. Accepting still warns that it closes the request.
- Include the three steps per request (invited, answered, accepted) from C, as recommended in the comparison. They use data the page already has.
- Keep versions, documents, corrections, one-time links, renew and revoke.

### B10. One page per Brand

- New read-only address, for example `/partner/brands/{partnership}`, with tabs for shared leads, briefs, rewards and setup.
- The data already exists in `LeadRegistrations`, `Incentives`, `PartnerSetup` and the campaign query, and each already carries the partnership. The new page reads through those services and adds no new permissions.
- Build each tab as its own component. C1 then reuses them in a different layout.
- Old addresses keep working. The Brand side of Campaigns, Incentives and Enablement uses the same page files and must not change.
- Professional has Brand sharing but no campaigns, incentives or setup, so it keeps its current page.
- **Draw first:** contract upload, the shared profile, and ended partnerships.

### B11. Media kit

- Sections fold, and the preview stays visible on wide screens. Publishing follows P4.
- Keep templates, starter text and its publish block, image checks, hidden sections, lead links, the enquiry switch and "Take offline".
- The public page visitors see does not change.

### B12. Money

- One page heading with two tabs at the existing addresses. Late invoices come first, then amounts still to receive.
- The notice "PHP 15,000 is not matched" on Invoices needs a figure that only Payments has today. It is an owner-only read of the existing payment summary.
- Keep splitting one payment over several drafts, corrections, reversals with a reason, void history and totals per currency.
- Invoices do not link to leads, because no such link is stored.

### B13. Settings

- One Settings area inside the portal frame: Workspace, Sign-in and security, Appearance, Notices and timezone, Details and payouts, Plan, Your data.
- These pages serve every portal and also people without a workspace, so they must keep working outside the Partner frame.
- **To confirm during the step:** whether the pages can sit in the Partner frame without changing what the server sends. Password checks, two-step sign-in and logged reveals are not touched.
- The Plan entry stays hidden until a plan is assigned.

### B14. Clean up

- Remove style families that no page uses any more, one family at a time, after searching for every use.
- Check all Partner pages again, and the Brand, Professional and admin pages for unwanted changes.

## Part 2: design C for three pages

C keeps B's menu and parts. Only the content of these pages changes. Recommended order: Brand page, Leads, Home, from least to most new work.

| Step | Result | Server | Size |
| --- | --- | --- | --- |
| C1 | Brand page on one screen | None, it reuses B10 | S |
| C2 | Leads as threads | Stage order and next step per lead | L |
| C3 | Home with the first task open | The user's own waiting messages | L |

- **C1:** rewards first, then briefs that open in place, with what the Brand sees and setup at the side. Long lists show five rows and "Show all". The tabs from B10 go.
- **C2:** one line per lead that runs to its stage. It becomes the first view and the table stays. The board stays as a third view until early users show whether they need it. Today the list arrives 25 at a time, newest first, so ordering by stage needs a server change that keeps the old order for existing callers. Stage changes work by keyboard and say the new stage aloud. P5 and P6 apply.
- **C3:** the first task is open with its message. Approving and sending reuse today's actions, with both confirmations. Messages belong to the person who wrote them, so Home may read only the signed-in person's own messages. Viewers see none. P6 and P7 apply.

**Avoiding double work:** B4, B6 and B10 keep data loading and dialogs apart from layout. C then replaces only the layout. If the user prefers, B6 can be skipped in favour of C3, at the cost of an old-looking Home until then.

## Checks for every step

Rules are in [AGENTS.md](../../AGENTS.md) and the `verify-change` skill.

- **Level 2** for every step. B10, B12, C2 and C3 also need a tenancy review, because they change what the server reads. If a step touches permissions, privacy or the database, it becomes Level 3 with its own plan. A UI review covers every step.
- **Always:** formatting, types, component tests, build, desktop and mobile browser tests, keyboard and focus, the automatic accessibility check, and both accent colours at 1440, 1280, 768 and 390 px.
- **Roles:** check owner, member and viewer. The design comparison covered only the owner.
- **Tests first** for server reads, including another workspace, another person in the same workspace and a viewer, on real PostgreSQL.
- **New addresses** also pass the route and API surface checks, which compare the web and `/api/app` routes.

| Step | Existing tests most likely to need changes |
| --- | --- |
| B1, B3 | `PortalNavigation`, `PartnerShell`, `PortalCommands`, `partner-navigation`, `portal-header`, `portals` |
| B4, B5 | `PipelineBoard`, `PipelineDue`, `PipelineMoney`, `PipelineMove`, `LeadDrawer`, `LeadActivity`, `pipeline*`, `logged-reply` |
| B6, C3 | `Home`, `portal-home`, `HomeVisibilityTest` |
| B7 | `Crm`, `crm` |
| B8 | `Automation`, `OutreachTemplates`, `OutreachMerge`, `automation`, `follow-up-drafts`, `approval-basis`, `outreach-templates` |
| B9 | `OnboardingAdmin`, `onboarding*` |
| B10, C1 | `PartnerIncentives`, `PartnerSetup`, `campaigns`, `incentives`, `enablement`, `brand-lead-visibility` |
| B11 | `MediaKit`, `media-kit-templates`, `kit-enquiries` |
| B12 | `Finance`, `finance` |
| B13 | `WorkspaceScreen`, `AccountAppearance`, `Entitlements`, `appearance`, `owner-mfa`, `privacy-*` |
| C2 | `PipelineBoard`, `pipeline*`, `PipelineRoleTest`, `ApiLeadsTest` |

A test may change because a name or place changed on purpose. A test that protects behaviour must keep its meaning.

## Main risks

- **Other portals change by accident.** Most Partner files are shared. B2 makes new parts opt-in, and every step checks Brand and Professional.
- **A feature disappears.** The comparison does not draw everything. "Draw first" items must be designed and shown to the user before their step starts.
- **The React rebuild drifts.** Its prototype will no longer match the Vue app. If React resumes, its [parity register](../revamp/parity.md) needs an update first.
- **M6 competes for time.** Screen-reader, zoom and Safari reviews should follow the redesign, or they must be repeated.

## Done when

- Every Partner page uses the new parts, and nothing that works today is missing.
- No page shows "Unavailable" or a control that does nothing. The menu entries marked "Soon" stay until the user decides otherwise.
- The checks above pass for every step, and evidence is recorded in `planning/shared/partner-redesign-evidence.md`.
- The user has looked at the result locally at the end of Part 1 and after each C step.

Still unverified at that point: real creators, screen readers and Safari on real devices.
