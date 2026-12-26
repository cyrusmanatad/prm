# Claude Code Instructions

@AGENTS.md

`AGENTS.md` is the shared source of truth for Claude and Codex. Put project rules there, not here; this file holds only Claude-specific guidance.

## Before changing code

- Check `git status`, the current branch and existing worktrees. Preserve unfinished work from other sessions and agents. To resume milestone work, use the `continue-milestone` skill.
- If documentation conflicts with the code, report the discrepancy instead of silently choosing one.

## Safety

- Project settings deny reading the secret files listed in `AGENTS.md` and block common Bash routes to them. They are a backstop, not a boundary: never print secret files, environment variables, container environments or `docker compose config` output by any route.
- Staging access, PR comments, and destructive Git, Docker or database commands need explicit approval in the current conversation. Pushes, PR creation, merges and clean-up follow the branch workflow in `AGENTS.md`; outside it they need approval too.

## Skills and agents by change level

Apply the change levels in `AGENTS.md`. Use only what the level needs; do not chain skills or delegate to subagents by default.

- **Level 1:** no skills up front; `systematic-debugging` if something fails; the `verify-change` rows for the touched area. No reviewer or handoff.
- **Level 2:** `continue-milestone` when resuming; `brainstorming` only when requirements are open; `test-driven-development` for services, SQL functions and composables; `verify-change`. One reviewer for the affected domain (`tenancy-reviewer` or `ui-reviewer`); `record-handoff` at the end of a slice.
- **Level 3:** `brainstorming`, `writing-plans`, then `executing-plans` (`subagent-driven-development` only for long plans of independent tasks); `sql-schema-change` for `src/database`; `using-git-worktrees` when isolation or parallel work is needed; full `verify-change`. `tenancy-reviewer` and `/security-review` are required for tenancy, authorization, RLS, grants, privacy and database changes; add `ui-reviewer` and browser checks only when screens change significantly. `record-handoff`.

Use `dispatching-parallel-agents` only for independent investigations, and never run Acceptance or Browser suites from parallel agents against the shared stack.

## Vendored skills

The Superpowers skills and `ui-ux-pro-max` in `.claude/skills/` are generic. Project instructions override them.

- Save plans and design notes in the planning layout, never under `docs/superpowers/`. Keep throwaway plans in the session scratchpad; `.superpowers/` ledgers are ignored by Git.
- "Rulings, not stalls" never covers **Assumption / Open** items or new architectural patterns: stop and ask.
- Finish branches through a pull request, as the branch workflow in `AGENTS.md` describes. Never merge into `main` locally, and leave `.claude/worktrees/` entries to Claude Code.
- `verify-change` defines the evidence `verification-before-completion` asks for. For review gates, use `tenancy-reviewer` and `ui-reviewer` rather than a generic reviewer; `/code-review` remains available for general review.
- `ui-ux-pro-max` is manual-only (`/ui-ux-pro-max`). Use it as an accessibility and UX checklist, never as a source of palettes, fonts or styles.

## Claude workflow

- Shared skills live in `.agents/skills/` and are symlinked into `.claude/skills/`: `continue-milestone`, `verify-change`, `sql-schema-change`, `record-handoff`. Edit them in `.agents/skills/`.
- A project hook formats each edited file under `src/` with Prettier or Pint and reports failures or missing tools back to Claude; still run `verify-change` before completion.
- Use auto-memory only for user preferences and decisions that are not already recorded in the repository.
- Keep temporary screenshots, Playwright output and scratch files in the session scratchpad, never in the repository.
- For visual inspection, use the project `playwright` MCP server (headless Chromium, 1440x900) against `http://localhost:8000`; resize to about 390px wide for mobile. Take screenshots without a filename (they go to `/tmp/weavdash-playwright-mcp`) or with an absolute scratchpad path, because named files otherwise land in the repository.
- Use a separate branch or worktree per parallel task; only one session at a time should run Acceptance or Browser tests against the shared `weavdash` Compose stack.

## Completion report

Summarize changes, files affected, verification commands and results, risks or unverified behavior, and recommended next steps.
