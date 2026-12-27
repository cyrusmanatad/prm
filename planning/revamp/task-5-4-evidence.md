# Task 5.4 evidence: shell, sign-in, guards and workspace switch

Date: 2026-12-27. Branch `revamp/5-4-shell`. Rules: [D2 to D4](design.md), [C2, C4, C5 and C8](architecture.md), [C6 and C7](api-and-security.md).

## Scope

In `apps/prm` only. No dependency was added; Laravel, Vue, contracts and CI are unchanged.

| Part of `apps/prm`      | Content                                                                                                                      |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `src/components/shell/` | Sidebar, page bar, phone bar, workspace switcher, command menu, account menu, focus and title of a page                      |
| `src/features/session/` | The start page `/`: sign-in, authenticator or recovery code, steps that only Vue has, workspace choice; closed workspaces    |
| `src/lib/session/`      | Checked return path, sign-out that leaves the page first, the workspace that a refusal is about                              |
| `src/app/`              | Guard of `/w/<id>`, error and not-found pages, address after a session ends, page for Brand workspaces                       |
| `vite.config.ts`        | `/api/app` goes to `PRM_API_TARGET`, by default `http://localhost:8000`, in dev and preview                                  |
| `live/`                 | `python3 apps/prm/live/run.py node apps/prm/live/journeys.mjs chromium webkit` checks the build against a disposable Laravel |

## Commands and results

Node 24.18.0 and pnpm 11.29.1, frozen install.

| Check                                                                              | Result                           |
| ---------------------------------------------------------------------------------- | -------------------------------- |
| `pnpm check:links`, `check:contracts`, `check:workspace`, `format:check`           | Pass                             |
| `pnpm typecheck`, `lint`, `test`, `build`, each with `--force`                     | Pass. The app has 193 unit tests |
| `python3 src/scripts/check-secrets.py`                                             | Pass                             |
| `pnpm --filter @weavdash/prm test:browser`, Chromium and WebKit, desktop and phone | 192 passed                       |

**Size:** 195.6 kB of compressed JavaScript in the main file and 3.4 kB in the entry file, before the lead screens, which load on demand. Without this task the main file has 152.0 kB. The proposed budget is 200 KB for the first signed-in load.

## Real Laravel and PostgreSQL

A disposable Compose project with synthetic accounts, removed afterwards with its volumes, images and files. 12 journeys passed in Chromium and in WebKit, at 1440x900:

- Owner (with authenticator), admin, manager, member and viewer: sign in at a lead address and arrive there, switch, Back and forward, reload, two tabs on different workspaces, sign out in one tab. Both tabs end, no session row is left, and Back shows nothing.
- A member with an authenticator, a wrong code and a recovery code, and a person with one workspace.
- Suspended account, wrong password, lockout and request limit.
- Unverified email and an owner without an authenticator: the Vue pages they are sent to exist.
- A workspace of others, an unknown and a malformed ID, a suspended workspace, and a membership revoked while the workspace is open and given back.
- Another person signs in after a session ended: they arrive in their own workspace. The Brand page opens the Vue application there.

## Planted faults

Each was put in alone and removed again. Browser tests ran in desktop Chromium.

| Fault                                                 | Failing tests: unit | browser |
| ----------------------------------------------------- | ------------------- | ------- |
| Return path accepts any address                       | 35                  | 0       |
| Return into a workspace that the person does not have | 0                   | 1       |
| Screens shown before their workspace is open          | 0                   | 10      |
| Authenticator check does not close workspaces         | 1                   | 2       |
| A lost workspace is asked for again by itself         | 0                   | 3       |
| The page is kept after signing out                    | 1                   | 0       |
| Back to the start page signs out again                | 0                   | 2       |
| Password stays after a refusal                        | 0                   | 4       |
| Focus stays behind on a new page                      | 0                   | 14      |
| A viewer is offered to add a lead                     | 1                   | 2       |

With the first fault the browser tests still pass, because the start page also checks the workspace of the address. An eleventh change, returning the address as it was written after it passed the same checks, made no test fail.

## Screens

Looked at in 1440x900, 1024x800 and 390x844, with both accents, the menus open, the narrow sidebar and the offline notice. No screenshots are kept. The lead screens were still placeholders. axe finds nothing on these pages at 320 to 1440 px, except that an open menu stands outside the landmarks, which is how Radix places it; that one rule is off while a menu is open.

## Choices to confirm

- **One start page.** Sign-in and the steps after it have no addresses of their own. The session decides what `/` shows.
- **Return path.** Only `/w/<id>` pages, kept only when a session ends by itself, and used only if the person has that workspace.
- **Name of a page.** Title, breadcrumb and recent pages come from the one `h1` of a screen.
- **Sign-out leaves the page first**, so that a page with unsaved changes can ask. If it fails, the person is told that they are still signed in.
- **"New" is hidden from viewers** by role, because the session has no field for it. Laravel decides in any case.
- **Brand workspaces** show a page that leads to the Vue application.
- **Kept in the browser:** the width of the sidebar, and scroll positions for the tab.

## Assumption / Open

- No document says what the navigation shows for destinations that React does not have. Only Leads or Clients is shown.
- The web server must send the Vue addresses to Laravel on the same origin. The development proxy does it for `/api/app` only.
- "Lead redirects tested" in the [roadmap](roadmap.md) (task 5.4) is not built: which old address leads where is not decided.
- The size leaves about 1 kB of the proposed budget.
