# Frontend rebuild: baseline evidence

**Scope:** the application before the rebuild, at tag `pre-frontend-revamp` (`1c3bddd`). **Date:** 2026-12-15. **Where:** a disposable Compose project built from an exported copy of the tag, with generated credentials and synthetic data. It was removed afterwards. Staging and the shared `weavdash` stack were not used.

Later results are compared with this page. A failure not listed here counts as a regression.

## Suites

| Suite | Result | Time |
|---|---|---|
| RLS SQL | Passed | 1 s |
| PHP Unit and Feature | 68 passed, 788 assertions | 12 s |
| Integration (PostgreSQL) | 45 passed | 89 s |
| Acceptance (PostgreSQL) | 304 tests, 7,106 assertions: 301 passed, 3 skipped | 10 min |
| Vue types, build | Passed | 2 min |
| Vue unit tests | 314 passed in 52 files | 3 min |
| Browser, Chromium desktop and mobile | 153 passed, 13 skipped | 44 min |
| Owner MFA journey, MFA enforced | 2 passed | 1 min |
| Privacy exports and closure journeys | 9 passed, 1 failed, then passed 3 of 3 reruns | 4 min |

**Commands:** the phases of `src/scripts/check-clean-setup.py`, run so that a failure would not stop later suites, then `owner-mfa.spec.ts` with `REQUIRE_OWNER_MFA=1` and the two privacy specs with their disposable-stack variables set.

## Failures and skips

| Item | Label | Detail |
|---|---|---|
| `privacy-exports.spec.ts:82`, desktop | **Flaky** | The export was still processing when the 15 s wait ended. Cause not established |
| `clean-setup (webkit-desktop)` in CI on `1c3bddd` | **Environment** | The log stops at test 82 with 74 passes and no failed test, which fits the known 900 s limit. `webkit-mobile`, both Chromium jobs, backend and frontend passed |
| 3 `SyntheticRecoveryTest` cases | Skipped | Need the isolated recovery broker |
| 13 browser tests | Skipped | 12 need MFA or privacy settings and were run separately above; 1 applies to mobile only |

`SyntheticRecoveryTest::test_smtp_disconnect_after_data_is_uncertain_and_replay_does_not_contact_smtp`, recorded on 2026-12-12 as a known failure, **passed** twice here. The reason was not investigated, so treat it as environment-dependent.

No failure has an owner yet. **Assumption / Open:** who owns the flaky export test and the WebKit limit.

## Runtime checks

| Check | Result |
|---|---|
| Response from before a workspace switch arrives after it | **Reproduced.** The browser returns to the previous workspace. Simulated, not observed under real network delay. How often it happens in use is unknown |
| Uploads above 2 MB | **Reproduced**, and wider than expected. A 2.6 MiB image is refused with default PHP settings as well as the staging ones; 3.9 MiB gives 413 with staging settings. The application allows 5 MB for images and 10 MB for contracts. Nginx was not tested |
| Brand dashboard says incentives are unavailable | Confirmed in source (`BrandDashboard.vue:774`), not viewed |
| Board values cover one page | Not checked |
| JSON from 20 signed-in workspace and account pages | All returned 200 and JSON. Single requests took 43 to 126 ms |
| Leads JSON | `/partner/leads` already includes relationships and management flags. The assessment was wrong; API-7 is removed |

## Backend baseline update (`a2c74b2`, 2026-12-18)

The results above stay the reference for the Vue application at `1c3bddd`. Backend work in the rebuild starts from `main` at `a2c74b2`, which adds security fixes (cyrusmanatad/prm#189, #192, #195, #197, #198) and dependency updates (#193, #199). Nothing was rerun for this page; the evidence is CI on those pull requests:

| Source | Result |
|---|---|
| #199 (dependency updates, merged as `1e190b7`) | All seven checks passed |
| #198 at its tested head `ee20b08`, merged as `a2c74b2` | Six of seven passed; `clean-setup (webkit-mobile)` stopped at the known 900 s limit with no failed test |
| Staging rollout of `a2c74b2` (2026-12-17) | Migrations, health checks and a 25-step smoke test passed; see the [staging record](../shared/staging-deployment.md) |

A suite failure on `a2c74b2` or later that is not listed here or above counts as a regression.

## Not covered

- A visual walkthrough by a person. The browser journeys exercise every module, but screens were not reviewed for usability.
- Recorded response bodies. Only top-level fields were noted; spike S3 records full contracts.
- Google sign-in (not configured), real email, storage provider, screen reader, zoom and native Safari.
