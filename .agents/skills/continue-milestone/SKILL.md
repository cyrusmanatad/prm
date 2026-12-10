---
name: continue-milestone
description: Resume WeavDash work from the repository's handoff, status and Git state when asked to continue where development left off, pick up a milestone, or recover a handoff. Not for unrelated one-off tasks.
---

# Continue WeavDash work

Recover the stopping point, then implement the next unfinished, authorized slice. Continuing does not authorize deployment, staging or live-data operations, pushes or external messages.

## Recover context

1. Read root `AGENTS.md` and inspect `git status`, the current branch, `git worktree list` and recent history. Preserve uncommitted work from other sessions.
2. Read the top of `planning/shared/implementation-handoff.md` (current resume point) and `planning/shared/remaining-tasks.md`.
3. Use `planning/README.md` to find the active milestone folder, then read `planning/<milestone>/status.md` and its `*-contract.md`. Read predecessor status only where its gates affect the next slice.
4. Check `planning/shared/decisions.md` for decisions the slice depends on, and `planning/shared/implementation-roadmap.md` for acceptance gates.
5. The highest-numbered milestone is not itself authorization. Resolve conflicts using decisions, dates, commits, code and evidence; ask only when a conflict blocks a sound next step.

## Resume

- State the recovered stopping point, the next slice and any gate affecting it, then continue unless a decision is required.
- Read the relevant code and tests before editing, and follow the nested `AGENTS.md` conventions under `src/`.
- Do not turn **Assumption / Open** items into behaviour. Continue independent authorized work while waiting for a decision.
- If an environment failure repeats without new evidence, record the blocker instead of retrying.

## Finish

Verify with the `verify-change` skill, then record the result with the `record-handoff` skill. Keep implementation, automated verification, manual acceptance and production readiness distinct. Do not hardcode milestone numbers or historical test counts.
