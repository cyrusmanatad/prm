# Media kit templates evidence

**Scope:** [D48](../shared/decisions.md#d48--media-kit-templates-and-structured-sections), part 1 — templates and the text sections (audience figures, rates or services, brand partners or clients) for Partner and Professional. Portfolio images (D48 part 2) are not in this change.
**Branch:** `feat/media-kit-templates`, based on `47b4a4d`. Local stack only; not deployed.

## Changes

| Area | Before | After |
| --- | --- | --- |
| Data | `media_kits` had title, introduction, website and social links | Adds `template` (`classic`, `spotlight` or `minimal`) and `sections` (JSON object, at most 32 KiB). Migration `2026_12_03_000001_add_media_kit_templates`. |
| Public projection | `app_public_kit` only | Adds `app_public_kit_layout(uuid)`: template plus only the visible sections, with the same closing, lock and publication guards. It does not count views. `REVOKE` from PUBLIC; `EXECUTE` for `weavdash_app`. |
| Templates | None | `resources/data/media-kit-templates.json`, shared by `App\Support\MediaKitTemplates` and `features/media-kit/templates.ts`: three layouts, the section order for each, and starter text for Partner and Professional. |
| Save | Title, introduction, website, links | Also validates the template key and section shapes and limits: 8 platforms, 6 packages, 24 partners; numbers, percentages, ISO currency, canonical minor-unit prices, http/https URLs. Publishing is refused while a visible field holds `[bracketed]` starter text. |
| Editor | Profile, social accounts, publishing; hand-built preview | Adds a template picker (native radios) and an Audience, Rates/Services and Brand partners/Clients editor, each with "Show on public kit". The preview is now `MediaKitView`, the same markup and stylesheet as the public page, with placeholders highlighted. |
| Starter text | — | Fills an empty kit at once. On a kit with content it asks first through `confirmAction` (local action; Discard restores the saved version). Choosing a template never changes content. |
| Public page | One inline-styled layout | Per-section partials and template classes, sharing `resources/css/media-kit-public.css` with the editor preview. The stylesheet is inlined, so no build manifest is needed. |
| Consent wording | "…title, introduction, website and social links…" | "…title, introduction, website, social links and the sections shown on the public media kit (or profile)…". |
| Privacy export | — | `template` and `sections` are added to the `media_kits` export. |
| Touch targets | The section switch, inputs and Add buttons were 32–38px on phones | 44px on phones and touch screens; rich-text toolbar buttons too (scoped to the media kit page). |

**Planning:** D48 recorded; the onboarding contract's public-fields rule now names the layout projection; D41 points to D48 for images.

## Verification

Run 2026-11-30 on `feat/media-kit-templates`, with the app, acceptance and migrate images rebuilt from the branch and the migration applied to the local database.

| Command | Result |
| --- | --- |
| `npm run format:check:changed`, `npm run typecheck`, `npm run build` | pass |
| `npm test` | 49 files, 295 tests pass. `MediaKit.test.ts` has 4 new tests: template switch and save payload, starter fill and the placeholder notice, confirmation before replacing content, typed figures and prices converted, and only visible sections previewed. A first full run had 2 timeouts in that file while a Docker build was using the CPU; the file and the full suite then passed. |
| `vendor/bin/pint` (changed PHP) | pass |
| `phpunit -c phpunit.acceptance.xml --filter 'MediaKitTemplatesTest\|OnboardingSecurityTest\|PrivacyClosureTest\|PrivacyExportTest\|ProfessionalHubTest\|PlatformGovernanceTest'` | 57 tests pass (real PostgreSQL RLS), including the 4 new ones: save and publish in template order with hidden sections left out, placeholders blocking publish but not drafts, validation limits and database checks, and function privileges and defaults. |
| `phpunit -c phpunit.pgsql.xml --filter OnboardingTest` | 13 tests pass |
| `npx playwright test media-kit-templates --project=desktop --project=mobile` | 2 passed: starter fill, refused publish, real content published, public Spotlight page; axe, no overflow and 44px targets on mobile |
| `npx playwright test onboarding professional-ui privacy-closure portal-home --project=desktop --project=mobile --workers=1` | 22 passed, 6 skipped. The privacy-closure journeys need the disposable closure stack (`CLOSURE_TEST_COMPOSE`), so they skip by design. |

**Fixed during the change:**
- Social links below the Spotlight hero were white on a light background.
- Minimal's social links sat too close together.
- The new section headings did not match the page's small uppercase style.
- The existing onboarding journey still used the old `.intro` class.

### Visual findings

Captures at 1440, 1024 and 390px were inspected in a temporary directory and deleted.
- **Classic:** cream single column; figure cards, package rows with right-aligned prices, partner tiles.
- **Spotlight:** a plum hero band with a white title; accent figures; packages as cards with an accent top border.
- **Minimal:** white narrow column, uppercase section labels and thin rules; partners and social links as underlined text.
- **Editor:** at 1440px the template cards sit above the profile fields and the preview shows the chosen template. At 390px the picker stacks one card per row and the section rows wrap to two lines.

### Unverified

- Portfolio images: D48 part 2, not built yet.
- WebKit and a screen-reader pass beyond axe.
- Staging.
