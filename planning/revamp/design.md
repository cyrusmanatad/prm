# Frontend rebuild: design

Source: the plan approved on 2026-12-15. Section codes (B4, C6 and so on) are kept so references work across files; [status](status.md) maps them.

**Approved at gate G2 (2026-12-24):** R9, the navigation, the lead record, the relationship thread and the workflow changes listed in the [decision](../shared/decisions.md#gate-g2-decision-2026-12-24). It takes precedence where this page differs.

## D1. Direction

**Keep:** cream, ink, purple default with optional burgundy, mint, sand, stage colours, Bricolage Grotesque, Manrope and the woven logo.

**Change:** the product should read as a working desk for relationships, not a grid of metric cards.

- **Work first.** Home opens with what needs a decision. Figures support it.
- **One signature element: the thread.** Each lead or partnership has a single timeline joining stage changes, messages, onboarding, sharing, campaigns and rewards. It draws on the woven logo and answers "where are we with this brand?". First release uses data that endpoints already return.
- **Colour has a job.** Accent marks primary action and current place; mint marks progress; stage colours mark stage only. Surfaces stay calm.
- **Rows before cards.** Use cards only for separate objects.
- **Plain, honest copy.** No invented figures and no placeholder modules.

## D2. Information architecture

| Partner and Professional | Brand |
|---|---|
| **Home** (attention queue; Hub merged in) | **Home** (decisions waiting) |
| **Leads** (board, table) | **Partners** (roster; record tabs: overview, leads, campaigns, rewards, setup) |
| **Contacts** | **Leads** (registered by partners) |
| **Follow-ups** (due, drafts to approve, schedules, templates) | **Campaigns** |
| **Onboarding** | **Rewards** (offers, claims to review) |
| **Brands** (connections, shared leads, campaigns, rewards, setup) | **Setup reviews** (contracts, payout changes) |
| **Media kit** (kit, lead links, enquiries) | |
| **Money** (invoices, payments; owner) | |

Settings holds account, security, workspace, plan, privacy and support access. Professional keeps its own wording, such as Portfolio and Clients. Programme areas stay hidden for Professional, as today.

## D3. Interaction model

- **Shell:** light collapsible sidebar with the workspace switcher on top, a slim page bar, and a bottom bar with four destinations on phones.
- **Records:** every record has its own URL and page. Lists open a quick side view that can expand. This replaces the overloaded lead drawer.
- **Sheets** for short edits in context, **dialogs** for decisions, **pages** for long forms.
- **Command menu** (Ctrl/Cmd K): navigation and create actions at first. Cross-record search needs a backend endpoint (optional).
- **Notifications:** Home is the action inbox; toasts only confirm results. A notification centre is later work because no endpoint exists.
- **AI:** no AI features exist. Reserve a pattern with visible reasons, editable output and explicit consent (D08), and build nothing yet.
- **Admin:** same system at higher density, clearly labelled, with step-up status visible.

## D4. Shared design system (`@weavdash/ui`)

| Token | Definition |
|---|---|
| Colour | Brand values → semantic roles (`background`, `surface`, `primary`, `success`, `warning`, `danger`, `stage-*`). Accent by `data-appearance`, as today |
| Type | Bricolage for display, Manrope for text; 12, 14, 16, 20, 28, 40; tabular numbers for money |
| Space, radius | 4 px scale; radius 6, 10, 16 |
| Elevation | Borders first; shadow only for floating layers |
| Breakpoints | 640, 768, 1024, 1280 only |
| Motion | 120–200 ms for state change; respects reduced motion |
| Targets | WCAG 2.2 AA; 44 px on touch, 36 px with a fine pointer |

- **Shared:** button, input, select, checkbox, dialog, sheet, menu, tooltip, badge, tabs, field, logo, fonts, typography.
- **App-only:** data table, board, timeline, shells, session-aware parts.
- **Compatibility:** no router, environment, data or auth imports. Links use `asChild`. Interactive files declare `"use client"`; static ones stay server-safe. CI builds `ui` in both Vite and Next.
- Dark mode is not in scope, but semantic tokens keep it possible.

## D5. Skills

- **Available and relevant:** `ui-ux-pro-max` (manual only; accessibility and UX checklist, not palettes), the `ui-reviewer` and `tenancy-reviewer` agents, and `verify-change`. The artifacts server also offers a design guide.
- **Not installed:** design-taste, React, Next.js or shadcn-specific skills. Any addition is your choice, after reviewing its source.
- `ui-reviewer` describes the Vue system and needs updating in Phase 2.

## D6. Interactive prototype

`apps/prototype`: a static Vite app using the real `@weavdash/ui` and in-memory synthetic data. It has no network access to Laravel.

**What is kept and what is not**

| Class | Where it lives | After approval |
|---|---|---|
| Design-system components | `packages/ui`, production standard from the first commit | Kept; already reviewed and tested |
| Shell and layouts | `apps/prototype/src/layouts`, presentational: data and links passed in | **Candidates.** Moved to `apps/prm` after engineering review |
| Screens | `apps/prototype/src/screens` | Reference. Parts may be nominated; nothing moves by default |
| Mock data and simulated behaviour | `apps/prototype/src/mock` | Never moves. The PRM uses recorded fixtures |
| Experiments | `apps/prototype/src/experiments/<topic>` | Losing options deleted once the decision is logged |

**Promotion review:** strict types, no mock imports, all states handled, keyboard and axe tests, permissions from context, no copied business rules, within budget, UI review passed. It moves in its own pull request. Lint stops `apps/prm` importing from the prototype. The prototype is removed at G3, when the slice replaces it as the reference.

| Covered | Alternatives to compare |
|---|---|
| Shell, switcher, all three experiences | Sidebar versus slim icon rail with top bar |
| Partner and Brand Home | Attention queue first versus balanced overview |
| Leads board and table; lead record | Full page with side view versus drawer only |
| Partner record, reward claim and approval | Tabs versus one long timeline page |
| Onboarding: owner and client sides | Single page versus steps |
| Invoice and payment allocation | – |
| Media kit editor; Team screen (concept) | – |
| Empty, error, conflict, paused and read-only states | – |

A control panel switches experience, role, data volume and state. It runs locally and, if you approve, on an access-protected staging address. **Gate G2:** you complete the scripted tasks at desktop and 390 px and approve in writing. You decide separately on R9, the navigation in D2, the lead record layout, the relationship thread and any other workflow change. Unapproved changes fall back to current behaviour. No production screens start before that.
