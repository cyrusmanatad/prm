**2026-11-18 local follow-up:** framework exception reporting and newly persisted database-UUID failed-job exception text now exclude messages, SQL/bindings, context and trace arguments. New mail-budget monitoring warns at 80% of either active allocation. Tests, scope and remaining custom-log/historical-payload/provider-spend limits are in [readiness evidence](readiness-evidence.md). Not deployed by this change; external alert ownership/provider and final checks remain open.

## Staging exercise: slices two and three, 2026-12-12 UTC

Deployed to staging as images `27ea02b` ([staging record](../shared/staging-deployment.md)). Alert mail goes to the one user-provided address through the existing SMTP provider.

| Exercise | Result |
|---|---|
| Baseline | All seventeen checks `ok` within a minute of start: `memory_used` 54, `db_slow_queries` 0, `db_transaction_age` 0. |
| Real fault: `db_transaction_age` | A runtime-role connection in the app container held an idle transaction from 08:16:24 for 450 s. The scheduled check fired at 08:22:04 (value 338 s, limit 300) and recovered at 08:24:06 after the rollback. Both lines are in the scheduler's JSON log. An earlier 330 s hold ended before any run measured it at the limit; checks run once a minute, so a hold must outlast the limit by about a minute. |
| Alert path by one-off override: `db_slow_queries` | A manual `monitor:check` at 08:15:24 with the limit set to 0 put the check in `firing`; the next scheduled run recovered it at 08:16:06 (logged). The override run's own alert line went to that command's discarded output, so the state is the evidence. This exercises alert state and mail, not a real slow statement. |
| `memory_used` | Measured only (54–56%). Its 5-minute hold means an override cannot fire it before a normal scheduled run resets it. |

No `monitor.mail_failed` lines were logged. Expected mail: 4 messages (2 alerts, 2 recoveries). **Inbox receipt is not confirmed here.**

Now exercised on staging: nine of seventeen checks. Not exercised: `memory_used`, `redis`, `queue_depth`, `outbox_uncertain`, `mail_transport`, `delivery_budget`, `upload_scan_backlog` and `db_connections`; a real slow statement; reminders; the dead-man request.

## Custom log call review, 2026-12-12

Scope: code review of every explicit log call, `report()` hook, request-log context and scheduled-command output under `src/app`, `src/routes`, `src/bootstrap` and `src/config` at `0254095`. No code change. Historical `failed_jobs` rows were not reviewed: the meaningful rows are on staging, which needs separate approval.

| Call | Context | Result |
|---|---|---|
| `monitor.request` | Method, route pattern (`unmatched` otherwise), status, ms | Safe: no URL, so capability tokens stay out. |
| `monitor.slow_query`, `monitor.alert`, `monitor.mail_failed`, `monitor.ping_failed` | Connection name, check name, value, limit, action, exception class | Safe. |
| `application.exception` | `SanitizedExceptionDetails` | Safe (covered by the redaction tests). |
| `privacy.exports.cleanup_failed`, `privacy.uploads.reconciliation_failed`, `privacy.uploads.reconciled` | Counts; findings are totals by kind | Safe: no storage keys. |
| `auth.google.connected` (`GoogleController::attach`, info level) | `user_id` | **Confirmed (user, 2026-12-12): keep the user ID.** The only log line that names an account; recorded as a deliberate exception to the contract's "never an account" rule. Below staging's `warning` level, so it is not written there. No test covers the line. |
| Request log context | Server-generated `request_id` | Safe. |
| Scheduled command output | Counts only, and discarded by the scheduler | Safe. Operator-run commands (`staging:*`, Brand rollout approvals) print names to the operator's terminal only. |

Exception messages read in code (`getMessage()`) become validation errors shown to the user, which are not reported.

**Configuration risk:** `config/mail.php` and `config/monitoring.php` fall back to the `log` mailer when `MAIL_MAILER` is unset, which would write whole messages, including sign-in and reset links, into the logs. Staging sets `smtp`, local Compose sets `array`. Added as a [release runbook](release-runbook.md#preconditions) precondition rather than a code change, because the production topology is still open.

Not verified: historical `failed_jobs` payloads on staging; runtime log output (review of code only).

## Contract correction: exception-log redaction, 2026-12-12

Scope: documentation only. The [contract](monitoring-contract.md) still listed exception-log redaction as not done, although `0b1b6bf` (2026-11-18) added `ReportSanitizedException` and `SanitizedFailedJobProvider`. Corrected in cyrusmanatad/prm#169, merged into `main` as `2bce7d8`. No code change.

| Gate | Result |
|---|---|
| `php artisan test --filter='ExceptionRedactionTest\|FailedJobRedactionTest'` on the local `weavdash` stack at `1e09ef3` | **4 tests / 26 assertions passed.** |
| Relative links | `readiness-evidence.md` resolves. |

Not verified: historical `failed_jobs` payloads and custom log calls (still open in the contract); CI was not awaited (Markdown-only PR).

## Third slice: long-held transactions, 2026-12-12

Scope: branch `feat/monitoring-transaction-age`, working tree based on `d1cd40b`; merged in cyrusmanatad/prm#164 as `971b4a1` after all seven CI checks passed on `4c0cfbd` (backend, components, GitGuardian and clean-setup in Chromium and Linux WebKit, desktop and mobile). Adds `db_transaction_age` ([contract](monitoring-contract.md#signals)): the age of the oldest open transaction of another `weavdash_app` session, read from `pg_stat_activity`. No schema, route or UI change. Not deployed or exercised on staging. **M6-03 remains open.**

Environment: disposable Compose project `weavdash-mon` (existing `weavdash-app` image with the working tree mounted, PHP 8.5.11, PostgreSQL 16, Redis, no ClamAV, no published ports, logs to stderr), freshly migrated and granted, then removed.

| Gate | Result |
|---|---|
| New test failed first | `MonitoringTest::test_the_oldest_open_runtime_transaction_is_measured_by_age_only` errored (no `db_transaction_age`) before the change. |
| `MonitoringTest` | **11 tests / 115 assertions passed.** New case: 0 with no other transaction; a second runtime connection holding a transaction for 3 s is reported (value 3–59 s, breached at a 2 s limit) while the evaluating session's own transaction is excluded; 0 again after rollback. |
| Full acceptance suite, fresh database | **293 tests / 6,923 assertions: 285 passed, 3 skipped, 5 failed.** The same five failed on `main` in the [second slice](#second-slice-memory-and-slow-statements-2026-12-12): two `MediaKitImagesTest` and one `OnboardingSecurityTest` case (no ClamAV), `SyntheticRecoveryTest` SMTP disconnect and `ProfessionalHubTest::test_expired_public_profile_stays_readable_and_capture_is_paused`. |
| PHP unit/feature (in container, host user) | **67 tests / 789 assertions passed.** As the image user, five storage tests fail with `UnableToCreateDirectory` on the mounted tree; environmental. |
| `php -l`, Pint | Passed. |

Not verified: staging exercise and alert mail, transactions held by migration or operator sessions (not visible to the runtime role by design).

## Second slice: memory and slow statements, 2026-12-12

Scope: branch `feat/monitoring-memory-slow-queries`, working tree based on `65fd069`. Adds `memory_used` and `db_slow_queries` ([contract](monitoring-contract.md#signals)); no schema, route or UI change. Local verification only: not committed, deployed or exercised on staging. **M6-03 remains open.**

Environment: disposable Compose project `weavdash-mon` (existing `weavdash-app` image with the working tree mounted, PHP 8.5.11, PostgreSQL 16, Redis, no ClamAV, no published ports), freshly migrated and granted.

| Gate | Result |
|---|---|
| New tests failed first | `MonitoringTest`: the memory test errored (no `memory_used`) and the slow-statement test failed (no count) before the change. |
| `MonitoringTest`, `MailBudgetTest`, `PlatformConsoleTest` | **38 tests / 654 assertions passed.** New cases: memory from a fixture `meminfo` (92% breached), omitted for a file without the fields and for a missing file; a slow statement increments the per-minute counter with a TTL, appears in `measure()`, and is logged with only `connection` and `ms` (no SQL, no binding value); disabled counting adds nothing. |
| Full acceptance suite, fresh database | **292 tests / 6,915 assertions: 284 passed, 3 skipped, 5 failed.** The same five fail with the change stashed: two `MediaKitImagesTest` and one `OnboardingSecurityTest` case need ClamAV, `SyntheticRecoveryTest` SMTP disconnect (known fixture failure) and `ProfessionalHubTest::test_expired_public_profile_stays_readable_and_capture_is_paused` (404; not investigated). On a reused database `PresentationDatasetTest` also refuses to run, as designed. |
| PHP unit/feature (in container) | **67 tests / 789 assertions passed.** |
| `php -l`, Pint | Passed. |

Not verified: staging exercise and alert mail for both checks, real slow-statement load, host-versus-container memory readings on the staging host, Integration suite and CI (no database change).

# M6-03 monitoring verification — 2026-11-18

Scope: first monitoring slice on `feat/monitoring`, working tree based on `0adb9c7`. [Contract](monitoring-contract.md). Local verification only: no staging or production migration, deployment or external mail. **M6-03 remains open.**

Environment: disposable source-mounted Compose project `weavdash-admin` (PHP 8.5.11, PostgreSQL 16, Redis; no ClamAV, no long-running worker or scheduler). No UI changed.

| Gate | Result |
|---|---|
| Migration | `2026_11_18_000001_add_monitoring` applied, rolled back and reapplied; runtime grants reapplied. |
| Monitoring acceptance (runtime role, real PostgreSQL/Redis) | `MonitoringTest`: **8 tests / 99 assertions passed**. Covers function-only alert state under forced row security, hold/fire/remind/recover transitions, rejected invalid input and unknown observation sources, an aggregate-only snapshot, worker heartbeat (missing is breached), failed-job alert and recovery mail with no job content, log-only mode, the dead-man request and its failure, server-generated request IDs and request counters. |
| Full acceptance suite | **176 tests / 4,092 assertions: 171 passed, 3 skipped, 2 failed.** Both failures are in tests this change does not touch: `OnboardingSecurityTest` scanner rejection (this stack has no ClamAV) and `SyntheticRecoveryTest::test_smtp_disconnect_after_data_is_uncertain…` (its SMTP fixture process exits 1; it fails identically with this change stashed). Neither has been run on a stack where it is expected to pass. |
| PHP unit/feature | **42 tests / 362 assertions passed**. |
| Pint | Passed, 216 files. |
| PostgreSQL schema check | `scripts/check-postgres-schema.py` passed. |
| End-to-end run | `schedule:run` queued the worker heartbeat and ran `monitor:check`; a worker pass recorded the heartbeat; `monitor:check` then reported all fourteen checks, with alerts and recoveries emitted as JSON log lines when run with the staging log settings. |

## Changed with existing behavior

- `app_record_observation` now accepts `worker` as well as `scheduler`. `PlatformConsoleTest` used `worker` as its example of an unknown source; it now uses `scanner`.
- Every response carries `X-Request-Id`.

## Staging exercise — 2026-11-17 UTC

Deployed to staging as recorded in the [staging log](../shared/staging-deployment.md). Alert mail goes to one user-provided address through the existing SMTP provider.

| Exercise | Result |
|---|---|
| Baseline | All fourteen checks `ok` within two minutes of the update; scheduler and worker heartbeats recorded. |
| Real fault: worker stopped at 17:04 | `worker_heartbeat` fired at 17:10 (value 360 s: 240 s limit plus the 2-minute hold). Worker restarted at 17:10; recovered at 17:11. Both lines are in the scheduler's JSON log; no `monitor.mail_failed` was logged. |
| Alert path by one-off threshold override (16:54) | `failed_jobs`, `outbox_lag`, `schedule_lateness`, `disk_used`, `http_errors` and `http_slow` fired from a manual `monitor:check` run with their limits set to zero, and all six recovered on the next scheduled run. This exercises alert state and mail, not a real fault in those signals. |
| Defect found | With the staging log channel, the scheduler discards the output of scheduled commands, so alert log lines from the scheduled `monitor:check` were lost. Fixed in `3d5e593` by scheduling the check in-process; confirmed by the worker exercise above. The same loss still applies to the other scheduled commands' own output, which this change does not touch. |

Expected mail: 14 messages (7 alerts, 7 recoveries). **Receipt in the inbox is not confirmed here**; for the six override alerts and their recoveries, a mail failure would not have been visible in the logs captured.

Not exercised on staging: `redis`, `queue_depth`, `outbox_uncertain`, `mail_transport`, `delivery_budget`, `upload_scan_backlog` and `db_connections` (they need a sustained real fault or shared-data changes), reminders, and the dead-man request.

## Not verified

- Integration suite (`phpunit.pgsql.xml`), `rls.sql`, browser journeys and CI were not run.
- The dead-man request against a real service, and inbox receipt of alert mail.
- CI results for `3d5e593`.
