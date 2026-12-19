# WeavDash

Creator pipeline and brand onboarding, built as a Laravel modular monolith. This checkout contains the **foundation, creator CRM and M3 onboarding development implementation**, not a finished product. Official Inertia adapters connect Vue authentication, recovery, verification, workspace, and account-session screens to the Laravel backend. Tailwind CSS and a generated shadcn-vue button baseline are installed. The first CRM slice adds private leads, manual stage changes, next-action snoozing, and activity history. Private outreach templates support literal merge, draft editing, and manual copy. Reusable contacts and dedicated reminders support linking, completion and snooze; production deployment is not included. Do not use this development slice with live data.

Partner lead management now lives at `/partner/leads`, with Add lead in a modal and editing/actions in a drawer. Supporting pages use `/partner/contacts`, `/partner/outreach-templates`, `/partner/onboarding` and `/partner/media-kit`. Old page bookmarks redirect; existing JSON and mutation endpoints remain available. See the [partner navigation contract](planning/m3a/portal-contract.md#partner-navigation-and-lead-consolidation-follow-up).

Privacy exports are locally implemented at `/account/exports`, linked from the account menu and workspace account security. Personal and owner-authorized workspace ZIPs use current password/MFA checks, private downloads and 24-hour expiry. The scheduler runs `privacy:purge-exports` every five minutes; app and scheduler must share private export storage. See the [contract and operating limits](planning/m3/privacy-contract.md#delivered-priv-02-export-interface) and [verification/handoff](planning/m3/privacy-evidence.md). Account/workspace closure review, restriction and cancellation are now implemented locally under PRIV-03; see the [closure contract](planning/m3/privacy-contract.md#delivered-priv-03-closure-interface) and [verification](planning/m3/closure-evidence.md). Irreversible erasure remains unfinished and gated by retention/recovery policy.

Current staging is [app-stg.weavdash.com](https://app-stg.weavdash.com); the previous hostname redirects there. Application email uses `WeavDash <no-reply@weavdash.com>` through Brevo. Password-reset email receipt was user-confirmed on 2026-11-23; see [staging domain and email evidence](planning/shared/staging-domain-and-email-evidence.md) for configuration and remaining verification.

## Layout

```text
src/                  Laravel application, dependencies, tests, and build tools
  app/                HTTP endpoints, workspace services, and tenant context
  database/           Migrations, PostgreSQL policies, and runtime grants
  resources/          Vue foundation screens, styles, and backend views
  tests/              Identity and PostgreSQL integration tests
  docker/             Application image and database initialization
  scripts/            Application setup and verification scripts
docs/                 Business reference documents
mockup/               Saved UI prototype
planning/             Requirements, architecture, and milestone status
.github/              Repository CI workflows
compose.yaml          Local service orchestration
```

`src/` is the Laravel application root; keep its internal conventions intact. Run Composer, Artisan, npm, and application tests from `src/`. Keep contributor guides and project documentation at the repository root or in the reference directories above. Run Docker Compose from the repository root with `--env-file src/.env`.

## Local application setup

Docker uses PHP 8.5 (`php:8.5-cli-bookworm`) with Redis extension 6.3.0. Requires Docker with Compose and network access to download images/packages. Node, PHP, Composer, PostgreSQL, and Redis images are pinned by digest; update those digests deliberately and rerun the acceptance checks to adopt new images. The PHP 8.5 base already includes DOM/Lexbor, mbstring, and SQLite; the Dockerfile adds PostgreSQL, process control, and Redis extensions. For local execution, the Composer constraint remains PHP 8.3+ (including 8.5), with Composer 2, PostgreSQL 16, and the PHP Redis extension. PHP dependencies are locked in `src/composer.lock` (Laravel 13.40.0, PHPUnit 12.5.37). Node 24 is the frontend build/test baseline; a Docker build stage installs the frontend lockfile and bundles the complete client into the PHP image. Vue 3.5.44 and frontend tooling are locked in `src/package-lock.json`.

1. Copy `src/.env.example` to `src/.env`. Generate a base64 32-byte `APP_KEY` and distinct random `DB_PASSWORD`, `MIGRATION_DB_PASSWORD`, and `POSTGRES_PASSWORD`. Never commit `src/.env`.
2. Run `docker compose --env-file src/.env build --pull app migrate worker scheduler acceptance`.
3. Run `docker compose --env-file src/.env up -d --wait postgres redis clamav`.
4. Run `docker compose --env-file src/.env run --rm migrate`, then `docker compose --env-file src/.env run --rm migrate php scripts/grant-runtime.php`.
5. Run `docker compose --env-file src/.env up -d app worker scheduler`. Open `http://localhost:8000/login`; liveness is at `http://localhost:8000/up`. The development HTTP command uses `--no-reload` to retain container-provided configuration.

The database and Redis have no published ports. The web port binds to loopback. Private files use a named volume. Local mail uses an in-memory transport in Compose, so no real recipients are contacted. To test notification URLs, use Laravel notification fakes in automated tests.

PostgreSQL initialization creates separate migration and runtime roles only on a new volume. The migration role owns schema objects and has BYPASSRLS for reviewed bootstrap/lookup functions. Web and worker credentials cannot bypass RLS or own tenant tables. Run migrations/grants through the `migrate` service only. This is a development configuration; production serving/TLS and remaining delivery validation are outstanding.

## Verification

Run these commands from the repository root; the first command enters the application:

```sh
cd src
composer install
composer validate --strict
vendor/bin/pint --test
php artisan test --compact
python3 scripts/check-postgres-schema.py
```

The default PHP suite uses SQLite **only for identity and role tests**. Workspace code refuses SQLite. The Python command checks PostgreSQL DDL/catalog definitions in a disposable single-user cluster; it does **not** establish runtime isolation.

From the repository root, for a freshly migrated, disposable Compose database, run these once before the integration suite:

```sh
docker compose --env-file src/.env exec -T postgres psql -U postgres -d weavdash -v ON_ERROR_STOP=1 < src/tests/Integration/rls-fixtures.sql
docker compose --env-file src/.env exec -T postgres psql -U postgres -d weavdash -v ON_ERROR_STOP=1 < src/tests/Integration/rls.sql
docker compose --env-file src/.env run --rm app vendor/bin/phpunit -c phpunit.pgsql.xml
```

`rls-fixtures.sql` also installs `test_approved_brand`, a test-only helper the integration suite uses to create synthetic approved Brand workspaces; it must never exist outside a disposable database. SQL checks exercise denied cross-organization reads/writes, viewer restrictions, revocation, append-only auditing, and commit/rollback context cleanup. PHPUnit integration checks request/service paths, denied/stale workspace selections, and rollback of writes and audit events after failures. It also requires Redis: a unique disposable queue exercises actual worker failure, another tenant's job, and processing after a worker process restart. Test probe jobs live under `tests/Fixtures/` and have no application route. PHPUnit settings override Docker environment values and write caches under writable storage.

The Compose image build, migrations, grants, SQL suite, and six integration tests (109 assertions) passed locally on PHP 8.5.11. The integration suite now includes Inertia workspace projection, partial reload isolation, stale selection cleanup, and named validation errors. The identity/Inertia suite has 23 passing tests (200 assertions). The baseline GitHub backend and clean-setup jobs passed; see [remote evidence](planning/evidence/m1/remote-ci.json).

For the concurrency and process tests, run from the repository root against a migrated **disposable** database:

```sh
docker compose --env-file src/.env run --rm -T acceptance
```

For the retained `weavdash-m1` project, add `-p weavdash-m1` to Compose commands. Actual worker/scheduler service crashes now use the dedicated [M5 recovery runner and environment](planning/m5/recovery-evidence.md); the restart script accepts only inspected disposable recovery projects. Both services use an init process for child reaping. The isolated `acceptance` service uses runtime credentials plus a separate migration-role fixture connection; this control credential is absent from web/worker/scheduler services and removed from runtime probe subprocesses. The historical foundation run passed fourteen tests with 312 assertions, including all five roles, forged identity/tenant fields, revoked membership, and adversarial partial props. The scheduler crash test waits for a real one-minute Redis lock expiry.

Administration is covered by two acceptance classes, `PlatformConsoleTest` and `PlatformGovernanceTest`, which run against the real runtime role in the same `acceptance` service, and by the browser journey `administration.spec.ts`:

```sh
docker compose --env-file src/.env run --rm -T acceptance vendor/bin/phpunit -c phpunit.acceptance.xml --filter 'PlatformConsoleTest|PlatformGovernanceTest'
```

From `src/`, against a running disposable stack (see [browser verification](#frontend-and-browser-verification)):

```sh
COMPOSE_PROJECT_NAME=weavdash npm run test:browser -- administration.spec.ts --project=desktop --project=mobile
```

The journey was intermittent on mobile when first written (3 of 6 runs). A follow-up fixed one timing defect in the test and then passed 21 consecutive desktop and mobile runs; the original mobile failures did not reproduce, so their cause is not established. The spec is now 16 independent tests, each seeding its own synthetic administrator, and each runs well within the default timeout. Add `--workers=2` to run them in parallel; this needs `PHP_CLI_SERVER_WORKERS=4` on the `app` service, because the single-process development server serializes requests. See the [split evidence](planning/administration/browser-split-evidence.md). The integration suite and `rls.sql` (which now includes platform checks) pass for administration on a fresh database. WebKit runs in CI only. See the [follow-up evidence](planning/administration/follow-up-evidence.md).

Concurrent revocation and role demotion are tested in both lock orderings, with PostgreSQL reporting the blocked backend. In-flight authorized transactions finish before membership changes commit; changes that lock first cause waiting writes to fail. A scoped security-definer function locks only the current actor's active membership in the selected workspace. Rollbacks release locks and audit writes. A fresh disposable database also passed full migration rollback/reapply and SQL RLS/function-privilege checks.

Process tests kill a worker after writes but before commit, reclaim its expired Redis reservation in a replacement worker, and verify one committed audit per tenant. Synthetic scheduler tests cover task exceptions, overlapping runs, SIGKILL, real overlap-lock expiration, and dispatch after restart. Docker restart counters also increased after killing the actual worker/scheduler processes. M5 extends this baseline with [durable workflow and SMTP recovery acceptance](planning/m5/recovery-contract.md).

## React and marketing workspace

The repository root is a pnpm workspace for the new frontends ([rebuild status](planning/revamp/status.md)). `apps/prm` (React) and `apps/web` (Next.js) hold placeholders so far. `src/` is not part of it and keeps npm. Conventions for packages are in [packages/README.md](packages/README.md).

**Install once per machine.** You need any Node from 22.13 and pnpm 11.29.1. Run one of these outside the repository; the installed Node version does not change:

```sh
corepack enable pnpm              # Node 22 or 24; reads the pinned pnpm version and its checksum
npm install --global pnpm@11.29.1 # without Corepack
```

**Then, at the repository root** (the [workspace workflow](.github/workflows/workspace.yml) runs these checks and more):

```sh
pnpm install --frozen-lockfile
pnpm audit:check
pnpm check:workspace              # versions come from the catalog; no test is hidden
pnpm format:check                 # never touches src/; pnpm format writes
pnpm typecheck                    # also: lint, test, build
pnpm check:links                  # links and headings in every Markdown file of the repository
```

The link check also runs without an install: `node scripts/check-links.mjs`. A link that must stay broken needs an entry in `scripts/link-exceptions.json` with its exact `source`, `target` and `reason`; remove the entry when it is no longer needed.

**Which checks run on a pull request:** a change to Markdown only skips both suites. Workspace files run the workspace checks, and `src/` or Compose files run the Laravel and Vue checks. Everything else runs both, and so do `main` and manual runs. Links and secrets are always checked. The rules are in `scripts/classify-changes.mjs`; a new root file or folder runs everything until it gets a rule.

pnpm downloads the pinned Node 24.18.0 for this workspace and runs these scripts with it. `npm` and `npx` refuse to run at the root with another Node version. Versions, release age, strict peers and allowed install scripts are set in `pnpm-workspace.yaml`.

## Frontend and browser verification

From `src/`, run:

```sh
npm ci --ignore-scripts
npm audit --audit-level=high
npm run typecheck
npm test
npm run build
```

Prettier uses the shared configuration in `src/.prettierrc.json`. From `src/`, format selected frontend files with `npm run format -- <paths>` and verify them with `npm run format:check -- <paths>`; for example, `npm run format -- resources/js/pages/Invoices.vue`. Frontend files, including Vue templates, use four-space indentation consistently with `.editorconfig`. Use `npm run format:changed` and `npm run format:check:changed` for new/modified frontend files relative to `HEAD`, including untracked files. Set `PRETTIER_BASE_REF` to a base commit to include already committed milestone changes. Frontend CI checks formatting against the pull request base or previous push; generated files and lockfiles are excluded. See [mandatory UI standards](AGENTS.md#mandatory-ui-standards-for-every-milestone) for the styling, component reuse, and review requirements that apply to every milestone and Codex session.

Vite builds `resources/js/app.ts` with lazy Inertia pages and a Laravel-compatible asset manifest under `public/build/`. Docker builds these assets automatically. For local asset development, `npm run dev` provides Vite alongside the running Laravel app; the complete image requires no Vite server.

The screens cover registration, login, recovery/reset, verification/resend, workspace creation/selection, owner/admin settings, and session revocation. Browser mutations redirect; JSON clients retain JSON responses. Validation errors use Inertia's session transport, with separate create/rename error bags. Passwords are cleared after submissions and never included in page props. History encryption, logout history clearing, private/no-store responses, and disabled Inertia DevTools recording limit persistence of identity/reset data. Error pages give generic messages for denied, expired, throttled, or failed browser requests. Each throttled action has a separate counter.

The Tailwind v4 theme preserves the prototype palette. `components.json`, the utility alias, and the generated button source provide the shadcn-vue baseline. The button was generated with the [official CLI](https://shadcn-vue.com/docs/cli) and adapted to this repository's strict template/native attribute checks.

For a **running, migrated disposable Compose stack**, install Chromium and run:

```sh
npx playwright install chromium webkit
npm run test:browser
```

The browser suite defines Chromium and WebKit desktop/mobile projects. Use `npx playwright test --project=desktop --project=mobile` for Chromium only. WebKit coverage uses Playwright on Linux; native Safari/macOS and iOS review remains separate.

Tests default to Compose project `weavdash-m1` and `http://localhost:8000`. For the default setup project, use `COMPOSE_PROJECT_NAME=weavdash npm run test:browser`. `PLAYWRIGHT_BASE_URL` can override the browser address; it must match the app's `APP_URL` for signed verification links. On a fresh Linux host, `npx playwright install --with-deps chromium webkit` also installs browser system dependencies.

Browser tests create synthetic identities via `tests/Browser/fixture.php`, a CLI-only local/testing helper. They exercise registration, signed verification, reset links, invalid login, workspace validation/loading/settings, and revocation of two independent database sessions at desktop/mobile sizes. Mail uses the in-memory transport; link fixtures verify browser/server behavior without an external delivery service. Do not run these tests against a shared or production database. Use `--output=/tmp/weavdash-browser` for temporary failure artifacts and remove image/trace captures after inspection, following the [current evidence policy](AGENTS.md#mandatory-ui-standards-for-every-milestone). Existing archived UI evidence is preserved.

Eleven browser tests pass with one intentional mobile duplicate skipped. Desktop session attacks cover fixation, missing-CSRF login, logged-out cookie replay, reset-session revocation, and consumed reset links. All five roles are exercised in both viewports. Twenty axe scans report zero violations; the evidence records manual review of the decorative initial's contrast. Screen-reader, full browser zoom, and Safari/WebKit review remain open.

From the repository root, source scanning and an isolated fresh setup can be reproduced with:

```sh
python3 src/scripts/check-secrets.py
python3 src/scripts/check-clean-setup.py --project weavdash-m1-clean-review --port 8001
```

Frontend CI checks npm advisories with `node scripts/check-npm-audit.mjs` (run from `src/`). It fails on any high or critical advisory except those listed in `src/scripts/npm-audit-exceptions.json`; each entry names one advisory and package, a reason and a review-by date, and fails the check once that date passes or the advisory no longer applies. Add an entry only when no fixed version exists.

The pinned source scanner tests a synthetic positive control and scans tracked/nonignored current source, not Git history or ignored credentials. The setup runner requires Docker Compose, Python 3, Node 24/npm, and Chromium system libraries. It rejects existing project resources, copies source without local dependencies/configuration, generates new credentials, installs dependencies, runs the complete application suites, and removes its own services and volumes. Existing host/build/browser caches may be reused. A local run passed; [saved evidence](planning/evidence/m1/clean-setup.json) records its scope.

The frontend workflow checks dependency advisories, types, interactions, and the application build. The backend workflow includes desktop/mobile Chromium journeys after migration and isolation checks. Baseline remote GitHub execution passed; expanded Chromium/WebKit desktop/mobile coverage also passed on `264e8e3` (22 tests, two intentional skips; 40 axe scans with zero violations).

## Readiness rehearsal and email limits

Run the synthetic encrypted restore check from the repository root after building a compatible local PHP image and installing `src/vendor`:

```sh
python3 src/scripts/check-backup-restore.py \
    --project weavdash-m6-restore-local \
    --image weavdash-app:latest
```

Requires Docker Compose and GPG. The runner refuses existing resources, publishes no ports, starts no sending processes and removes its own synthetic databases, document volumes and temporary key/backup material. It checks source-offline recovery, table/document fingerprints, matching keys, runtime tenant isolation and active email-budget consumption. It does not establish production RPO/RTO or actual off-host/R2 recovery. See [readiness evidence](planning/m6/readiness-evidence.md) and the [prepared release runbook](planning/m6/release-runbook.md).

The [approved email targets](planning/m5/sending-budget-proposal.md) are 250 total attempts, 200 business and 50 reserved per day, with rolling 24-hour safety and the existing business minute limits. The migration installs an **inactive** policy; audited migration-role `mail:budget-policy` controls activation after provider-wide allowance and matching-runtime checks. Array/log capture consumes no provider allowance. Do not delete consumption or roll back to an older sending image after activation. The Docker Redis installer verifies the official pinned source checksum and retries downloads.

## Milestone status

M5-08 adds explicit approved follow-up email, account-only opt-in review notices, delivery backoff/rate controls and MFA-protected operator diagnostics. See the [contract and remaining production gates](planning/m5/delivery-operations-contract.md). Local synthetic verification does not establish provider receipt or approved production budgets.

M5-10 synthetic recovery acceptance is locally complete; see the [fault matrix and verification](planning/m5/recovery-evidence.md). Provider trials, production budgets, administration and inherited M5/M6 release gates remain open.

Start from the [current handoff](planning/shared/implementation-handoff.md) and [remaining-task register](planning/shared/remaining-tasks.md). M5's first notification slice is committed and locally verified; required M5 work remains open. [M6 preparation](planning/m6/status.md) has started; acceptance and inherited release gates remain pending.

Current development implementation is described in [M2 status](planning/m2/status.md), [M3 status](planning/m3/status.md) and [M3A status](planning/m3a/status.md); earlier foundation test counts in this README are historical. See [M1 status](planning/m1/status.md). Manual screen-reader/full zoom and native Safari reviews remain pending. The user authorized M2 development with these reviews carried forward (D19); this does not waive release acceptance. External Brevo mail delivery and link opening passed with user confirmation. The production MFA policy is confirmed for operators and owners (D18); enforcement remains pending before production. See the [manual acceptance checklist](planning/m1/manual-acceptance.md), including the proposed free Brevo SMTP trial. The Git remote is `origin` at `cyrusmanatad/prm`. Package network access and Docker work through approved commands outside the sandbox. `AGENTS.md` remains unchanged as requested.

## Creator pipeline (M2 first slice)

Select a workspace, then choose **Open creator pipeline** (or visit `/pipeline`). Capture a brand/contact, enter private notes and estimated value, move among seven stages, log activity, and snooze a next action to a future date. Filters and currency-separated totals derive from stored rows. Simultaneous edits require explicit reload after a version conflict. Viewer access is read-only. Activity logging does not send email.

See [M2 status](planning/m2/status.md) and the [implemented web contract](planning/m2/pipeline-contract.md) for boundaries and remaining work. The pipeline links to reusable contacts/reminders, manual templates, public presence and onboarding. Reminder delivery and automatic stage/onboarding actions remain outside this implementation.

Open **Outreach templates** from the pipeline to save private plain-text templates, fill named merge fields, review/edit a draft, and copy it manually. No message is sent. See the [template contract](planning/m2/outreach-template-contract.md) and [local verification](planning/evidence/m2/outreach-templates.json).

## Contacts and onboarding

Use **Contacts and reminders** to manage reusable private contacts, link them to several leads, and create/complete/reopen/snooze reminders. Open the lead-specific link to associate records with that lead. See the [CRM contract](planning/m2/crm-contract.md).

Choose **Start onboarding** on a lead to create a private invitation. Copy its one-time URL and open it in a separate browser session to test the brand journey. Drafts resume at the saved form URL in that browser; submission requires explicit sharing consent. The creator reviews submitted forms, requests corrections, accepts, replaces invitations or revokes access. No email is sent. **Public presence** manages explicit media-kit publication, up to eight manual social-account links, and revocable inbound lead links. See [M3 status](planning/m3/status.md) and the [contract](planning/m3/onboarding-contract.md).

The pinned official ClamAV service runs on the private Compose network with no published port. Its signature database is stored in a separate development volume. Application services wait for scanner health; startup needs more memory/time than the foundation-only stack. Uploads are optional non-sensitive PDF/PNG/JPEG/text references, at most 2 MB each and five per request. Pending/rejected files cannot be downloaded or submitted; the creator can retry a pending scan. Provider selection, retention/orphan reconciliation and production deployment remain separate gates.

The host lacks WebKit system libraries. Full fresh-setup verification can run in the pinned official Playwright container, which includes Node 24, Chromium/WebKit and their libraries. The retained [M3 evidence](planning/m3/evidence.md) records the image digest, isolated synthetic project, command and exact scope. This covers Linux WebKit; native Safari and manual assistive-technology/zoom acceptance remain pending.

## Connected partner and brand portals (M3A)

Use `/partner/login` or `/brand/login` with your existing account, or register from the matching portal. Registration provisions the matching workspace after email verification, including when verification occurs after signing out. Existing workspaces remain creator workspaces. Create additional partner or brand workspaces from `/workspaces` and open the selected workspace's portal. The legacy `/login` remains available.

Brand owners/admins choose **Invite partners**, enter the recipient email and copy the one-time link. Select **Email this invitation to the recipient** to request queued delivery, then check invitation history for status. Compose defaults to local mail capture. The verified recipient signs in, selects a creator workspace they own/administer and explicitly accepts the partnership. Both portals then show the same relationship. Either side's owner/admin can end it without deleting private records.

Real dashboards use stored private pipeline estimates and accepted relationships. Financial dashboard metrics, automatic invoicing/payouts, AI, campaign performance, tiers and automation remain explicitly unavailable; private M4 financial records are available separately from Workspaces. Both exact dashboard compositions can be checked with the isolated visual fixture described in [M3A evidence](planning/m3a/evidence.md); fixture data is never enabled by application routes. The board shows five columns while all seven stored stages, filters, detail access and totals remain supported. See [M3A status](planning/m3a/status.md) and [contract](planning/m3a/portal-contract.md).

## Financial records and pilot entitlements (M4)

Select a workspace you own and choose **Private finance records** at `/workspaces`. Draft invoices at `/finance/invoices` preserve exact minor-unit strings and support versioned editing and terminal voiding. `/finance/payments` records manual historical receipts, partial allocations and append-only reversals. No invoice is issued and no payment is initiated. Owners can view explicit pilot plan/usage state at `/workspace/entitlements`.

Plan assignments are recorded by an authorized operator in the [administration console](#platform-administration). The audited `pilot:plan` / `pilot:assign` Artisan commands remain available with local/testing migration credentials only. No commercial prices, quota numbers or assignments are seeded. An unassigned workspace is explicitly development use; assigned plans enforce explicit record limits transactionally, including public lead capture, while expiry/downgrade preserves existing records. See the [M4 contract](planning/m4/finance-contract.md), [status](planning/m4/status.md) and [verification evidence](planning/m4/evidence.md) for boundaries and reproducible commands. Pricing, active-brand semantics and production operator/MFA policy enforcement remain separate gates.

## Platform administration

The console at `/admin` is for platform operators only. Workspace roles, registration and email addresses give no access to it; an explicit platform grant does. To create the first platform owner locally, register and verify an account, then run from the repository root, with that account's numeric user ID and your own reason and operator label:

```sh
docker compose --env-file src/.env run --rm migrate php artisan platform:grant <user-id> --permission=platform.owner --reason="<why>" --operator="<who ran this>"
```

Sign in as that account and enroll an authenticator at `/admin/security`. The command runs only with the migration role. `--recover` resets an operator's authenticator and `--revoke` removes a grant; both end that account's sessions. Later operators are added by a platform owner at `/admin/operators`. Use synthetic identities locally; no real operator is provisioned.

The console covers account and workspace directories, plans and assignments, notification and job diagnostics, audit review, operator management, account and workspace suspension, support access and cleanup review. Operators see metadata and counts, not private workspace records. See the [administration contract](planning/administration/contract.md) for status and open items and the [console evidence](planning/administration/console-evidence.md) for what was verified.

- **Brand workspaces need approval.** Brand registration and the workspace selector lead to a request at `/brand/requests`; an operator with `brands.review` decides it at `/admin/brand-requests`. Nothing else can create a Brand workspace, including direct SQL as the runtime role. Existing Brand workspaces are recorded once with `php artisan brand:rollout-approvals --approver=<owner-id> --reason="<why>" --operator="<who>" [--dry-run]` through the `migrate` service. Tests and the demo seeder create synthetic Brand workspaces through migration-role fixtures. See the [Brand approval contract](planning/administration/brand-approval-contract.md).
- **Support access needs the workspace owner's approval.** An operator requests read-only access to named record areas for at most 24 hours; an owner approves, declines or ends it at `/workspace/support-access`, linked from workspace settings.
- **Cleanup is dry run only.** Operators mark synthetic accounts and workspaces and record a manifest of what a cleanup would touch. Nothing in the application deletes them.
- **Suspension pauses, it does not delete.** The other party in a partnership sees it as Paused. Scheduled work and email that fall due during a suspension are skipped or cancelled and are not sent after reactivation.
- **Diagnostics are not monitoring.** `/admin/operations` needs the scheduler running for its heartbeat and does not report worker, scanner or mail-provider health. Alerting is the separate scheduled `monitor:check`; see the [monitoring contract](planning/m6/monitoring-contract.md).

## Durable partner invitation email (M5 first slice)

M5-02 now adds onboarding lifecycle email: optionally select **Email me when this form is submitted** on creation/replacement, and explicitly select **Email this review outcome** with a recipient when requesting correction or accepting. Outcome email includes a fresh single-use link which works after an earlier 24-hour session expires, within the invitation's seven-day lifetime. Accepted forms remain read-only. See the [lifecycle contract](planning/m5/onboarding-lifecycle-contract.md) and [backend/desktop evidence](planning/m5/onboarding-lifecycle-evidence.md). Small-screen verification is assigned to Claude; external delivery remains unverified and M5 is incomplete.

Invitation email requires an explicit selection in the brand dialog or `send_email: true` on the invitation request. The invitation, redacted audit and encrypted notification intent commit together. The scheduler runs `notifications:dispatch` every minute; workers recheck current authorization, recipient and invitation validity before sending. Redis replay cannot repeat a reserved send. Interrupted/ambiguous SMTP delivery requires review and is never automatically resent.

Compose app/worker/scheduler share `TRANSACTIONAL_MAIL_MAILER`, defaulting to `array` for local capture. The optional `smtp` override uses the shared `MAIL_*` transport/sender settings. A capture or server acceptance does not prove external receipt. To inspect an email without sending it, run `docker compose --env-file src/.env run --rm --no-deps -T app php artisan mail:preview` to list the types, then add a type and redirect the output to an `.html` file (`--text` prints the plain-text part); see [email design](planning/shared/email-design.md). Start the updated app, worker and scheduler after migration; see the [M5 contract](planning/m5/notification-contract.md) for commands and failure behavior. [M5 status](planning/m5/status.md) tracks remaining onboarding notifications, scheduling/digests and approval workflows. No mailbox integration is required.
