# Current Implementation Handoff

This page is the single resume point for Claude, Codex and human developers. Keep the **Current state** block short and current; record details in evidence files and move superseded entries to the [planning history](history.md).

## Current state

Updated: 2026-12-10. Facts below were checked against Git and the planning records on that date.

- **`main`:** `47a37e0` (2026-12-09), after cyrusmanatad/prm#158 (Purple default accent) and cyrusmanatad/prm#159 (vendored agent skills). No open pull requests.
- **Staging:** the latest recorded rollout is images `54ad76f` (2026-12-06); later `main` merges are not recorded as deployed. See the [staging record](staging-deployment.md). Staging secret rotation after the 2026-11-19 incident remains pending.
- **Handed to Claude (Proposal, 2026-12-06):** optional AI pitch drafting under [D08](decisions.md#d08-pitch-drafting-consent) and FUT-02 in the [task register](remaining-tasks.md). Data processing and retention terms and the pilot budget must be confirmed before integration.
- **AI development configuration (2026-12-10):** shared conventions in `AGENTS.md` and nested `src/**/AGENTS.md`, shared skills in `.agents/skills/`, and Claude settings, agents and hooks in `.claude/`.
- **Next step:** **Assumption / Open** — the user has not named the next priority. Confirm it, then use the [remaining tasks](remaining-tasks.md) register and the active milestone's `status.md`.

## How to resume

1. Check `git status`, branches and worktrees; preserve unfinished work.
2. Read the Current state above, then the relevant entries in [remaining tasks](remaining-tasks.md), [decisions](decisions.md) and the milestone folder listed in the [planning index](../README.md).
3. Local setup and commands are in the root [README](../../README.md) and `src/tests/AGENTS.md`. Use Compose project `weavdash` at `http://localhost:8000`.
4. When you stop, update the Current state block and record evidence (the `record-handoff` skill describes the steps).

## Preserved limits

No production release is approved. Required external email delivery, actual screen-reader/full browser zoom/native Safari, current M4/M5 Linux WebKit/full clean-setup coverage and current-candidate remote CI remain unverified. Production MFA, live storage/region/retention/export/deletion operations, recovery/monitoring/operator readiness, pilot validation and commercial decisions remain open under the register. Preserve private draft finance, explicit onboarding initiation, scoped relationships and approval before external outreach.
