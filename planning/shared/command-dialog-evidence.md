# Command dialog in the Vue portals: evidence

Date: 2026-12-31. Branch: `vue/command-dialog`, from `main` at `8f8ffecd`. Status: complete locally; not deployed.

Scope: the React application's [command dialog](../../apps/prm/src/components/shell/command-menu.tsx) in the Partner, Professional and Brand headers of the Vue application, under the [D51 exception](decisions.md#exception-to-r2-command-dialog-in-the-vue-headers-2026-12-31). Frontend only: no route, endpoint, shared prop, schema or dependency changes.

## Behaviour

The header field is a button, "Search or go to". A click or Ctrl/Cmd K opens the dialog. The header no longer shows the current `q`; the list page's own filter does.

| Group | Partner | Professional | Brand |
|---|---|---|---|
| Recent (hidden once text is typed) | Last 6 pages, in memory only | Same | Same |
| Go to | Working sidebar destinations | Same | Same |
| Create (not for viewers) | Add a lead | Add a client, only with an active subscription | None |
| Workspace | Switch workspace, opens `/workspaces` | Same | Same |
| Search (last, once text is typed) | `/partner/leads?q=` | `/professional/leads?q=` | `/brand/lead-registrations?q=` and `/brand?q=` |

If the dialog is opened while another page is still loading, it closes when that page arrives.

## Files

- **New**, in `src/resources/js/features/portals/`: `commands.ts`, `recentPages.ts`, `CommandMenu.vue`.
- **Edited**, in `src/resources/`: `js/layouts/PortalShell.vue`, `js/features/portals/PartnerChrome.vue`, `js/features/portals/PartnerDashboard.vue`, `js/features/portals/portalNavigation.ts`, `js/composables/usePortalContext.ts`, `js/app.ts`, `css/portal-shell.css`.

## Verification

| Check | Result |
|---|---|
| `npm run format:check:changed` | Pass, 13 files |
| `npm run typecheck` | Pass |
| `npm test` | Pass, 53 files, 322 tests. An earlier run in two shards beside an image build had 10 five-second timeouts; none came back without that load |
| `npm run build` | Pass |
| `portal-header.spec.ts`, desktop and mobile | 6/6 pass (Chromium), axe included |
| Related browser specs | 24/24 pass (Chromium, desktop and mobile): `partner-navigation`, `portal-home`, `pipeline`, `professional-ui`, `accessibility`. Playwright still exited with 1, because `src/test-results/results.json` belongs to root and its report could not be written |
| Visual inspection | All three portals in Purple and Burgundy at 1440, 768, 599, 390 and 320px: no horizontal overflow, and no control covers another. Beside "+ Invite partners" on phones the field shows only its icon. At 320px the Partner and Professional label is cut to "Search or …". Found and fixed: an empty gap under a short result list. Captures deleted |
| `ui-reviewer` | Five findings, all fixed: Invite covered the field on Brand phones; error pages were remembered as recent; a filtered Brand roster was remembered without its filter; a press on a group heading took the focus from the field; a held Ctrl K opened and closed the dialog. The review read the code only and was not repeated after the fixes |

The browser runs used the local `weavdash` stack: its app image built from this branch, with the final assets copied in.

## Not verified

- WebKit was not run locally.
- Screen readers were not tested.
- The on-screen keyboard of a real phone may cover the lower rows of the list.
