---
name: record-handoff
description: Record WeavDash verification evidence and update status and handoff documents so another agent or developer can continue without this conversation. Use at the end of a slice, before switching agents, or when asked to write a handoff.
---

# Record evidence and a handoff

Follow the planning rules in root `AGENTS.md` (folder layout, evidence labels, no retained screenshots).

1. **Evidence.** Add or update `planning/<milestone>/<topic>-evidence.md` (or `planning/shared/` for cross-milestone work). Include scope, date, branch and revision, commands with results and counts, viewports and visual findings for UI work, and an explicit "Not verified" list.
2. **Status.** Update `planning/<milestone>/status.md` and the relevant contract when behaviour or acceptance changed. Mark tasks in `planning/shared/remaining-tasks.md`.
3. **Resume point.** Update the current-state entry at the top of `planning/shared/implementation-handoff.md`: what changed, branch and base commit, verification, open gates and decisions, and the concrete next step. Keep it short and link to evidence instead of repeating it.
4. **Indexes.** Add new documents to `planning/README.md` and `planning/evidence.md`, and check that relative links resolve.
5. **Labels.** Keep **Confirmed** for explicit user decisions only; use **Proposal** or **Assumption / Open** for everything else.
6. Never record credentials, tokens, private demo passwords or staging secrets.
