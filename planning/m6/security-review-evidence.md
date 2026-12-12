# M6-05 Security Review Evidence

Findings from the approved [review plan](security-review-plan.md). Each slice records its revision; later features need a delta pass. Fixes are proposed separately and need their own approval.

## Slice 1: database audit and suite baseline, 2026-12-12

**Revision:** `src/` identical to `main` `13aa4bc`. **Environment:** disposable Compose project `weavdash-m605` with no published ports, new volumes, 59 migrations and `scripts/grant-runtime.php`; removed after the run. The shared `weavdash` stack was not touched.

### Commands and results

| Step | Result |
| --- | --- |
| Read-only catalog audit as `postgres`, before any test fixture (role attributes, RLS and forced RLS, policies, views, `SECURITY DEFINER` hygiene, `PUBLIC` execute, runtime table privileges, schema `CREATE`, test helpers) | Completed; findings below |
| `Integration/rls-fixtures.sql`, then `Integration/rls.sql` | `RLS_CHECKS_PASSED` |
| `phpunit -c phpunit.pgsql.xml` (Integration) | OK, 45 tests, 923 assertions |
| `phpunit -c phpunit.acceptance.xml` (Acceptance, as `weavdash_app`) | 293 tests, 6,966 assertions: 289 passed, 3 skipped, 1 failed. The failure is `SyntheticRecoveryTest::test_smtp_disconnect_after_data_is_uncertain_and_replay_does_not_contact_smtp`, the recorded environment failure that also fails on unchanged `main` without the isolated recovery broker ([administration handoff](../administration/implementation-handoff.md)). The three skips need the recovery broker. |

An independent `tenancy-reviewer` read the raw audit output and the SQL; the findings below include its assessment, with its main claim re-checked in the SQL.

### Controls confirmed

- `weavdash_app` is not a superuser, has no `BYPASSRLS`, `CREATEROLE` or `CREATEDB`, belongs to no role and owns no object; it cannot create objects in `public`, and neither can `PUBLIC`.
- Every tenant table has RLS enabled and forced. No policy has a literal `true` condition. There are no views.
- Every `SECURITY DEFINER` function (159, all owned by `weavdash_migrator`) fixes `search_path` starting with `pg_catalog`, and none is executable by `PUBLIC`.
- `PUBLIC` can execute only `app_actor()`, `app_org()` and two trigger functions, which read the caller's own settings or cannot be called directly.
- No test-only helper exists before fixtures are loaded.

### Findings

| ID | Severity | Finding | Evidence | Proposed fix |
| --- | --- | --- | --- | --- |
| S1-01 | **High (provisional)** | Identity tables have no database backstop. `users`, `sessions` and `password_reset_tokens` have no RLS and carry full `SELECT`, `INSERT`, `UPDATE`, `DELETE` for the runtime role through the blanket grant. Through a SQL injection or application bug, runtime SQL could read password hashes and session IDs, create reset tokens, or set `users.admin_totp_confirmed_at`, which the database operator checks treat as MFA enrollment. Deleting a user cascades into append-only `account_security_events`. No application code deletes users. Not Critical: exploitation needs a separate injection or logic bug. **Assumption / Open:** High assumes the database design's "narrowly scoped identity access" is a requirement; read as advice, this is Medium. | `runtime-grants.sql:3`; `platform-governance.sql:69`; `platform-console.sql:25`; `owner-mfa.sql:6,12`; [database design](../shared/database-design.md#ownership-and-tenant-isolation) | Revoke `DELETE` on `users`; column-level `UPDATE`; move `admin_totp_*` and `email_verified_at` writes behind guarded functions or a trigger; reconsider the cascade into `account_security_events` |
| S1-02 | Medium | Function-only and append-only tables keep runtime `UPDATE` and `DELETE` (most also `SELECT` and `INSERT`), relying on forced RLS alone. Effectively denied today: no permissive policy exists for those commands. But isolation rests on one layer, and because the blanket grant covers all tables, any new function-only table starts writable. Affected: the 15 tables with no policy (for example `platform_audit`, `support_grants`, `account_recovery_codes`, `monitor_checks`) and append-only tables such as `audit_logs`, `pipeline_activities`, `onboarding_submissions`, `memberships`, `platform_grants` and the finance command and allocation tables. Other function-only tables (`privacy_export_events`, `workspace_sign_ins`, `mail_budget_*`, `upload_reconciliation_*`) are already revoked. | `runtime-grants.sql:3`; audit sections C and H | Add `REVOKE` blocks to `runtime-grants.sql`: `ALL` on no-policy tables, `UPDATE, DELETE` on append-only tables |
| S1-03 | Medium | Inside the 159 `SECURITY DEFINER` functions, RLS gives no backstop because their owner bypasses it; each function body is the only control. This audit cannot judge them. | Audit section G | Review per function in slices 2–5, with a denying cross-workspace test for each |
| S1-04 | Low | All 129 policies apply to `PUBLIC` rather than `weavdash_app`. No effect today: only the runtime role has table privileges, and the migration role bypasses RLS. | Audit section C2 | Use `TO weavdash_app` in new policies |
| S1-05 | Low | `jobs`, `job_batches` and `failed_jobs` keep runtime DML and `failed_jobs` has no RLS, although queues run on Redis. Whether `failed_jobs` payloads hold personal data is unverified. | Audit section B; `compose.yaml` | Confirm payloads carry scalar IDs only; trim grants if unused |

### Not covered

Function bodies and per-function grants, per-command policy expressions beyond the reviewer's reading of the SQL files, `failed_jobs` contents, and application code paths that write identity columns outside the controllers found. Slices 2–5 cover these areas.
