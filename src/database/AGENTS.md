# Database Conventions (`src/database`)

Root [AGENTS.md](../../AGENTS.md) rules still apply.

- **Schema lives in SQL files.** Put DDL, RLS policies and `app_*` functions in `database/sql/<topic>.sql`. The migration is a thin wrapper: it skips on non-PostgreSQL drivers only in `testing`, throws elsewhere, then runs `DB::unprepared(file_get_contents(database_path('sql/<topic>.sql')))`. See `2026_12_06_000001_add_media_kit_enquiries.php`.
- **Every tenant table:** `org_id` (or the relationship columns), `ENABLE` and `FORCE ROW LEVEL SECURITY`, and policies using `app_org()` and `app_has_membership(...)`. Add indexes for the foreign keys you filter on.
- **Functions:** `SECURITY DEFINER` functions set `search_path=pg_catalog,public`, schema-qualify objects, `REVOKE ALL ... FROM PUBLIC` and `GRANT EXECUTE` only to `weavdash_app`.
- **Grants:** mirror new grants and revokes in `database/sql/runtime-grants.sql`, because `scripts/grant-runtime.php` re-grants all tables after every migration.
- **Privacy:** add new personal or workspace tables to the closure inventory (`app_privacy_inventory`, redefined in a new `*-privacy-inventory.sql`) and, where users should receive the data, to privacy exports (`app/Services/PrivacyExportData.php`). Check whether pilot quotas (`app_enforce_pilot_quota`) count the new records.
- **Rollback:** `down()` must refuse to discard user data (throw and ask for a forward fix). Keep `*-down.sql` files where a migration has one. Never edit a migration that has been applied; add a new one.
- **Never** run `migrate:fresh` or `db:wipe` on the shared stack, or migrate staging, without explicit approval.
- **Tests:** cover cross-workspace denial in `tests/Integration/rls.sql` or an acceptance test running as `weavdash_app` (see [`src/tests/AGENTS.md`](../tests/AGENTS.md)).
