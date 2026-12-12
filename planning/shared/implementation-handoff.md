# Current Implementation Handoff

This page is the single resume point for Claude, Codex and human developers. Keep the **Current state** block short and current; record details in evidence files and move superseded entries to the [planning history](history.md).

## Current state

Updated: 2026-12-12. Facts below were checked against Git and the planning records on that date.

- **`main`:** `5e4caee` (2026-12-12), after cyrusmanatad/prm#163–#173 (M6-03 monitoring slices two and three, CI repairs, PHP security updates, WebKit menu focus fix, handoff, contract and staging-record documentation, a visible page-change progress bar on accent headers in #172 and the custom log call review in #173). All seven CI checks pass on #164 and #167.
- **Staging:** images `27ea02b` deployed 2026-12-12 with the Purple-default migration; 17/17 monitoring checks `ok`, no restarts. `main` has since added only the #172 progress-bar UI change (not on staging) and documentation. See the [staging record](staging-deployment.md). Staging secret rotation after the 2026-11-19 incident remains pending.
- **Handed to Claude (Proposal, 2026-12-06):** optional AI pitch drafting under [D08](decisions.md#d08-pitch-drafting-consent) and FUT-02 in the [task register](remaining-tasks.md). Data processing and retention terms and the pilot budget must be confirmed before integration.
- **AI development configuration (2026-12-10):** shared conventions in `AGENTS.md` and nested `src/**/AGENTS.md`, shared skills in `.agents/skills/`, and Claude settings, agents and hooks in `.claude/`.
- **M6-03 monitoring, third slice (2026-12-12, user-selected priority):** `db_transaction_age` (oldest open runtime transaction) merged in cyrusmanatad/prm#164 ([evidence](../m6/monitoring-evidence.md#third-slice-long-held-transactions-2026-12-12)). Deployed and exercised on staging 2026-12-12: `db_transaction_age` fired from a real held transaction and recovered, `db_slow_queries` by override; nine of seventeen checks now exercised ([staging exercise](../m6/monitoring-evidence.md#staging-exercise-slices-two-and-three-2026-12-12-utc)).
- **CI restored (2026-12-12):** Actions jobs had not started since billing failed while the repository was private; it is public again. Three failures that this had hidden are fixed: the source-copy scripts refused the `.claude/skills` symlinks (#165), `composer audit` flagged 16 advisories (#166: Laravel 13.46.0, Guzzle 8.7.0, commonmark 2.10.12, Carbon 3.15.2; Symfony stays on 7.4) and WebKit lost the confirmation dialog's initial focus when opened from a row menu (#167). The WebKit browser step still takes 12–15 minutes against its 900 s limit, so a slow runner can time out without a failed test.
- **Monitoring contract corrected (2026-12-12, cyrusmanatad/prm#169):** exception-log redaction, implemented in `0b1b6bf` on 2026-11-18, was still listed as not done; redaction tests pass 4/26 ([evidence](../m6/monitoring-evidence.md#contract-correction-exception-log-redaction-2026-12-12)).
- **Custom log call review (2026-12-12):** all explicit log calls reviewed, no code change ([evidence](../m6/monitoring-evidence.md#custom-log-call-review-2026-12-12)). **Confirmed (user):** `auth.google.connected` keeps the account's `user_id`. The `log` mailer fallback is now a [release runbook](../m6/release-runbook.md#preconditions) precondition. Historical staging `failed_jobs` rows still need an approved review.
- **M6-10 monitoring documentation (2026-12-12, branch `docs/monitoring-docs-reconcile`):** [operations](deployment-and-operations.md#recovery-observability-and-launch-gates), the root README and the [monitoring contract](../m6/monitoring-contract.md) status now match the delivered monitoring; links checked, no code changed. **API design (branch `docs/api-design-reconcile`):** authorization text now matches the service/`app_has_membership` pattern, and an index links the implemented route contracts; the Partner setup contract's route table still omits the enablement file download. **Architecture (branch `docs/architecture-reconcile`):** request flow, REST/OpenAPI status and implemented modules corrected; M8 status no longer calls Partner setup unmerged.
- **Next step:** the user to confirm inbox receipt of the four 2026-12-12 alert/recovery emails. The approved staging secret rotation is still deferred. Remaining M6-03 items (alert ownership, dead-man/uptime provider) are **Assumption / Open**; container restarts are unobserved and `memory_used` is measured but not exercised.

## How to resume

1. Check `git status`, branches and worktrees; preserve unfinished work.
2. Read the Current state above, then the relevant entries in [remaining tasks](remaining-tasks.md), [decisions](decisions.md) and the milestone folder listed in the [planning index](../README.md).
3. Local setup and commands are in the root [README](../../README.md) and `src/tests/AGENTS.md`. Use Compose project `weavdash` at `http://localhost:8000`.
4. When you stop, update the Current state block and record evidence (the `record-handoff` skill describes the steps).

## Preserved limits

No production release is approved. Required external email delivery, actual screen-reader/full browser zoom/native Safari, current M4/M5 Linux WebKit/full clean-setup coverage and current-candidate remote CI remain unverified. Production MFA, live storage/region/retention/export/deletion operations, recovery/monitoring/operator readiness, pilot validation and commercial decisions remain open under the register. Preserve private draft finance, explicit onboarding initiation, scoped relationships and approval before external outreach.
