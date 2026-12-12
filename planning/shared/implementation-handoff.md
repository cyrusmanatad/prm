# Current Implementation Handoff

This page is the single resume point for Claude, Codex and human developers. Keep the **Current state** block short and current; record details in evidence files and move superseded entries to the [planning history](history.md).

## Current state

Updated: 2026-12-12. Facts below were checked against Git and the planning records on that date.

- **`main`:** `2bce7d8` (2026-12-12), after cyrusmanatad/prm#163–#169 (M6-03 monitoring slices two and three, CI repairs, PHP security updates, WebKit menu focus fix, handoff and contract documentation). All seven CI checks pass on #164 and #167.
- **Staging:** the latest recorded rollout is images `54ad76f` (2026-12-06); later `main` merges are not recorded as deployed. See the [staging record](staging-deployment.md). Staging secret rotation after the 2026-11-19 incident remains pending.
- **Handed to Claude (Proposal, 2026-12-06):** optional AI pitch drafting under [D08](decisions.md#d08-pitch-drafting-consent) and FUT-02 in the [task register](remaining-tasks.md). Data processing and retention terms and the pilot budget must be confirmed before integration.
- **AI development configuration (2026-12-10):** shared conventions in `AGENTS.md` and nested `src/**/AGENTS.md`, shared skills in `.agents/skills/`, and Claude settings, agents and hooks in `.claude/`.
- **M6-03 monitoring, third slice (2026-12-12, user-selected priority):** `db_transaction_age` (oldest open runtime transaction) merged in cyrusmanatad/prm#164 ([evidence](../m6/monitoring-evidence.md#third-slice-long-held-transactions-2026-12-12)). Not deployed.
- **CI restored (2026-12-12):** Actions jobs had not started since billing failed while the repository was private; it is public again. Three failures that this had hidden are fixed: the source-copy scripts refused the `.claude/skills` symlinks (#165), `composer audit` flagged 16 advisories (#166: Laravel 13.46.0, Guzzle 8.7.0, commonmark 2.10.12, Carbon 3.15.2; Symfony stays on 7.4) and WebKit lost the confirmation dialog's initial focus when opened from a row menu (#167). The WebKit browser step still takes 12–15 minutes against its 900 s limit, so a slow runner can time out without a failed test.
- **Monitoring contract corrected (2026-12-12, cyrusmanatad/prm#169):** exception-log redaction, implemented in `0b1b6bf` on 2026-11-18, was still listed as not done; redaction tests pass 4/26 ([evidence](../m6/monitoring-evidence.md#contract-correction-exception-log-redaction-2026-12-12)). Historical `failed_jobs` payloads and custom log calls remain to review.
- **Next step:** exercise the memory, slow-statement and transaction-age checks on staging after a separately approved rollout of current `main`. Remaining M6-03 items (alert ownership, dead-man/uptime provider) are **Assumption / Open**; container restarts are unobserved.

## How to resume

1. Check `git status`, branches and worktrees; preserve unfinished work.
2. Read the Current state above, then the relevant entries in [remaining tasks](remaining-tasks.md), [decisions](decisions.md) and the milestone folder listed in the [planning index](../README.md).
3. Local setup and commands are in the root [README](../../README.md) and `src/tests/AGENTS.md`. Use Compose project `weavdash` at `http://localhost:8000`.
4. When you stop, update the Current state block and record evidence (the `record-handoff` skill describes the steps).

## Preserved limits

No production release is approved. Required external email delivery, actual screen-reader/full browser zoom/native Safari, current M4/M5 Linux WebKit/full clean-setup coverage and current-candidate remote CI remain unverified. Production MFA, live storage/region/retention/export/deletion operations, recovery/monitoring/operator readiness, pilot validation and commercial decisions remain open under the register. Preserve private draft finance, explicit onboarding initiation, scoped relationships and approval before external outreach.
