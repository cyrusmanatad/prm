# Spike S4 (dependency set): execution prompt for Codex

**Approved (2026-12-18, Wave 1).** Give this to a Codex session started in the S4 worktree. It needs no earlier conversation. It can run at the same time as spike S1 because it uses no Docker and does not touch `src/`.

---

You are running **feasibility spike S4 (dependency compatibility)** for the WeavDash frontend rebuild (decision D51). This is a throwaway experiment. Its only lasting output is a findings report and an exact version list. Follow `AGENTS.md`, which is the shared instruction file.

## Read first
- `planning/revamp/architecture.md`: section **C9**, the dependency table with its pinned versions and notes, "Spike S4: compatibility" and "Upgrade conventions"; and the repository layout in C1 (`apps/prm`, `apps/web`, `packages/ui`, `packages/eslint-config`, `packages/typescript-config`).
- `planning/revamp/roadmap.md`, task 1.8 and gate G1 (you decide nothing; the user approves the pinned set at G1).

## Baseline
- **Experimental baseline:** application code at **`a2c74b2`** (the code running on staging). The worktree is branched from the `main` commit that merged documentation PR #200. That commit changes only Markdown, so its application code is identical to `a2c74b2` and it also contains these planning documents. Check before starting: `git diff --stat a2c74b2 HEAD -- src` must list only `src/resources/js/AGENTS.md`.
- The tag `pre-frontend-revamp` (`1c3bddd`) is the frozen **Vue functional reference**. Never base experiments on it or modify it.

## Isolation
- Work in the worktree `weavdash-spike-s4`, next to the main checkout, on branch `revamp/1-spike-s4` (prepared by the main session; if missing, create them from the `main` commit described above). Do all the work in a new folder `spike-s4/` inside it. Commit there so the experiment is reproducible, but never push the branch, open a PR or merge it.
- Do **not** touch `src/`, the existing npm lockfile, CI, the Compose files, the shared `weavdash` stack or Docker. Do not read or print `.env` files or any other secret file listed in `AGENTS.md`.
- Another agent (Claude, spike S1) may be using a Compose stack at the same time. Keep CPU-heavy steps sequential, and don't start containers.

## Work
1. In `spike-s4/`, create a minimal pnpm 11 workspace with Turborepo 2: a Vite 8 React 19 app, a Next.js 16 app with a fully static export, and one shared `ui` package used by both, plus the two config packages. Use **exact versions** through the pnpm catalog, with one lockfile, strict peer dependencies and install scripts allowed by list only.
2. Include, at minimum: TanStack Router, Query and Table 8.21; React Hook Form, Zod 4 and `@hookform/resolvers` (decide between 6.0 and the last 5.x); Tailwind 4.3 with its Vite plugin; one copied shadcn/ui component built on Radix; ESLint 10 with typescript-eslint 8 (fall back to ESLint 9.39 only if a plugin fails, and record why); TypeScript 6.0.x; Vitest 4.1; Mock Service Worker 2.15; the Playwright version the existing suite uses (read it from `src/package.json`); dnd-kit `core` 6.x.
3. Run a frozen install, type check, lint, unit tests and both builds. Add one small Playwright test that proves **keyboard dragging** with dnd-kit works.
4. Apply the version policy: releases newer than seven days are not used unless they fix a security issue. Run `pnpm audit` and report high or critical findings.

## Pass criteria (from C9)
A strict install with **no peer overrides and no ignored errors**; type check, lint, tests and both builds pass; keyboard drag works.

## Stop and escalate
- Passing needs a peer override, an ignored error, or a major version different from C9.
- A required package has a high or critical advisory with no fix.
- Anything would need changes outside `spike-s4/`.

## Deliverable
- `planning/revamp/spikes-evidence-s4.md` in your worktree: date and revision; the exact version of every direct dependency; commands and results; every peer warning and how it was resolved; the audit result; rejected alternatives; a recommended pinned set for G1. No secrets.
- Estimated effort: about one day. Then stop and report. Do not delete the worktree without approval.
