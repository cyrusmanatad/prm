# Repository Guidelines

## Project Structure & Module Organization

WeavDash is a Laravel application with Vue 3, TypeScript, Inertia, PostgreSQL, and Redis.

- `src/`: Laravel and Vue application; backend code, `resources/js/`, `resources/css/`, migrations, tests, and dependency manifests. Uses npm and Composer.
- `apps/`, `packages/`, `scripts/`: pnpm workspace for the new frontends: `apps/prm` (React), `apps/web` (Next.js marketing site), shared packages ([conventions](packages/README.md)) and repository checks. `src/` is not part of it.
- `planning/`: requirements, architecture, decisions, milestone contracts, status, and evidence. Start with `planning/README.md`.
- `docs/Creator_Brand_Platform_Business_Plan.pdf`: primary business reference.
- `mockup/index.html`: saved visual reference with embedded assets and font licenses; preserve those assets and notices.

Read the relevant milestone contract/status and inspect existing changes before editing. Preserve unfinished work from other sessions.

## Frontend Rebuild

**Confirmed (2026-12-15, D51):** the Vue frontend in `src/resources/js` is frozen and will be replaced by a React application and a separate Next.js marketing site. Start with [planning/revamp/status.md](planning/revamp/status.md). One approved exception is the [Partner workspace redesign](planning/shared/partner-redesign-plan.md) in `src/`, one step at a time. Conditional, provisional and deferred decisions in [D51](planning/shared/decisions.md#d51--frontend-rebuild-in-react) are not approved. The new frontends live in `apps/` and `packages/`, each with its own `AGENTS.md`; the architecture as built and its frontend patterns below describe the application in `src/`. Backend, security and M6 work continues.

## Product and Architecture as Built

WeavDash is a creator-first platform for finding, pitching, onboarding and retaining brand partners. It has Partner (creator), Brand and Professional portal experiences, workspace roles `owner`, `admin`, `manager`, `member` and `viewer`, and a platform administration console. See [project overview](planning/shared/project-overview.md) and [architecture](planning/shared/architecture.md).

Follow these established patterns; changing them requires an approved decision:

- **Tenancy:** PostgreSQL row-level security. `App\Tenancy\TenantContext` owns the outermost transaction, sets `app.actor_id`/`app.org_id` and refuses privileged roles; `WorkspaceContext` (requests) and `TenantJobContext` (jobs) wrap tenant work in it. The runtime role is `weavdash_app`; only migrations use `weavdash_migrator`.
- **Backend:** controllers delegate to `app/Services`, which use the query builder, raw SQL and `app_*` SQL functions. `User` is the only Eloquent model; there are no Policies. Services authorize with `app_has_membership(...)` checks; validation is mostly inline.
- **Schema:** migrations load `database/sql/*.sql` with forced RLS, policies, grants and privacy inventory updates.
- **Frontend:** Inertia pages in `resources/js/pages`, domain parts in `resources/js/features/<domain>`, shared components in `resources/js/components`. No client router or route helper.

Area-specific conventions live in nested `AGENTS.md` files under `src/app/`, `src/database/`, `src/resources/js/`, `src/tests/`, `apps/prm/`, `apps/web/` and `packages/ui/`. Shared agent skills live in `.agents/skills/`: `continue-milestone`, `verify-change`, `sql-schema-change` and `record-handoff`.

## Safety Boundaries

- Never read, print or commit secrets: `.env` files, `staging.env`, `smtp.env`, `storage.env`, `reviewers.json`, `docs/demo-user.txt`, `docs/demo-stg.json`.
- Staging access, deployment and external messages require explicit approval in the current session. Pushes and merges do too, except as the [branch workflow](#branch-workflow) allows. Production is out of scope.
- Do not run destructive database or Docker commands (`migrate:fresh`, `db:wipe`, volume removal) without approval; use disposable Compose projects for destructive probes.
- Tenant isolation is proven only against real PostgreSQL RLS, never SQLite.

## Change Levels

Classify a change by its riskiest file, not its size; when unsure, choose the higher level.

- **Level 1, simple and low risk:** copy, documentation, styling or a contained fix that does not touch data access, authorization, tenancy, schema or shared component behaviour. Read the adjacent code, make the change and run the checks for the touched area. No plan, formal review or handoff is required.
- **Level 2, standard feature:** a page, endpoint, service or behaviour change within one domain. Confirm open requirements first, add tests with the behaviour, and run the area checks, including relevant browser specs for visible changes. Review only the affected domain: tenancy review for backend changes that touch tenant data or authorization, UI review for significant user-facing changes. Record the handoff when a milestone slice ends.
- **Level 3, complex or high risk:** anything under `src/database`; tenancy, RLS, grants, `app_has_membership` checks, roles, authorization, authentication or privacy; or work spanning several domains. Write the plan in the planning layout first (for example `planning/<milestone>/<topic>-plan.md`, labelled **Proposal** until approved), work on its own branch or worktree, run the PostgreSQL suites on a disposable database, and get a tenancy and security review, adding a UI review only when screens change significantly. Record the handoff.

At every level, unresolved business or architectural decisions (**Assumption / Open** items, new patterns, scope changes) need explicit approval before they become behaviour. A plan or a generic workflow skill never authorizes them.

## Build, Test, and Development Commands

**Workspace (`apps/`, `packages/`, `scripts/`):** run pnpm from the repository root ([setup](README.md#react-and-marketing-workspace)), never npm or npx.

- `pnpm install --frozen-lockfile`: install exactly what the lockfile records.
- `pnpm format` / `pnpm format:check`: format or check workspace files; never touches `src/`.
- `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`: every package; add `--filter <package>` after `pnpm` for one.
- `pnpm check:workspace`, `pnpm check:links`: script tests, dependency and test conventions; links in every Markdown file.

**Application (`src/`):** run npm, Composer, and Artisan commands from `src/`; run Docker Compose from the repository root with `--env-file src/.env`. See [README.md](README.md) for setup and test prerequisites.

- `npm run format:changed`: apply Prettier to new/modified frontend files.
- `npm run format:check:changed`: verify that those files are formatted; also enforced in frontend CI. It skips Markdown, so check changed `src/**/*.md` files with `npm run format:check -- <paths>`.
- `npm run format -- <paths>` / `npm run format:check -- <paths>`: format/check explicit files, including already committed files in a milestone.
- `npm run typecheck`, `npm test`, `npm run build`: frontend types, component tests, and production build.
- `COMPOSE_PROJECT_NAME=weavdash npm run test:browser -- <spec> --project=desktop --project=mobile`: relevant browser journeys against the running local app.
- `rg --files planning docs mockup src/resources`: discover references before editing.

## Mandatory UI Standards for Every Milestone

**Confirmed:** these requirements apply to all current and future milestones, all contributors, and every Codex model/session. Include them in implementation, review, and handoff; do not defer UI quality to a later milestone.

**Where they apply:** rules that name Vue components, composables, CSS files or npm commands apply to `src/`. Everywhere, including `apps/` and `packages/`, these apply: confirmation of destructive and access-revoking actions with the dialog behaviour below, labels, keyboard, focus and accessible feedback, desktop and mobile checks, Prettier without bypasses, the checks before completion, and no retained screenshots. For the look and shared components of the new frontends, follow the [rebuild design](planning/revamp/design.md) and the nearest `AGENTS.md`, not the Vue screens.

- Align new and modified screens with the current approved UI. Inspect adjacent screens and reuse the existing palette, typography, spacing, cards, controls, focus styles, and responsive patterns in `src/resources/css/foundation.css`, `portal-theme.css`, and shared components. Follow [portal UI alignment](planning/m3a/ui-alignment.md) where applicable. Keep placeholders and empty/error/loading/disabled states consistent with the established design.
- Inspect `src/resources/js/components/`, `layouts/`, and feature components before adding markup. Reuse or extend existing components for repeated sections, navigation, fields, and groups. Extract repeated presentation when it has a shared responsibility; avoid copying entire blocks or creating competing styling systems. Current examples include `FormField`, `FieldGroup`, `ContentSection`, `FinanceLayout`, `FoundationShell`, and the shared UI button.
- Keep labels linked to controls, preserve keyboard/focus behavior and accessible feedback, and check desktop/mobile rendering. Keep business logic, validation, permissions, and data contracts intact during UI-only work.
- **Confirmed:** destructive actions and actions that revoke access require modal confirmation. Use `confirmAction` with the shared `ConfirmationDialog`; identify the affected record and consequence, use an explicit action label and Cancel, initially focus Cancel, contain focus, support Escape and restore the trigger. Keep dialogs outside existing forms/drawers, prevent duplicate submissions, retain accessible server errors and close after success. Preserve required reasons, password checks and record versions. Routine saves, navigation and reversible unsaved edits do not require confirmation; a save that unpublishes shared content does.
- Apply the pinned Prettier version and the nearest configuration (`src/.prettierrc.json`, or the root `.prettierrc.json` for the workspace) to every new or modified supported frontend file. Use four-space indentation, including Vue files, consistently with `.editorconfig`. Do not hand-format around Prettier, add ignore directives to bypass it, or weaken the formatting gate to make a change pass. Avoid unrelated formatting churn.
- Before marking a UI task or milestone complete, run formatting checks, type checking, the build, and relevant existing interaction/browser tests. Inspect rendering for visible changes and record commands, results, viewport sizes and visual findings in the milestone handoff. Report any unverified gate explicitly.
- **Confirmed (2026-11-08):** do not retain new screenshot/image evidence by default. When screenshots help visual inspection or failure diagnosis, use temporary files outside the repository and remove them after inspection. Configure captures in tests being run or updated to follow this policy rather than writing images into `planning/evidence/`. Keep concise text verification records; retain images only when explicitly requested. This supersedes older screenshot-retention requirements in planning documents. Preserve existing evidence images and product/reference assets unless cleanup is explicitly requested.

CI checks formatting automatically; visual alignment and sensible component reuse also require review. A passing formatter alone does not complete the UI acceptance gate.

## Coding Style & Documentation

Use concise Markdown, descriptive headings, relative links, and lowercase hyphenated document names such as `api-design.md`. Retain the evidence labels **PDF**, **Mockup**, **Confirmed**, **Proposal**, and **Assumption / Open**; distinguish proposals from approved decisions.

**Confirmed planning organization (2026-11-08):** keep all milestone topics together under `planning/<milestone>/<topic>.md`, for example `planning/m1/status.md`, `planning/m2/pipeline-contract.md` and `planning/m5/schedules-evidence.md`. Use `status.md`, descriptive `*-contract.md` names, `implementation-handoff.md` where needed, and `evidence.md` or `*-evidence.md` for verification. Do not repeat the milestone prefix in filenames or create a parallel Markdown hierarchy under `planning/evidence/`. Put cross-milestone topics under `planning/shared/` and separately approved workstreams under `planning/administration/` or `planning/professional/`; do not invent milestone ownership. Future milestones follow the same structure. Update the [planning index](planning/README.md), [evidence index](planning/evidence.md) and relevant status/handoff links when adding or moving topics. If an older skill or handoff names a flat planning path, discover its current location through these indexes. Existing non-Markdown evidence artifacts remain under `planning/evidence/`; retain images only under the explicit-request policy above. Keep verification reports concise: scope/date/revision, commands and results, visual findings where relevant, and unresolved gates.

Prettier, TypeScript/vue-tsc, Laravel Pint, PHPUnit, Vitest, and Playwright are installed. PHP static analysis remains a proposal. Use the existing tooling rather than introducing another formatting system.

## Testing Guidelines

Verify relative links and consistency across architecture, scope, decisions, and roadmap for documentation edits. For UI edits, inspect rendering and affected interactions. Tenant isolation must be tested against real PostgreSQL RLS; consult [implementation roadmap](planning/shared/implementation-roadmap.md) for milestone acceptance gates. No arbitrary coverage percentage is prescribed.

## Branch Workflow

**Confirmed (2026-12-26):** this applies to every feature branch, contributor and agent session, without asking again.

1. **Start from `main`.** Create each feature branch from the latest `origin/main`, never from another feature branch. If a task needs unmerged work, merge that work first.
2. **Merge every finished task.** When a task is complete and its checks and required reviews pass, push its branch, open a pull request and merge it into `main` once CI is green. Never merge into `main` locally, never force-push, and update an open branch by merging `main` into it.
3. **Clear up afterwards.** Remove the task's temporary files, disposable containers, volumes and images, its worktree, and its merged branch, locally and on GitHub. Remove only what belongs to the finished task. Look first at anything another session made, and ask if it holds unmerged work or data that is not synthetic. Keep the `weavdash` development stack.

This is standing approval for those pushes, pull requests, merges and removals. It does not cover deployment, staging, work whose scope or open decisions are not approved, or a merge with failing checks.

## Commit & Pull Request Guidelines

Use concise imperative subjects, for example `ui: reuse finance form sections`. PRs should describe the change, affected areas, validation, and related issue/decision. For UI changes, identify reused/extracted components, confirm Prettier checks, summarize desktop/mobile inspection and viewport sizes, and identify unresolved assumptions or unverified gates. Screenshots are optional and retained only when explicitly requested.
