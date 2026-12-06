# Portal sidebar type and density

**Scope:** desktop sidebar and mobile drawer shared by Brand, Partner and Professional (`portal-shell.css`, `PortalNav.vue`, `PortalShell.vue`). UI-only; navigation items, permissions and behaviour unchanged. **Date:** 2026-12-06. **Base revision:** `fdee763`. **Confirmed:** owner approved the proposal mockup (2026-12-06).

## Change

| Property | Before | After |
|---|---|---|
| Item label | 15px / 500 | 14px / 500 (matches 14px body text) |
| Current item weight | 700 | 650 |
| Group heading | 12px, 0.06em | 11px, 0.08em |
| Item and Collapse icons | 20px | 18px |
| Row height, desktop sidebar with a fine pointer | 44px | 36px |
| Row height, drawer and touch screens | 44px | 44px (unchanged) |
| Collapse control | 14px, 44px | 13px; 40px with a fine pointer |
| Sidebar width | 288px | 256px |

**Content cap follow-up (Confirmed, 2026-12-06):** the owner noticed that the right-hand gap was wider than the gap from the sidebar on wide screens. With the 1600px cap the gaps were 32/96px at 1920 (32/64px with the old 288px sidebar). The cap is now 1664px (`--wd-portal-content-base`, which the collapsed calculation also uses), so both gaps are 32px up to a 1920px window, open or collapsed. The 2026-11-25 left alignment is unchanged, so wider windows (2560px: 32/672px) still add space on the right.

**Reason:** labels were larger than body text, and the Partner list (994px) scrolled on a 900px-tall laptop, hiding Finance. Desktop rows stay above the WCAG 2.2 AA 24px target minimum.

## Verification

| Check | Result |
|---|---|
| `npm run format:check:changed` | Passed (3 frontend files) |
| `npm run typecheck` | Passed |
| `npm test` | 51 files, 313 tests passed |
| `npm run build` | Passed |
| Browser: `partner-navigation`, `portal-home`, `professional-ui`, `appearance`, `portals`, `accessibility`, `brand-lead-visibility` (desktop + mobile), after rebuilding the local `app` image | 34 passed |

| Cap follow-up: format check, typecheck, build; browser `partner-navigation`, `portal-home`, `professional-ui`, `appearance`, `portals`, `portal-header`, `pipeline` (desktop + mobile) on the rebuilt image | Passed; 44 browser tests passed |
| Cap follow-up gaps (Home, My leads, Contacts) | 32/32px at 1024, 1440 and 1920; 32/32px collapsed at 1920; 32/672px at 2560 |

The Playwright JSON reporter could not write `src/test-results/results.json` (root-owned file); test results are unaffected.

## Visual inspection (Partner, owner)

| Viewport | Sidebar | List height / visible | Min row | Wrapped labels |
|---|---|---|---|---|
| 1440×900 | 256px | 813 / 780px | 36px | None |
| 1280×800 | 256px | 813 / 680px | 36px | None |
| 1024×768 | 256px | 813 / 648px | 36px | None |
| 390×844 drawer (touch) | Drawer | Scrolls | 44px | None |

At 1440×900 the list now shows through Finance; only the owner-only Pilot entitlements item needs scrolling (previously Finance was entirely hidden). The collapsed 72px rail keeps centred icons and the current-item highlight. Temporary screenshots were removed after inspection.

## Unverified

Brand light header and Professional were covered by browser journeys but not inspected visually. Not deployed to staging.
