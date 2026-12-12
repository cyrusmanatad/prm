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
| High | 1 | Severity confirmed by the user 2026-12-12; fix before pilot; fix not yet approved |
| Medium | 2 | One is the per-function review that slices 2–5 cover |
| Low | 2 | Hygiene |

Details are held privately until each fix is merged.

### Not covered

Function bodies and per-function grants, policy expressions per command, and application code paths outside this audit. Slices 2–5 cover these areas.
