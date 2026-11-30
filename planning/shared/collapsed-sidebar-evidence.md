# Collapsed sidebar width evidence

**Scope:** portal shell page width when the desktop sidebar is collapsed (user request, 2026-11-30). Branch `ui/collapsed-sidebar-width`, based on `a7ced19`. Local stack only; not deployed.

## Changes

| Area | Before | After |
| --- | --- | --- |
| Page width (all portal pages, 1024px and up) | Content capped at 1600px, left-aligned. Collapsing the sidebar (288px → 72px) left an empty 216px band on the right of wide screens. | While collapsed, the cap grows by the space the sidebar released (`calc(1600px + sidebar − collapsed)`), so the right edge stays where it was with the sidebar open. |
| My leads pipeline | `.wd-pipeline` kept an older standalone 1200px cap, so the board stopped short of the Autopilot rail. | Inside portal pages (`.wd-portal-page .wd-pipeline`) the cap is removed, as Professional pages already did, and the page container decides the width. The standalone pipeline page is unchanged. |

File: `src/resources/css/portal-shell.css` (CSS only).

## Verification

Run 2026-11-30 with the app image rebuilt from the branch.

- **Measured at 1920×900, expanded → collapsed:**
  - Home, My leads, Contacts and Media kit: content width 1600 → 1816px, with the right edge unchanged at 1888px and no horizontal scroll.
  - The My leads pipeline card: 1171 → 1387px at 1920px, and 940px collapsed at 1440px. It fills its column next to the Autopilot rail.
- **Browser journeys:** `pipeline-drag pipeline-filtering portals portal-home portal-header partner-navigation professional-ui`, desktop and mobile, `--workers=1`: 33 passed and 1 failed. The failure was mobile `portals.spec.ts:36` (the Partners table region was not found yet); it passed when re-run alone. The change does not apply below 1024px.
- **Visual check:** Home and My leads at 1920 and 1440px, collapsed and expanded; captures inspected and deleted.

**Unverified:** WebKit; Brand portal pages not inspected by eye (same shell rule); staging.
