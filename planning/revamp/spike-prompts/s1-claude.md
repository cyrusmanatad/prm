# Spike S1 (API routing): execution prompt for Claude Code

**Approved (2026-12-18, Wave 1).** Paste this into a Claude Code session started at the repository root. It needs no earlier conversation.

---

You are running **feasibility spike S1 (API routing)** for the WeavDash frontend rebuild (decision D51). This is a throwaway experiment. Its only lasting output is a written findings report. Follow `AGENTS.md` and `CLAUDE.md` at all times. This is Level 3 work because it touches routing, middleware, authentication and CSRF, even though spike code is never merged.

## Read first
- `planning/revamp/api-and-security.md`, section **C6**: the options table, the path-check table, the **Spike S1** table (every row is an acceptance criterion) and "S1 passes only if…". Also read **C7** (session, sign-out and CSRF notes).
- `planning/revamp/roadmap.md`, Phase 1 and gate G1; `planning/revamp/status.md` (backend baseline); `planning/shared/decisions.md`, D51 (R3 is **conditional**, R13 is **proposed**) and **D52** (`/logout` is the only unthrottled authentication route).
- `planning/revamp/baseline-evidence.md`, including the `a2c74b2` update.

## Baseline
- **Experimental baseline:** application code at **`a2c74b2`** (the code running on staging). The worktree is branched from the `main` commit that merged documentation PR #200. That commit changes only Markdown, so its application code is identical to `a2c74b2` and it also contains these planning documents. Check before starting: `git diff --stat a2c74b2 HEAD -- src` must list only `src/resources/js/AGENTS.md`.
- The tag `pre-frontend-revamp` (`1c3bddd`) is the frozen **Vue functional reference**. Never base experiments on it or modify it.

## Isolation
- Work in the worktree `.claude/worktrees/spike-s1` on branch `revamp/1-spike-s1` (prepared by the main session; if missing, create them from the `main` commit described above). Commit spike code there so the experiment is reproducible, but never push this branch, open a PR from it or merge it.
- Use your own disposable Compose project, `weavdash-s1`. The repository `compose.yaml` publishes fixed ports (5433, 8000), so add an untracked override file in the worktree that remaps them (for example 5443 and 8010), and generate fresh throwaway credentials and keys. Never copy, read or print `src/.env`, `staging.env` or any other secret file. Only one stack-heavy suite may run on this machine at a time, and the shared `weavdash` stack must not be used for Acceptance or Browser runs.
- Never contact staging, push, or change CI, Cloudflare or any remote setting.

## Work
1. Build **option A** (early middleware that strips `/api/app`, forces JSON and reuses the existing routes) and **option C** (one route definition file registered twice, for web and API, each with its own middleware) on the sample listed in C6: sign-in, the MFA challenge, workspace select, lead list, create and update, onboarding upload, CSV and document download, partner-invitation revoke, the verification link. Add sign-out to the sample to cover the D52 rows.
2. For each option, answer **every row of the S1 table** with evidence: route resolution; middleware order; authentication and authorization per state and role; CSRF against a **running server**; rate limits (one shared counter; `/logout` unthrottled on both surfaces and no other route unthrottled); session changes (refreshed token after sign-in and after an authenticator check; sign-out with a pre-change token behaves as on the web surface); signed URLs; RLS and tenancy (runtime role still `weavdash_app`); files; errors and redirects; Vue suites unchanged; independence from Inertia, including the list of what must replace `HandleInertiaRequests` headers.
3. Run the existing PHP suites, and the relevant browser specs on one viewport pair, on a **fresh disposable database** for each option. Record exact commands and results. No existing test may change its result.

## Stop and escalate (do not work around)
- Any security row fails for **both** options, or any check fails open.
- A fix would need SQL, migration, grant or RLS changes, changes to `RevocableSessionHandler` or `SessionRotation`, or new Composer packages.
- You find a new security weakness: write it **only** to the Git-excluded `planning/m6/security-review-findings-private.md` and say so; public files get counts only.
- The spike starts turning into implementation. Stop as soon as the table is answered.

## Deliverable
- `planning/revamp/spikes-evidence-s1.md` in your worktree (plain findings, no secrets, no unfixed vulnerability detail): scope, date and revision; the S1 table answered for A and C with pass or fail and evidence; commands and results; rejected options and why; the list of path checks to replace for C; a recommendation for **R3**, which the user decides at G1. The main session copies it into `spikes-evidence.md` later through a docs PR.
- Estimated effort: 2–3 days. Then stop and report. Do not remove the worktree or stack without approval.
