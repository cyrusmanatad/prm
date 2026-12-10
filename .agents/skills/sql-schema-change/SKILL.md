---
name: sql-schema-change
description: Add or change a WeavDash database table, column, RLS policy or app_* SQL function using the project's SQL-file migration pattern. Use for any change under src/database.
---

# WeavDash schema change

Rules are in `src/database/AGENTS.md`; this is the procedure. Reference implementation: `2026_12_06_000001_add_media_kit_enquiries.php` with `database/sql/media-kit-enquiries.sql`.

1. **Design.** Name the owning column (`org_id` or a relationship), which roles read and write, whether writes go through a `SECURITY DEFINER` function, and whether the data is personal. Check `planning/shared/database-design.md` and the active contract.
2. **SQL file.** Create `src/database/sql/<topic>.sql` with the DDL, indexes, `ENABLE` and `FORCE ROW LEVEL SECURITY`, policies, functions, `REVOKE`/`GRANT` statements, and a short comment naming the decision (for example `D50`).
3. **Grants.** Mirror the grants and revokes in `src/database/sql/runtime-grants.sql`, guarded by `to_regclass(...)` like the existing blocks.
4. **Privacy and quotas.** For tenant or personal data, add a new `<topic>-privacy-inventory.sql` that redefines `app_privacy_inventory` with the new table, and update privacy exports if users should receive the data. Check `app_enforce_pilot_quota`.
5. **Migration.** Add `src/database/migrations/<yyyy_mm_dd>_000001_<verb>_<topic>.php` as a thin wrapper that loads the SQL files. `down()` refuses to discard user data, and restores earlier function definitions it replaced.
6. **Tests.** Add denied cross-workspace and role cases in `src/tests/Integration/rls.sql` or an Acceptance class running as `weavdash_app`.
7. **Verify** with the `verify-change` skill, database row, on a disposable database.
8. **Document** the table in `planning/shared/database-design.md` or the contract, and note that staging needs a separately authorized migration and grant run.
