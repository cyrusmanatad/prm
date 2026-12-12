**Current checkpoint (2026-11-18):** [local readiness evidence](readiness-evidence.md) now covers encrypted source-offline restore of 68 tables/two documents/matching key/active mail ledger, exception and new failed-job redaction, 80% mail-allocation monitoring, daily-budget enforcement and seeder/CI repairs. [Release/forward-repair runbook](release-runbook.md) prepared. M5 provider receipt/link trials passed in their [controlled scope](../m5/provider-delivery-evidence.md). No new staging or production application deployment. Unpatched dependency advisories, production off-host/R2 recovery/RPO/RTO, hosting/privacy/operators/monitoring providers, final candidate CI/browser/manual/UAT and launch approval remain open. M6 is in progress, not complete. Earlier checkpoints retain their historical scope.

# M6 Pilot and Production Readiness Status

**M6-03 third slice (2026-12-12, local, uncommitted):** long-held runtime transaction check `db_transaction_age` on `feat/monitoring-transaction-age` from `d1cd40b` ([evidence](monitoring-evidence.md#third-slice-long-held-transactions-2026-12-12)). Container restarts, alert ownership and the dead-man provider remain open.

**M6-03 second slice (2026-12-12, merged in cyrusmanatad/prm#163):** host memory and slow database statement checks on `feat/monitoring-memory-slow-queries` ([evidence](monitoring-evidence.md#second-slice-memory-and-slow-statements-2026-12-12)).

**M6-03 checkpoint (2026-11-18):** a first monitoring slice is implemented on `feat/monitoring`, based on `0adb9c7`: scheduled checks for worker/queue, failed jobs, outbox, schedules, upload scans, database connections, disk and request errors/latency, with email/log alerts, a dead-man request and request correlation IDs. See the [contract](monitoring-contract.md) and [local verification](monitoring-evidence.md). Deployed to staging from the unmerged branch and partly exercised there (2026-11-17 UTC); production alert ownership and the dead-man provider are undecided, so M6-03 and M6 remain open.

**M5-08 checkpoint (2026-11-09, D30):** explicit approved follow-up email, opt-in account-only review notices, fair dispatch/leasing/backoff, configurable PostgreSQL budgets and scoped MFA operator diagnostics/resolutions are implemented on `m5/delivery-operations-2026-11-09`, based on `23f1f60`. See the [contract](../m5/delivery-operations-contract.md) and [local verification/environment](../m5/delivery-operations-evidence.md). **Next independent backend work: M5-10 synthetic recovery.** M5-09 provider trials, actual production rate/daily/spend limits, broader administration/small-screen/manual/CI and inherited release gates remain open; M5/M6 are incomplete. No shared/staging migration, real operator provisioning, external mail or deployment occurred. Older checkpoints below retain their historical scope.

**M5-07 checkpoint (2026-11-09):** approval-basis invalidation and bounded expiry reconciliation are implemented on `milestone/continue-2026-11-09`, based on `a89963c`. Real PostgreSQL/Redis acceptance **122/2,708**, integration **35/635**, PHP **42/362**, frontend checks and scoped Chromium desktop/mobile regression pass. See the [contract](../m5/approval-basis-contract.md) and [verification/environment](../m5/approval-basis-evidence.md). **Next: M5-08 operator/delivery/budget contract and implementation.** Only the separate synthetic database was migrated. Two unchanged evidence-checksum scanner findings, broader small-screen/administration/provider and inherited release gates remain open; M5/M6 are incomplete. Older checkpoints below retain their historical scope.

**Current execution scope (2026-10-26, D28):** Codex continues M5 backend/desktop work; Claude owns administration implementation and small-screen UI verification/refinements. M5-02 has [local backend/desktop evidence](../m5/onboarding-lifecycle-evidence.md), with mobile/provider acceptance pending; M5-03 is next for backend work. This does not advance M6 or waive D27 administration and inherited release gates.

Status: **preparation started; operational implementation and acceptance pending** on 2026-10-23. M5's first slice is committed as `efd4fd6`; required M5 work remains open. The user's conditional request to advance toward M6 permits this preparation without changing the roadmap's predecessor/release gates.

**Confirmed D27 priority (2026-10-25):** required platform-owner/super-admin administration is brought forward as ADM-01–ADM-07 before advancing milestones. *(Baseline wording; see current status at the end of this paragraph.)* Start ADM-01 authorization/MFA/bootstrap, then the remaining [administration contract](../administration/contract.md). At that date no admin feature existed. Current status: the console slice is implemented and locally verified ([evidence](../administration/console-evidence.md)); no real owner account exists and no test data has been removed. M5 remains incomplete and its required work is preserved.

## Prepared

- [M6 readiness contract](readiness-contract.md): work packages, dependencies, evidence requirements and completion boundary.
- [Remaining tasks](../shared/remaining-tasks.md): stable IDs preserving unfinished, in-progress, decision-dependent and deferred work from earlier milestones and later scope.
- [Current handoff](../shared/implementation-handoff.md): checkpoint, delivered behavior, actual verification, local environment, next sequence and limits.

This is planning/handoff progress. No M6 restore drill, monitoring implementation, production deployment, hosting selection, new MFA enforcement or pilot/launch acceptance has occurred in this step.

## Next work and dependencies

Under D28, Codex can continue **M5-10 synthetic recovery** after locally verified [M5-08 delivery controls](../m5/delivery-operations-evidence.md). M5-09 external trials and actual production budget values remain open. Claude retains administration and broader small-screen acceptance; D27 still requires the remaining **ADM-01–ADM-07** launch package. Earlier notification/scheduling/draft/reply slices retain their scoped evidence and pending provider/manual checks. Independent synthetic recovery/runbook/monitoring preparation can proceed under **M6-01/M6-03/M6-04**. The [register](../shared/remaining-tasks.md) preserves all other required/deferred tasks; this does not advance M6 acceptance.

M6 acceptance requires implemented required predecessor workflows plus applicable manual, identity, data/privacy, recovery, hosting, security, pilot/UAT and commercial gates. User/provider/reviewer decisions remain open until recorded. Optional AI/mailbox integration and future M7–M9 scope are tracked without becoming mandatory M6 features.

## Verification of this preparation

Initial handoff validation passed: **258 local links/anchors across 15 documents, 44 unique task IDs**, valid handoff task references and all originating milestone categories. Git whitespace checks passed. That documentation step adds no application behavior and relies on the retained [M5 application evidence](../m5/evidence.md) for its recorded scope. No new runtime acceptance or remote-CI claim is made by that preparation. The later formatting follow-up adds **M1-06**, an observed workspace-link accessibility finding; use the [current register](../shared/remaining-tasks.md) for the updated task inventory.
