# Claude Code Instructions

@AGENTS.md

`AGENTS.md` is the shared source of truth for Claude and Codex. Put project rules there, not here; this file holds only Claude-specific guidance.

## Before changing code

- Check `git status`, the current branch and existing worktrees. Preserve unfinished work from other sessions and agents.
- Find the resume point in [planning/shared/implementation-handoff.md](planning/shared/implementation-handoff.md) and the relevant milestone contract/status through [planning/README.md](planning/README.md).
- Inspect the existing code before choosing a pattern. Backend data access is service classes with query builder/raw SQL and PostgreSQL RLS (`src/app/Tenancy/TenantContext.php`, `src/database/sql/`), not Eloquent models or Policies; do not introduce new patterns without approval.
- If documentation conflicts with the code, report the discrepancy instead of silently choosing one.

## Safety

- Never read or print local secret files (`.env`, `staging.env`, `docs/demo-user.txt`, `docs/demo-stg.json`); project settings deny them.
- Staging access, pushes, PR creation/merge and destructive Docker or database commands need explicit approval in the current conversation.
- A passing SQLite suite does not prove tenant isolation; use the PostgreSQL suites described in `README.md`.

## Claude workflow

- Shared skills live in `.agents/skills/` and are symlinked into `.claude/skills/`: `continue-milestone`, `verify-change`, `sql-schema-change`, `record-handoff`. Edit them in `.agents/skills/`.
- After backend or schema changes, run the `tenancy-reviewer` agent; after UI changes, run `ui-reviewer`. Use `/code-review` and `/security-review` for general review.
- A project hook formats each edited file under `src/` with Prettier or Pint; still run `verify-change` before completion.

- Use auto-memory only for user preferences and decisions that are not already recorded in the repository.
- Keep temporary screenshots, Playwright output and scratch files in the session scratchpad, never in the repository.
- For visual inspection, use the project `playwright` MCP server (headless Chromium, 1440x900) against `http://localhost:8000`; resize to about 390px wide for mobile. Take screenshots without a filename (they go to `/tmp/weavdash-playwright-mcp`) or with an absolute scratchpad path, because named files otherwise land in the repository.
- Use a separate branch or worktree per parallel task; only one session at a time should run acceptance or browser tests against the shared `weavdash` Compose stack.

## Completion report

Summarize changes, files affected, verification commands and results, risks or unverified behavior, and recommended next steps.
