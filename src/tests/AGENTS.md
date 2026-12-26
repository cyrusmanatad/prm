# Test Conventions (`src/tests`)

Commands run from the repository root unless noted; see the root [README](../../README.md) for setup.

| Suite             | Config                                    | What it proves                                                            | How to run                                                                                                                                     |
| ----------------- | ----------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `Unit`, `Feature` | `phpunit.xml` (SQLite)                    | Pure logic only; tenant migrations are skipped and `TenantContext` throws | `php artisan test` in `src/`                                                                                                                   |
| `Integration`     | `phpunit.pgsql.xml`                       | PostgreSQL behaviour and RLS                                              | `docker compose --env-file src/.env run --rm app vendor/bin/phpunit -c phpunit.pgsql.xml`                                                      |
| RLS SQL           | `Integration/rls-fixtures.sql`, `rls.sql` | Cross-tenant invisibility as `weavdash_app`                               | `psql` commands in the README                                                                                                                  |
| `Acceptance`      | `phpunit.acceptance.xml`                  | End-to-end services as the restricted role                                | `docker compose --env-file src/.env run --rm -T acceptance` (add `vendor/bin/phpunit -c phpunit.acceptance.xml --filter <Test>` for one class) |
| `Frontend`        | `vitest.config.ts`                        | Vue components and composables                                            | `npm test` in `src/`                                                                                                                           |
| `Browser`         | `playwright.config.ts`                    | User journeys against the running app                                     | `COMPOSE_PROJECT_NAME=weavdash npm run test:browser -- <spec> --project=desktop --project=mobile` in `src/`                                    |

- Integration, RLS SQL and Acceptance suites need a migrated, disposable database: the fixtures install test-only helpers. Do not run them against a database holding demo or presentation data you need; use a separate Compose project (`-p <name>`) instead.
- A SQLite pass never proves tenant isolation. Tenant changes need a denied cross-workspace case and role coverage in Integration or Acceptance.
- Browser helpers default to the Compose project `weavdash-m1`; set `COMPOSE_PROJECT_NAME=weavdash` for the standard setup. WebKit projects run in CI only: on `main`, by hand, and for pull requests that change the Vue screens.
- Browser output defaults to a temporary directory; never write screenshots into the repository.
- Only one session at a time should run Acceptance or Browser suites against the shared `weavdash` stack.
- Worker/scheduler crash recovery and process-restart checks use their own environments (`compose.recovery.yaml`, `scripts/check-process-restarts.py`); see the README before running them.
