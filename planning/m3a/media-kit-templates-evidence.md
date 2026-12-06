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

## Part 2: portfolio images

**Branch:** `feat/media-kit-images`, based on `69f15bb`. Local stack only; not deployed.

| Area | Change |
| --- | --- |
| Images | GD (JPEG and PNG) is added to `docker/Dockerfile` and `docker/staging.Dockerfile`. This is the only infrastructure change. |
| Data | Migration `2026_12_04_000001_create_media_kit_images`: <ul><li>table `media_kit_images` (metadata only; at most 12 per kit, enforced under a workspace lock)</li><li>RLS enabled and forced, with the same predicates as `media_kits`</li><li>a trigger that blocks changing the file reference or checksum and overwriting a final scan result</li><li>the Professional write guard</li><li>public projections `app_public_kit_images` and `app_public_kit_image` (published and consented kits only, with the closing and lock guards)</li><li>the layout projection now includes `portfolio`</li><li>the closure inventory includes the table</li></ul> |
| Upload (`MediaKitImages`) | JPEG or PNG up to 5 MiB and 6000 × 6000 pixels. It is decoded, oriented from EXIF (read without the exif extension), resized to at most 1600px and re-encoded (JPEG quality 82; PNG keeps transparency). Only the new bytes are stored, under `media-kit/{org}/{uuid}` on the existing private disk. Scanning works as for onboarding uploads: ClamAV inline, or `unscanned` when both staging flags are on. |
| Serving | <ul><li>Members: `GET /media-kit/images/{id}`. A pending image is scanned again first.</li><li>Visitors: `GET /kits/{kit}/images/{image}`, throttled at 360 per minute. It is served only while the kit is published and consented, the workspace is not suspended or closing, and the scan state is allowed. It sends the stored type, `nosniff`, a sandbox CSP, `Cross-Origin-Resource-Policy: same-origin`, and an ETag from the checksum. Anything else returns 404, as for a missing image.</li></ul> |
| Editor | `PortfolioSection`: <ul><li>upload with required alt text and an optional caption</li><li>per-image details, earlier and later controls, and Remove… (danger confirmation)</li><li>scan-state badges ("Unscanned (staging only)", "Checking file", "Rejected")</li></ul> Changes save straight away through separate error bags; the kit form is untouched. The preview shows only images visitors could see. |
| Public page | Portfolio grid partial with width and height, lazy loading and captions. Classic and Spotlight crop images to 4:5 and Minimal to squares. |
| Privacy | The export adds `media_kit_images` metadata when present, and the archive includes bytes for clean images (others are listed as excluded). Closure already unpublishes the kit, so images stop being served. |

### Deviation from the plan

The plan extended PRIV-05 upload reconciliation to the `media-kit/` prefix. It is not done here. The reconciliation function and its findings assume onboarding request IDs, and changing them is a privacy-feature change in its own right (Partner setup files are not reconciled either). It is recorded as Assumption / Open in D48.

### Verification

Run 2026-11-30 on `feat/media-kit-images`, with the app, acceptance and migrate images rebuilt (with GD) and the migration applied locally.

| Command | Result |
| --- | --- |
| `phpunit -c phpunit.acceptance.xml --filter 'MediaKit\|OnboardingSecurityTest\|PrivacyClosureTest\|PrivacyExportTest\|ProfessionalHubTest\|PlatformGovernanceTest\|UploadReconciliationTest\|PartnerSetupTest'` | 74 tests, 1,364 assertions pass. The new `MediaKitImagesTest` covers:<ul><li>re-encoding: EXIF, a GPS stand-in and appended script bytes are removed, orientation 6 is applied, and the checksum matches</li><li>members' and public serving with headers</li><li>a hidden section and an unpublished kit</li><li>rejected text files, missing alt text, oversize and broken images, and the 12-image limit</li><li>staging unscanned gating</li><li>reorder, edit, version conflicts and removal (the file is deleted)</li><li>the immutability trigger, foreign RLS and function privileges</li></ul>`ProfessionalHubTest` adds: an expired Professional workspace keeps its image public but can neither add nor remove images. |
| `npm run format:check:changed`, `npm run typecheck`, `npm run build`, `vendor/bin/pint --test` | pass |
| `npm test` | 49 files, 297 tests pass |
| `npx vitest run tests/Frontend/MediaKit.test.ts` | 12 tests pass (2 new: upload payload and error bag, reorder, confirmed removal, preview showing only available images; saved-kit and uploads-off notices) |
| `npx playwright test media-kit-templates onboarding professional-ui --project=desktop --project=mobile --workers=1` | 17 passed and 1 failed. The failure was the onboarding exchange rate limit ("Too many attempts"); that test passed on its own straight after. The templates journey now uploads an image, shows the section, publishes, and checks the public image loads. |

**Visual check:** captures at 1440 and 390px were inspected and deleted.
- **Editor:** each image row shows a thumbnail, alt text, caption and controls, and the upload panel sits below.
- **Public page:** Classic shows a three-column 4:5 grid with a caption, Spotlight has the same grid with shadows, and Minimal uses squares. On phones, Minimal was a single column of large squares; it now fits two per row.

### Unverified (part 2)

- Real ClamAV results on staging (staging has no scanner, so images are `unscanned` there).
- R2 streaming performance under load.
- WebKit and a screen-reader pass.
- PRIV-05 reconciliation of `media-kit/` keys.

## Follow-up: sticky public preview

**Scope:** user request, 2026-11-30. Branch `ui/sticky-kit-preview`. Local stack only; not deployed.

- **What changed:** from 1100px, the Public page card (link, figures and preview) is `position: sticky` 16px from the top while the long form scrolls beside it.
- **Height:** the card is capped at the window height, and only the preview inside it scrolls (`overscroll-behavior: contain`). The scrollable preview has `tabindex="0"` so keyboard users can scroll it.
- **Narrow screens:** below 1100px the Edit / Preview / Lead links switch is unchanged.
- **Tests:** `media-kit-templates.spec.ts` now waits for the lazy-loaded gallery image to load before checking it.

**Verification:**
- **Measured while scrolling the form 0 → 900 → 1800px:** the card top went 154 → 16 → 16px at both 1440×900 and 1100×800. Card heights were 815px and 768px, within the window. At 390px the card stays static.
- **Checks:** `format:check:changed`, `typecheck`, and `MediaKit.test.ts` (12 tests) pass.
- **Browser journeys:** `media-kit-templates`, `onboarding.spec.ts:154` and `professional-ui`, desktop and mobile, `--workers=1`. 10 passed on the first run; the 2 desktop failures were a slow sign-in ("Please wait…") and the image-load timing fixed above. Re-running `media-kit-templates` and `onboarding.spec.ts:154`: 4 passed, axe included.
- **Visual check:** captures inspected at 1440px mid-form and deleted.

## Follow-up: rich text editor focus

**Scope:** user report, 2026-11-30, on the same branch as the sticky preview. The Public introduction editor still showed two green rings on focus: the box outline and the generic `.portal-ui :focus-visible` ring on the editable area. Text fields, selects and dropdowns use an accent border with a soft glow (#114).

**Change:** `portal-theme.css` gives the editor box the same accent border and glow while the editable area has focus, removes the box outline and the inner ring, and keeps the red border and glow when the field has an error. Toolbar buttons keep their own focus ring for keyboard users.

**Verification:**
- **Visual check:** at 1440px, the focused editor and the focused Public title field look the same, and a keyboard-focused toolbar button shows its ring. Captures inspected and deleted.
- **Checks:** `format:check:changed` and `MediaKit.test.ts` (12 tests) pass.
- **Browser journeys:** `media-kit-templates`, `onboarding.spec.ts:154` and `professional-ui`, desktop and mobile, `--workers=1`: 12 passed, axe included.

## Follow-up: public page review fixes

**Scope:** UI/UX review of the public kit page (`/kits/{id}`), 2026-12-06, on `main` at `835f2c4` with uncommitted changes. Fixes 2–8 were approved by the user. Local stack only; not deployed.

- **Starter text without brackets:** publishing is now also refused when a public field still holds a bracketed starter sentence of five or more words with its brackets removed. Matching ignores case, extra spaces and a closing full stop (`MediaKitTemplates::hasStarterText`, mirrored by `hasStarterText` in `templates.ts`). Shorter phrases such as "your name" stay allowed. The message is now "Replace the starter text before publishing: …". Kits that are already published are unchanged until the creator next saves them.
- **Brand partner links:** a linked partner now makes the whole card the link (47px high, previously only a 22px name), with an arrow icon and the focus ring around the card. In Minimal, the link stays inline and is at least 28px high. The editor preview now shows these links too.
- **Spotlight rates:** the 4px accent is a strip clipped by the card's corners instead of a thick top border.
- **Portfolio:** images keep their own proportions in every template (no 4:5 or square crop), as the stylesheet comment already said.
- **Short kits:** the page is at least the window height, so no white band shows below the kit.
- **Link previews:** `og:*` tags, `twitter:card`, canonical URL and the app favicons. They use only the title and description the page already shows.
- **Header label:** "Media kit" or "Portfolio" (was "WeavDash · Media kit" / "WeavDash · Professional profile / portfolio"). "Shared with WeavDash" stays in the footer.

**Verification:**
- **Checks:** `format:check:changed` (5 files), `typecheck`, `npm run build`, `npm test` (50 files, 308 tests) and Pint pass.
- **Acceptance (PostgreSQL):** `MediaKit|PublicPresence|Professional|PrivacyClosure|OnboardingSecurity` give 44 tests and 769 assertions, all passing. This includes a new case for starter text without brackets.
- **Browser journeys:** `media-kit-templates.spec.ts` and `onboarding.spec.ts`, desktop and mobile. All 6 passed, axe included. The JSON reporter could not write `src/test-results/results.json` because the directory is root-owned (from 2026-10-21). This does not affect the test results.
- **Visual check:** Maya Chen's kit at 1440×900 and 390×844 in Spotlight, Classic and Minimal (the template class was swapped in the browser), plus partner focus and a short page. There is no sideways scrolling. Captures were inspected and then deleted.

**Unverified:** there is no published kit with portfolio images locally, so uncropped images were checked by reading the CSS only.

**Not included:** a contact call to action. It extends the public fields beyond D48, so it is drafted for decision in the [kit contact proposal](kit-contact-proposal.md).
