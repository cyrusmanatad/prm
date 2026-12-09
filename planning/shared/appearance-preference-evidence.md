# Personal accent color — implementation evidence

Date: 2026-11-24. Baseline: `2a161c2` (`feat/portal-navigation-home`, PR #95) plus uncommitted working tree on local branch `feat/appearance-preference`. Scope: [handoff](appearance-preference-handoff.md). Not committed, not deployed; no staging or live data touched.

## Delivered

- **Persistence:** migration `2026_11_29_000001_add_account_appearance` adds `users.appearance varchar(16) NOT NULL DEFAULT 'burgundy'` with `users_appearance_check` (`burgundy`, `purple`). A constant default, so existing rows need no rewrite. SQLite (identity tests) gets the same column without the check. No new table or settings service.
- **Endpoint:** `GET|POST /account/appearance` (`Account\AppearanceController`) inside the existing `auth` + `verified` group, so the global suspension, closure and owner-MFA middleware apply unchanged. CSRF via the web stack; throttled `20,1`. Validation uses `Rule::enum(App\Enums\Appearance)`. The target is always the session account; submitted `id`/`user_id`/profile fields are ignored and only `appearance`/`updated_at` change. On PostgreSQL the write runs in `TenantContext` (actor only), taking the account's privacy access barrier like other account writes.
- **Shared value:** `HandleInertiaRequests` shares `appearance` from `Appearance::for($request)`: the account's normalized value, or Burgundy for guests, unknown values and the shared/public pages (`/join`, `/partnerships/accept`, `/onboarding*`, `/lead`, `/kits/*`). `app.blade.php` writes the same allowlisted value to `<html data-appearance>`, so the first paint is correct before hydration. `syncAppearance` (registered in `app.ts`) applies the prop from every Inertia server response (`router.on('success')`), including sign-out and account changes. It ignores responses that omit the prop (partial reloads) and history restores, so Back after a save cannot bring back the old accent. No browser storage is used.
- **Tokens:** new `resources/css/appearance.css` (unlayered) overrides one set of tokens under `:root[data-appearance='purple']`: `--wd-brand`, `--wd-brand-hover`, the new `--wd-brand-soft`/`--wd-brand-wash`/`--wd-brand-wash-strong`, the shadcn `--primary`, and Tailwind `--color-brand`/`--color-blush` (covers `text-brand`, `bg-brand`, `bg-blush`, `bg-primary`, `bg-primary/90`). Hardcoded accent values were replaced by tokens in `foundation.css` (account-menu highlight, link-pill hover, workspace initial), `portal-shell.css` (current item and Brand experience chip), `admin.css` (current admin nav), `toasts.css` (info toast) and `WorkspaceScreen.vue` (initial and type chip). The Inertia progress bar uses `var(--wd-brand)`. Burgundy values are unchanged, so the default renders as before.
- **UI:** `pages/AccountAppearance.vue` (FoundationShell, `wd-page-heading`, `ContentSection`, `ActionGroup`, shared `Button`) with a native radio group following the `WorkspaceCreateForm` card pattern: named swatches, a text “Current” marker and an ink outline for selection (not color alone), explicit Save, disabled fieldset while saving, inline `role="alert"` error and the existing flash toast for success. `AccountMenu` gains an **Appearance** item (hidden while the account is closing).
- **Privacy export:** the personal archive's `account.json` now includes `appearance`.

**Defect fixed during verification:** the shell's current-item tint was a variable declared on `.wd-portal`, which the teleported mobile drawer is outside, so the drawer's current item had no tint in either palette. Both uses now read the root `--wd-brand-soft`.

**Intentionally unchanged:** `BrandLogo` (logo asset), `wd-partner-avatar.is-blush` (categorical avatar tint), mail theme, media kit Blade, danger/warning/success/focus/stage/chart colors, Brand's white header (D23). No third theme, dark mode, workspace theme or polling.

## Verification

Commands ran on 2026-11-24 against the working tree. PostgreSQL and browser checks used a disposable Compose project `weavdash-appearance` (fresh volumes, synthetic identities, app on `:8010`, Postgres on `:5443`), removed afterwards. The staging-refreshed main database was not used.

| Gate | Result |
| --- | --- |
| `npm run format:changed` / `format:check:changed` | Pass (changed frontend files) |
| `npm run typecheck`, `npm run build` | Pass |
| `npm test` (Vitest) | 41 files, 249 tests pass, including new `AccountAppearance.test.ts` (labelled radio group and text marker, unknown-value fallback, single save with no root change before confirmation, disabled while saving, `role="alert"` error, root sync from server responses only) and updated `AccountMenu`/`PortalNavigation` menu lists |
| Pint (changed PHP files) | Pass |
| Identity suite (`artisan test`, container PHP 8.5.11) | 61 tests, 722 assertions pass, including new `Feature/AppearancePreferenceTest` (8 tests): default, persistence and first-paint HTML, sign-out/sign-in and next account in the same session, own-row only with forged ids ignored, invalid values (null, empty, `teal`, `PURPLE`, hex, CSS injection, array), guest/unverified, unknown stored value, public pages, partial reload omits the prop |
| PostgreSQL migration | Column, default and check present; runtime role `weavdash_app` insert defaults to `burgundy`, `purple` accepted, `teal`/`Purple`/NULL rejected (`23514`/not-null); `migrate:rollback --step=1` removes column and constraint, reapply and grants succeed |
| Acceptance (runtime role, real RLS) | 37 tests, 626 assertions pass: new `AppearancePreferenceTest` (own row only across two workspaces, database allowlist from runtime role, suspended/closing/unverified-owner sessions refused) plus `PrivacyExportTest` (asserts `appearance` in `account.json`), `PrivacyClosureTest`, `OwnerMfaTest` |
| Playwright Chromium desktop + mobile | New `appearance.spec.ts` 4/4: Burgundy for guests and new accounts; menu → page; keyboard radio and Save on desktop, touch on mobile; root changes only after save with no reload; resting primary button and links measured `rgb(100, 29, 115)`; Back keeps Purple; server HTML has `data-appearance="purple"` before scripts; reload; Partner header, current item (`rgb(237, 225, 242)`) in sidebar and teleported drawer; teleported account-menu highlight; Home refresh partial response omits the prop and keeps Purple; invalid value 422; sign-out and second account Burgundy; first account Purple again; switch back to Burgundy; Brand keeps white header with Purple current item; `/lead` stays Burgundy for a Purple account; Professional Burgundy then Purple; axe 0 violations (Appearance in both palettes, Professional). Existing `portal-home`, `partner-navigation`, `professional-ui`, `portals`, `privacy-exports`, `accessibility`, `flash-feedback`: 24 passed, 4 skipped (intentional mobile duplicates), 4 failed only on account-menu icon counts that now include Appearance; after updating those two counts, `partner-navigation` and `portals` passed 8/8 |

**Contrast (WCAG ratios):** white on Purple 10.69, white on hover `#3d1052` 15.06, Purple on white 10.69, on cream 10.00, on soft `#ede1f2` 8.47, hover on soft 11.94, Purple on wash 9.37. Mint header focus ring on Purple 6.05 (Burgundy 4.99). Selected state also shows as the checked radio, an ink outline and “Current” text.

**Visual inspection (temporary screenshots, deleted):** Appearance, Partner Home, My leads and Workspaces at 320, 390, 768, 1024 and 1440px in both palettes, with no horizontal overflow and no page errors; 200% zoom approximated as a 720px CSS viewport for Appearance (no overflow). Inspected images: Appearance at 1440 and 390, Home in both palettes at 1440 (identical layout; Burgundy matches the previous rendering), teleported account menu at 1440 and Partner drawer at 390 in Purple. Collapsed sidebar was captured but its tint is the same token as the expanded current item.

**Not verified:** WebKit/Safari, screen readers, true browser zoom, the full browser suite beyond the listed specs, the `phpunit.pgsql.xml` integration suite and an admin page screenshot (admin current-nav uses the same token). Commit, PR and CI remain open.

**Integration choice (Open):** implemented on local branch `feat/appearance-preference`, created from `feat/portal-navigation-home`; intended as a dependent PR targeting that branch rather than extending PR #95. Not committed or pushed.

## Purple default (2026-12-09)

**Confirmed (2026-12-09):** Purple `#641d73` is the default accent; Burgundy `#8e1650` stays selectable. Token sets in `foundation.css`, `portal-theme.css` and `app.css` now declare Purple; `appearance.css` overrides for `data-appearance='burgundy'`. Guests (login, register, recovery) and public pages get Purple. Migration `2026_12_09_000001_default_appearance_to_purple` sets the column default to `purple` and moves every stored `burgundy` to `purple`, because stored values cannot be told apart from the old default; rollback restores only the column default. Unchanged: `BrandLogo`/favicon circle, media-kit public accent, mail theme and categorical blush avatar.

| Command                                                                                                  | Result                                                                                            |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `npm run format:check:changed`, `npm run typecheck`, `npm run build`, Pint (changed PHP)                 | Pass                                                                                              |
| `npm test`                                                                                               | 51 files, 313 tests pass                                                                          |
| `artisan test --filter='Appearance\|PrivacyExport'` (container)                                          | 8 tests pass                                                                                      |
| Acceptance `--filter 'AppearancePreference\|PrivacyExport'` after local migrate                          | 14 tests, 194 assertions pass                                                                     |
| `npm run test:browser -- appearance --project=desktop --project=mobile`                                  | 3/4 first run (mobile save toast timeout); mobile rerun 2/2 pass                                  |

**Visual inspection (temporary screenshots, deleted):** login and register at 1440×900 and 390×844: root `purple`, `--wd-brand` `#641d73`, primary button `rgb(100, 29, 115)`, no horizontal overflow. The logo's Burgundy circle remains on the Purple header, as it already did for Purple accounts.

**Not verified:** WebKit, the full browser suite and staging. Staging accounts move to Purple when the migration runs there.
