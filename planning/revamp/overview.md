# Frontend rebuild: overview

**Confirmed (2026-12-15):** the user approved this plan. R3 and R13 were approved at gate G1 on 2026-12-19. Provisional and deferred decisions stay open: see [D51](../shared/decisions.md#d51--frontend-rebuild-in-react).

Start with [status](status.md) for progress and the list of files.

## Context

WeavDash is a creator–brand partner relationship platform on Laravel 13, PostgreSQL row-level security (RLS) and Vue 3 **through Inertia**. You want the frontend rebuilt from scratch in React, Vite and shadcn/ui, with a full UX redesign, in a Turborepo/pnpm monorepo that also holds a new Next.js marketing site. Laravel and PostgreSQL stay authoritative. The Vue app is frozen as a functional reference.

**Your answers (2026-12-15):** React is the first pilot/production frontend. The marketing site is built from scratch. Full parity is required, with the admin console last. Team management is designed now and built later.

## A1. What matters most

1. **There is no separate API today.** `routes/api.php` does not exist; `src/routes/web.php` serves Inertia pages. However, most controllers already return JSON when asked, with the same authorization and RLS. This is a bounded **API completion** job, not a backend rewrite.
2. **Five gaps block any SPA** (B4): no session/bootstrap endpoint, no JSON path for admin step-up, redirect-only workspace entry, redirect-only Google and invitation steps, and a media-kit enquiry form that JSON clients cannot submit.
3. **Errors have no machine-readable codes.** "Owner must pass MFA" and "operator must step up" return the same 403 text. Codes are required.
4. **Keep the current login.** Same-origin session cookies and CSRF protection fit the SPA. No tokens, no new auth provider, and Sanctum is not needed.
5. **The selected workspace is session-wide, and session saves can race.** Two tabs share it, and a slow response can undo a switch. Each database transaction is still consistent. The fix is a request-scoped workspace (R13, approved at G1 with conditions).
6. **No live Vue users exist.** Only staging runs, so cutover is a staging swap. Portals switch first; Vue admin stays at `/admin` until React admin is ready.

## A2. Recommended architecture

| Area | Recommendation |
|---|---|
| Repository | Convert this repository in place. Root pnpm/Turborepo workspace with `apps/prm`, `apps/web` and three packages: `ui`, `eslint-config`, `typescript-config` |
| Backend folder | Keep `src/` until Vue is removed, then rename to `backend/` in one dedicated change |
| API | Same controllers and services behind `/api/app/*`, JSON only, additive changes. How routes are registered is decided after spike S1 |
| Delivery | Feasibility spikes → foundation → prototype → **Lead Management vertical slice** → architecture gate → remaining modules |
| PRM app | React 19, Vite 8, TanStack Router, TanStack Query, React Hook Form, Zod. **No Redux or Zustand** |
| Marketing | Next.js App Router, fully static export, served by Nginx |
| Hosting | `weavdash.com` for marketing, `app.weavdash.com` for the app, API same-origin at `app.weavdash.com/api` |
| Design | Existing cream, purple, burgundy and mint identity; new structure built around work to do and partner relationships |

## H. Risks, assumptions and blockers

| Risk | Effect | Response |
|---|---|---|
| A path check is missed when routes are registered twice | A check fails open on `/api/app` | R3 conditions: replace every check, CI search, route sweep |
| Request-scoped workspace misses a session read | Work in the wrong workspace | Single accessor, search check in CI, T1–T10, tenancy review |
| Contract recording is not repeatable | Noisy or ignored checks | Spike S3 before relying on it |
| Slice passes but later modules differ (files, public forms, finance) | Late surprises | First slice of each wave takes its least familiar pattern |
| Parity is larger than it looks (19 modules, 3 XL) | Long programme | Waves with approval; placeholders dropped |
| Pilot waits for React (R12 open) | Later feedback | Prototype sessions as early validation; decide at G3 with measured effort |
| Two frontends during the transition | Double cost of backend changes | Freeze Vue; additive API only |
| Stale or cross-tenant data in the client | Trust and privacy | Workspace keys, cache generations, T1–T10; RLS remains the boundary |
| Session writes racing across parallel requests | Undone switch, lost flow state | Spike S2; R13; flow steps run alone |
| Recent major versions | Rework | C9 policy and spike S4 |
| Redesign drops a compliance rule | Consent, MFA or audit gap | Those rules are parity rows needing sign-off |
| Public repository | Exposure | Synthetic fixtures only; open security details stay in the private file |

**Assumptions:** `weavdash.com` is available for the marketing site and `app.weavdash.com` for the app; the product name stays WeavDash; English only at launch; the three experiences remain; this machine can run one full disposable stack at a time (8 cores, 9 GB memory).

**Blockers, by phase:** your approval (1), R3 and R13 at G1 (approved 2026-12-19), plan and review of task 5.1 (before 5.1 starts and merges), prototype approval (4), architecture approval (before 6), R12 at G3 (pilot planning), R11 (contact form only), marketing copy and legal text (7), production host and budget (after 10a).
