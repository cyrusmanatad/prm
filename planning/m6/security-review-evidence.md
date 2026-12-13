# M6-05 Security Review Evidence

Results from the approved [review plan](security-review-plan.md). Each slice records its revision; later features need a delta pass. The repository is public, so details of unfixed findings are held privately until each fix is merged; this page records results and counts only. Fixes need their own approval.

## Slice 1: database audit and suite baseline, 2026-12-12

**Revision:** `src/` identical to `main` `13aa4bc`. **Environment:** disposable Compose project `weavdash-m605` with no published ports, new volumes, 59 migrations and `scripts/grant-runtime.php`; containers, volumes and images removed after the run. The shared `weavdash` stack was not touched.

### Commands and results

| Step | Result |
| --- | --- |
| Read-only catalog audit as `postgres`, before any test fixture: role attributes, RLS and forced RLS, policies, views, `SECURITY DEFINER` hygiene, `PUBLIC` execute, runtime table privileges, schema `CREATE`, test helpers | Completed |
| `Integration/rls-fixtures.sql`, then `Integration/rls.sql` | `RLS_CHECKS_PASSED` |
| `phpunit -c phpunit.pgsql.xml` (Integration) | OK, 45 tests, 923 assertions |
| `phpunit -c phpunit.acceptance.xml` (Acceptance, as `weavdash_app`) | 293 tests, 6,966 assertions: 289 passed, 3 skipped, 1 failed. The failure is `SyntheticRecoveryTest::test_smtp_disconnect_after_data_is_uncertain_and_replay_does_not_contact_smtp`, the recorded environment failure that also fails on unchanged `main` without the isolated recovery broker ([administration handoff](../administration/implementation-handoff.md)). The three skips need the recovery broker. |

An independent `tenancy-reviewer` assessed the raw audit output and the SQL; its main claim was re-checked in the SQL.

### Controls confirmed

- `weavdash_app` is not a superuser, has no `BYPASSRLS`, `CREATEROLE` or `CREATEDB`, belongs to no role and owns no object; it cannot create objects in `public`, and neither can `PUBLIC`.
- Every tenant table has RLS enabled and forced. No policy has a literal `true` condition. There are no views.
- Every `SECURITY DEFINER` function (159) fixes `search_path` starting with `pg_catalog`, and none is executable by `PUBLIC`.
- No test-only helper exists before fixtures are loaded.

### Findings

| Severity | Count | Status |
| --- | --- | --- |
| Critical | 0 | — |
| High | 1 | Severity confirmed by the user 2026-12-12; **fixed** in cyrusmanatad/prm#192 ([S1-01](#s1-01-fix-narrowly-scoped-identity-access)) |
| Medium | 2 | One is the per-function review that slices 2–5 cover |
| Low | 2 | Hygiene |

Details are held privately until each fix is merged.

### Not covered

Function bodies and per-function grants, policy expressions per command, and application code paths outside this audit. Slices 2–5 cover these areas.

## Slice 2: identities and web surface, 2026-12-12

**Revision:** `src/` identical to `main` `41d8425`. Read-only code review of sign-in, registration, password reset, email verification, session revocation, Google sign-in, owner and operator MFA, suspension and closure enforcement, CSRF, cookies, shared page data and response headers. An independent `tenancy-reviewer` reviewed the same code; its main claims were re-checked. No tests, runtime, staging or edge checks were run in this slice.

### Controls confirmed

- Sessions are regenerated on sign-in, registration and MFA proof, and invalidated with a new CSRF token on sign-out; revoking sessions and resetting a password delete the account's database sessions.
- Sign-in failure messages do not depend on whether an account exists, and forgot-password gives the same response for known and unknown emails.
- No open redirect was found: the stored intended URL is dropped at sign-in, and MFA and administration return paths stay on the site.
- Google sign-in requires a verified Google email and the OAuth state check, binds the callback to the session that started it, and never links an account by email match alone: linking needs the current password.
- Suspension, account closure and owner MFA are enforced on every web request in that order; before MFA passes an owner reaches only sign-out, email verification and the authenticator page.
- Authenticator codes are single-use under a row lock.
- There are no CSRF exemptions; session cookies are HTTP-only and `SameSite=Lax`, and secure on staging.
- Shared page data is limited to the signed-in account's own details and display-only workspace hints read under row-level security; private responses send `no-store, private` and `no-referrer`.

### Findings

| Severity | Count | Status |
| --- | --- | --- |
| Critical | 0 | — |
| High | 0 | — |
| Medium | 4 | Fixes not yet approved; one depends on live configuration that was not checked |
| Low | 3 | Hygiene and defence in depth |

Details are held privately until each fix is merged.

### Not covered

Live proxy configuration, staging environment values, SQL bodies of the MFA and session functions, and runtime checks. Slices 3–5 cover the remaining areas.

## Slice 3: sharing and capabilities, 2026-12-12

**Revision:** `src/` identical to `main` `a442020`. Read-only code review of Partner invitations and acceptance, reusable join links, onboarding invitation and return-link capabilities, public media kits, kit enquiries and lead links, Brand lead visibility (D38), Partner setup sharing, payout reveal and contract files (D45), and operator support access. An independent `tenancy-reviewer` reviewed the same code; its main claims were re-checked in the SQL and tests, and one was set aside because suspension already ends support grants. No tests, runtime, staging or edge checks were run in this slice.

### Controls confirmed

- Invitation, onboarding, return-link and lead-link tokens are 256-bit random values. They are stored only as SHA-256 hashes, travel in URL fragments or POST bodies, and expire. Outbox copies are encrypted and cleared once sent or cancelled.
- Invitation acceptance needs a verified account whose email matches the invitation, owner or admin of a creator workspace, and a row lock. It is single use, and revocation that holds the lock first denies a waiting acceptance (`PartnershipSecurityTest`).
- Issuing a join link replaces the previous one. Joining needs owner or admin of a creator workspace, a verified account and the membership lock; viewer, member and manager are refused (`JoinLinkTest`). Join codes are throttled 10 per minute.
- Onboarding exchange is single use and opens a session of at most 24 hours bound to one request ID. Renewal deletes sessions, revocation denies a waiting capability, and capabilities see only their own request's rows (`OnboardingSecurityTest`, `OnboardingLifecycleTest`).
- Public kits, kit images and enquiries are served only for a published, consented kit, and unpublished or suspended kits answer like a missing one (`KitEnquiriesTest`, `MediaKitImagesTest`). Lead and enquiry capture use idempotency keys and throttles.
- A Brand reads a registered lead only while it is active, its partnership is active and neither side is suspended. Withdrawal, source deletion, partnership end and suspension remove access (`BrandLeadVisibilityTest`).
- Payout secrets are encrypted with a separate key. Reveal requires Brand owner or admin, the account password, an active shared relationship, an audit entry and `no-store`; a Brand member is refused (`PartnerSetupTest`).
- Support access requires the operator's own grant approved by a workspace owner. It is limited to the requested areas through a fixed projection, lasts at most 24 hours, is audited on every view and ends on workspace suspension or closure (`PlatformGovernanceTest`).
- Every `SECURITY DEFINER` function on these paths fixes `search_path` and is not executable by `PUBLIC`.

### Findings

| Severity | Count | Status |
| --- | --- | --- |
| Critical | 0 | — |
| High | 1 | Severity confirmed by the user 2026-12-12; **fixed** in cyrusmanatad/prm#189 ([S3-01](#s3-01-fix-profile-edits-reaching-ended-relationships)) |
| Medium | 2 | Fixes not yet approved |
| Low | 5 | Hygiene and defence in depth |

Details are held privately until each fix is merged.

### Not covered

Upload content handling and scan-state integrity (slice 4), live throttling behind the proxy (see slice 2), runtime checks and `Integration/rls.sql` coverage of these tables, which rely on Acceptance tests as `weavdash_app` instead.

## Slice 4: uploads, exports and closure, 2026-12-12

**Revision:** `src/` identical to `main` `1bf7f4e`. Read-only code review of onboarding documents, media kit images, Partner setup contract files, upload scanning and reconciliation, privacy exports, and account and workspace closure. An independent `tenancy-reviewer` reviewed the same code. Its main claims were re-checked. One was set aside: shared caches cannot keep public kit images, because `HandleInertiaRequests` sets `no-store, private` on every web response. No tests, runtime, staging or edge checks were run in this slice.

### Controls confirmed

- Media kit images are decoded and re-encoded before storage, so metadata and appended data are dropped. A trigger fixes each image's storage key and checksum and makes a scan result final once it leaves `pending`. Public images are served only for a published, consented kit (`MediaKitImagesTest`).
- Downloads recheck the scan state and checksum. Onboarding documents are sent as `application/octet-stream` attachments and images with their stored type, all with `nosniff` and a sandbox CSP. Storage keys are generated by the server and file names are cleaned (`OnboardingSecurityTest`, `PartnerSetupTest`).
- Only an exact clean reply from the scanner releases a file. Unscanned files are downloadable only when both staging switches are on.
- Workspace exports need the owner role and a confirmed authenticator, checked in a database policy and in the service. Download repeats that authorization and checks revocation, expiry, a fingerprint of the current data and the archive checksum, so ended sharing or changed access cannot be downloaded from an older archive (`PrivacyExportTest`).
- Exports use explicit column lists; a Brand export excludes the Partner's private records and unshared contacts, and decrypted payout values appear only in the Partner's own export (`PrivacyExportTest`, `PartnerSetupTest`).
- Closure needs the owner role, a confirmed authenticator and, where required, another usable owner. In one transaction it revokes public links, invitations, partnerships, onboarding capabilities, support grants and exports, and cancels schedules, drafts and pending mail. Cancelling a closure does not revive any of them (`PrivacyClosureTest`).

### Findings

| Severity | Count | Status |
| --- | --- | --- |
| Critical | 0 | — |
| High | 0 | — |
| Medium | 5 | Fixes not yet approved; one is partly inferred |
| Low | 4 | Hygiene, defence in depth and one documentation decision |

Details are held privately until each fix is merged.

### Not covered

Whether outbox items already claimed by a worker stop on closure (slice 5), actual PHP memory limits and storage permissions on staging, live scanner behaviour, and runtime checks.

## Slice 5: workers, finance, entitlements and logs, 2026-12-12

**Revision:** `src/` identical to `main` `2481add`. Read-only code review of queued jobs, tenant context, the notification outbox and scheduler, invoice drafts and manual payments, pilot quotas and the Professional write guard, exception reporting, failed-job storage and monitoring output. An independent `tenancy-reviewer` reviewed the same code; its main claims were re-checked. No tests, runtime, staging or edge checks were run in this slice.

### Controls confirmed

- Jobs carry only scalar IDs. Tenant settings are transaction-local, `TenantContext` refuses to run inside an open transaction or as a privileged role, and no tenant state is cached between jobs (`Integration/RedisWorkerTest`).
- Each job re-checks membership, suspension and closure under a lock before acting. Work that falls due during a suspension is skipped and never replayed (`NotificationOutboxTest`, `BusinessScheduleTest`, `PlatformGovernanceTest`).
- A delivery reservation commits before the mail server is contacted. An interrupted send becomes `uncertain` and is never resent (`NotificationOutboxTest`, `DeliveryOperationsTest`).
- Finance is owner-only both in the services and in row-level security on every finance table. Composite foreign keys and a guard trigger keep allocations within the workspace, the currency and the invoice bounds, and reusing an idempotency key with changed details returns 409 (`FinanceIsolationTest`, `InvoiceDraftTest`, `ManualPaymentTest`).
- Pilot quotas are enforced by a database trigger under a per-workspace lock, and expired or future plans count as inactive. The Professional subscription guard is a database trigger on finance and schedule writes (`PilotEntitlementTest`, `ProfessionalHubTest`).
- Exception reports and failed-job records keep only the exception class, code frames and a validated SQLSTATE. Slow-query logs, request telemetry and alert mail carry no SQL, URLs or recipients. Debug mode is off by default and on staging (`ExceptionRedactionTest`, `FailedJobRedactionTest`, `MonitoringTest`).

### Findings

| Severity | Count | Status |
| --- | --- | --- |
| Critical | 0 | — |
| High | 0 | — |
| Medium | 4 | [S5-01](#s5-01-fix-secrets-kept-out-of-the-session) **fixed** in cyrusmanatad/prm#195; the other three not yet approved |
| Low | 4 | Hygiene, documentation and one behaviour to confirm |

Details are held privately until each fix is merged. The review of historical staging `failed_jobs` rows stays a separate approval in the [monitoring contract](monitoring-contract.md).

### Not covered

Redis persistence and access control, staging log level, and runtime checks. Which further record types should count toward pilot quotas is a product decision (**Assumption / Open**), not a finding.

## Review summary after slices 1–5

All five planned slices are done at `main` revisions `13aa4bc`–`2481add`. Across them: **0 Critical, 2 High** (both user-confirmed, fix before pilot), **17 Medium and 18 Low**. The slice 3 High is fixed and merged in cyrusmanatad/prm#189 ([below](#s3-01-fix-profile-edits-reaching-ended-relationships)); the slice 1 High is fixed and merged in cyrusmanatad/prm#192 ([below](#s1-01-fix-narrowly-scoped-identity-access)). Both High findings are fixed. The first Medium fix, S5-01, is merged in cyrusmanatad/prm#195 ([below](#s5-01-fix-secrets-kept-out-of-the-session)). Each fix is a separate Level 3 change that needs approval, and later features need a delta pass. M6-05 stays open until the High findings are fixed and Medium and Low findings are fixed or accepted with a recorded reason. Who accepts residual risk remains **Assumption / Open** under M6-06 and M6-09.

## S3-01 fix: profile edits reaching ended relationships

Date 2026-12-12. Branch `fix/partner-profile-snapshot`, base `871e918`, commits `e016568` and `bfa667d`; merged 2026-12-13 in cyrusmanatad/prm#189 as `de8adad`. Level 3, plan approved by the user for native execution.

- **Finding (High, Confirmed by the user 2026-12-12):** `app_save_setup_profile` refreshed every shared profile snapshot of the Partner, including those of ended relationships. After either side ended a relationship, later Partner edits (phone, email, address) reached the former Brand, though the contract promises only the profile as last shared.
- **Fix:** migration `2026_12_12_000001_freeze_ended_partner_setup_shares` redefines the function (`database/sql/partner-setup-ended-shares.sql`). A save refreshes only shares whose relationship is active, and first locks the Partner's active relationships `FOR SHARE`, so an ending in progress either commits first and is skipped, or waits.
- **Repair (Confirmed, user decision 2026-12-12: clear rather than keep):** `partner-setup-ended-shares-repair.sql`, loaded only by the migration, clears `profile` and `shared_at` of ended shares last written by a profile save after the relationship ended (matched to the save's audit entry, which has the same transaction time). The copy as last shared was never kept, so it cannot be restored. Contracts stay with the Brand; an ended relationship with neither a profile nor contracts leaves the Brand's list of ended partners.
- **Rollback:** `down()` restores the previous function and fails closed if its definition is not found. It reopens the leak and cannot restore cleared snapshots.

### Verification (disposable Compose project `weavdash-s301`)

| Check | Result |
| --- | --- |
| New test written first: profile edit after the end | Failed before the fix (former Brand saw the new city), passes after |
| New test: repair clears only post-end profile-save snapshots, keeps active, older ended and share-change rows, runs twice | Passes |
| Both tests also assert cross-workspace denial (404) | Pass |
| `rls-fixtures.sql` + `rls.sql` on a fresh database | `RLS_CHECKS_PASSED` |
| Integration (`phpunit.pgsql.xml`) | OK, 45 tests, 923 assertions |
| Acceptance (`phpunit.acceptance.xml`) | 295 tests, 3 skipped; failures: the known `SyntheticRecoveryTest` SMTP case, and the new repair test, whose fixture wrote second-precision timestamps (test fixed; `PartnerSetupTest` then OK, 8 tests, 168 assertions) |
| `migrate:rollback --step=1`, then migrate | Previous function restored; fix reapplied with `weavdash_app` EXECUTE and no `PUBLIC` EXECUTE |
| `php -l`, `pint --test` on changed PHP | Pass |
| `tenancy-reviewer` | No blocking issue; the lock race, a repair that could clear a genuine last-shared copy, and missing denial cases were fixed in `bfa667d` |
| Security review (independent agent; `/security-review` could not resolve `origin/HEAD` in the worktree) | No exploitable or data-exposure finding |

### Not verified

- Locally, the full Acceptance suite was not rerun after the final test-only timestamp fix. CI on #189 ran it in all four clean-setup jobs and the backend job: all seven checks pass, after one rerun of `clean-setup (desktop)` (an unrelated `MonitoringTest` timing flake, fixed in cyrusmanatad/prm#190) and `clean-setup (webkit-desktop)` (the known 900 s browser limit).
- Staging: the migration and its repair need a separately authorized migration run; how many staging rows the repair clears is unknown.
- A save that started before an ending but committed after it under the old function has `updated_at` before `revoked_at` and is not cleared (accepted limitation, under-clears).


## S1-01 fix: narrowly scoped identity access

Date 2026-12-13. Branch `fix/identity-access`, base `6e1563f`, commits `7221647` and `c15c5a0`, then `main` merged in after the Pint security update (cyrusmanatad/prm#193); merged 2026-12-13 in cyrusmanatad/prm#192 as `625961c`. Level 3; the user approved the plan and its five decisions on 2026-12-13.

- **Finding (High, Confirmed by the user 2026-12-12):** `users`, `sessions` and `password_reset_tokens` have no RLS and the runtime role held full `SELECT`, `INSERT`, `UPDATE` and `DELETE` on them through the blanket grant. Runtime SQL reached through an injection or logic bug could delete accounts (cascading into append-only `account_security_events`), mark an email as verified, or set `users.admin_totp_confirmed_at`, which the database operator checks treat as MFA enrolment. The database design requires narrowly scoped identity access.
- **Fix:** migration `2026_12_13_000001_narrow_identity_access` loads `database/sql/identity-access.sql`, mirrored in `runtime-grants.sql`:
  - `users`: no `DELETE`, `TRUNCATE`, `REFERENCES` or `TRIGGER`; `UPDATE` only on `password`, `remember_token`, `appearance`, `registration_workspace_*` and `updated_at`; `INSERT` without `email_verified_at` and `admin_totp_*`. `password_reset_tokens` loses `UPDATE`; `sessions` keeps row access for the session driver.
  - `email_verified_at` and `admin_totp_*` change only through `SECURITY DEFINER` functions on the request actor's own row: `app_verify_account_email` (requires the account's current address, sets the time once), `app_enrol_authenticator` (requires a secret) and `app_advance_authenticator_counter` (enrolled accounts only, strictly forward). The authenticator controllers, operator step-up, privacy export verification and `User::markEmailAsVerified` call them; email verification now runs inside the account's `TenantContext`.
  - `account_security_events.user_id` no longer cascades: an account with security history cannot be deleted, not even by the table owner.
- **Decisions (Confirmed by the user 2026-12-13):** the functions check shape, not the TOTP code, which PHP verifies, and runtime SQL can still set the actor and call them; runtime keeps reading `users.password` and the `sessions` rows (accepted residual risk; owner to be named under M6-06/M6-09).
- **Console tools:** decision 5 planned console-only functions for `platform:grant`, `staging:bootstrap` and the presentation seeders. All three already refuse to run unless connected as `weavdash_migrator`, which owns the tables and is unaffected by runtime grants, so they are unchanged and no console functions were added.
- **Fixtures:** `UserFactory` inserts accounts unverified when the role may not insert `email_verified_at`, then verifies them through the function. This covers the Acceptance, Integration and runtime-role browser fixtures without a control connection. Four test files that set protected columns as the runtime role now use the control connection or the function. The SQLite feature test keeps the tampered-link denial; the valid-link case moved to Acceptance, because verifying needs PostgreSQL.
- **Rollback:** `down()` loads `identity-access-down.sql`: drops the functions, restores the cascade and the previous table grants. No data is discarded. The `runtime-grants.sql` block is skipped once the functions are gone.

### Verification (disposable Compose project `weavdash-s101`)

| Check | Result |
| --- | --- |
| New checks written first: `rls.sql` identity block and `IdentityAccessTest` (6 tests) | Failed before the fix (direct writes allowed, functions missing), pass after |
| `rls-fixtures.sql` + `rls.sql` on a fresh database | `RLS_CHECKS_PASSED`, `IDENTITY_ACCESS_CHECKS_PASSED` |
| Integration (`phpunit.pgsql.xml`) | OK, 45 tests, 923 assertions |
| Acceptance (`phpunit.acceptance.xml`) | 301 tests, 7,064 assertions, 3 skipped; one failure, the known `SyntheticRecoveryTest` SMTP case |
| Unit and Feature (SQLite) | 67 passed after moving the valid-link case to Acceptance |
| `migrate:rollback --step=1`, grants, then migrate and grants again | Grants and cascade restored, then narrowed again; functions dropped and recreated |
| `php -l`, `pint --test` on changed PHP | Pass |
| `tenancy-reviewer` | No blocking or Medium issue. One Low fixed: operator step-up now also requires `admin_totp_confirmed_at`, so a secret without confirmation is refused with 403 instead of a database error; the five affected Acceptance classes then passed (48 tests) |
| Security review (independent agent; `/security-review` not run) | No vulnerability or regression found |
| Browser, desktop and mobile, branch app on the disposable project | `foundation.spec.ts` (registration, verification, recovery, session revocation) 4 passed; `administration.spec.ts` (operator enrolment and step-up) 31 passed, 1 skipped; `owner-mfa.spec.ts` with owner MFA enforced and `REQUIRE_OWNER_MFA=1` 2 passed. A first combined run with enforcement on failed the foundation and administration specs, which expect owners to reach `/workspaces` without enforcement; they pass with the standard setting |

### Not verified

- Locally, the full Acceptance suite was not rerun after the final step-up guard change and the moved valid-link test; the affected classes were. CI on #192 (head `533066c`) then ran the backend job and all four clean-setup jobs, including WebKit: all seven checks pass. The first CI run had stopped at `composer audit` on a new `laravel/pint` advisory that also failed `main`, fixed in #193.
- **Deployment order:** the migration and the code must ship together, and a rollback must take both back. Old code fails against the new grants (MFA and email verification); new code fails without the functions.
- Staging: the migration and grant run need separate authorization; not done.
- A refused counter in a race would surface as a server error rather than a validation message; the callers lock the account row first, so it is not expected to occur.

## S5-01 fix: secrets kept out of the session

Date 2026-12-13. Branch `fix/session-secrets`, base `55e24c2`, commits `168c351` (fix) and `8721e01` (browser fixture), plus a temporary trace setting and its revert (`0070749`, `f5ebef7`); merged 2026-12-13 in cyrusmanatad/prm#195 as `7eefa24`. Level 3 (privacy and secrets); the user approved the plan and its three decisions on 2026-12-13, including turning on session encryption.

- **Finding (Medium):** when a payout method save failed validation (for example a wrong password), Laravel redirected back and flashed the input except the `dontFlash` list, which did not include `value`. The account number, mobile number or PayPal email was then stored in plaintext in `sessions.payload` until the next request, against the Partner setup contract rule that secrets never enter flash messages. `recovery_code` on the authenticator recovery step was flashed the same way. Session encryption was off. A new Acceptance test observed the plaintext payout value in the stored payload before the fix.
- **Fix:**
  - `bootstrap/app.php`: `dontFlash` adds `recovery_code` and `value`. Only the payout form uses a top-level `value` field, and the frontend never reads flashed input, so no screen changes.
  - Session payloads are encrypted at rest: `config/session.php` defaults `encrypt` to `true`, `compose.yaml` and `compose.staging.yaml` set `SESSION_ENCRYPT: 'true'` in the runtime environment (which overrides `env_file`), and `.env.example` now says `true`.
- **Rollout effect (Confirmed by the user 2026-12-13):** existing plaintext sessions cannot be decrypted and are treated as empty, so every user signs in once more after the rollout; rolling back has the same effect. In-progress MFA enrolment, Google linking and join steps held in the session restart. Rotating `APP_KEY` without `APP_PREVIOUS_KEYS` also signs everyone out, as it already did for cookies.
- **Local environments:** a developer `src/.env` copied from the old example still says `SESSION_ENCRYPT=false`. Compose overrides it, but commands run outside Compose (for example `php artisan serve` on the host) keep sessions unencrypted until that line is changed.

### Verification (disposable Compose project `weavdash-s501`)

| Check | Result |
| --- | --- |
| New tests written first: payout save and recovery code flash tests, encrypted payload test (Acceptance, as `weavdash_app`, raw row read through the control connection) | All three failed before the fix (the stored payload held the payout value and the Partner's name in plaintext), pass after |
| `SessionConfigTest` (SQLite): the config default with no `SESSION_ENCRYPT` set | Fails with the old default, passes after |
| Acceptance (`phpunit.acceptance.xml`) | 304 tests, 7,099 assertions, 3 skipped; one failure, the known `SyntheticRecoveryTest` SMTP case. `PartnerSetupTest` and `OwnerMfaTest` rerun after the review follow-ups: OK, 19 tests |
| Integration (`phpunit.pgsql.xml`) | OK, 45 tests, 923 assertions |
| Unit and Feature (SQLite) | 68 passed |
| `php -l`, `pint --test` on changed PHP | Pass |
| `tenancy-reviewer` | No blocking or Medium issue. Low: the encrypted-payload test passes on either the Compose setting or the config default; fixed by adding `SessionConfigTest` for the default. The test now also deletes its session row |
| Security review (independent agent; `/security-review` not run) | No vulnerability found. No other secret field is flashed, and no application code reads `sessions.payload` (revocation deletes by `user_id`); neither review covered the browser fixtures, where CI found one reader. Notes on rollout sign-out and old local `.env` files are recorded above |
| Browser, desktop and mobile, branch app on the disposable project with `session.encrypt` true | `enablement.spec.ts` (Partner setup, wrong-password error, reveal, contract) 2 passed; `owner-mfa.spec.ts` with owner MFA enforced and `REQUIRE_OWNER_MFA=1` 2 passed; `join-links.spec.ts` 4 passed after the fixture fix below |
| CI on the first push (`168c351`) | `backend` and `components` pass. `join-links.spec.ts` "existing identity … can join from Professional" failed on mobile, WebKit desktop and WebKit mobile (76 or 75 other browser tests passed): its CLI fixture `tests/Browser/join-context-fixture.php` rewrote the raw session payload as plain JSON. The fixture now decrypts and re-encrypts when `session.encrypt` is on. `clean-setup (desktop)` failed before checkout code ran, on a 403 from the runner's Microsoft package repository |
| CI on later pushes | WebKit mobile timed out twice in `brand-lead-visibility.spec.ts` (180 s test limit), then passed; a run with traces kept showed a click stalled behind a hovered toast, which pauses its auto-close, until the test limit. A rerun of `main` at the same time passed; per-job suite times for this PR stayed within the range of earlier `main` runs (0.97–1.40 against 0.99–1.41 of the control), and toast and flash behaviour is the same with encryption on and off. Final head `f5ebef7`: all seven checks pass after one rerun of two jobs that hit time limits without a failing test |

### Not verified

- Staging: the one-time sign-out and the `compose.staging.yaml` change need a separately authorized rollout; not done.
- Personal, non-secret fields (emails, phone, address, reasons) are still flashed on validation failure, now only in encrypted form. Flashing no input at all would need a separate decision.
- Browser clicks have no action timeout, so a click blocked by a hovered toast stalls until the test limit instead of failing fast. A separate test change could add a short action timeout or dismiss toasts first.
