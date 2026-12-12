# M6-05 Threat, Privacy and Isolation Review Plan

**Confirmed (user, 2026-12-12):** plan, scope, severity scale and the disposable `weavdash-m605` Compose project approved; slice 1 started. Fixes still need separate approval. Source requirement: M6-05 in the [task register](../shared/remaining-tasks.md) and the identity and privacy row of the [readiness contract](readiness-contract.md). The register notes that the review depends on the final feature set, so this first pass records the revision it covered and will need a delta pass for later features.

## Goal

Find security, privacy and tenant-isolation defects in the implemented application before live data, and record which threats are controlled, by what, and which existing test proves it. Critical findings must be fixed before launch acceptance (M6-09); each fix is its own Level 3 slice with its own approval.

## Scope

| Area | Threats to examine | Main code and records |
| --- | --- | --- |
| Database isolation (cross-cutting) | A table without forced RLS or a policy gap; a `SECURITY DEFINER` function without a fixed `search_path` or executable by `PUBLIC`; runtime grants wider than intended; privileged roles reachable at runtime | `src/database/sql`, `runtime-grants.sql`, `TenantContext`, [database design](../shared/database-design.md#implemented-tables-index) |
| Identities | Session fixation or reuse, sign-in and reset enumeration, throttles, owner and operator MFA bypass, Google account linking by email alone, closing or suspended accounts keeping access | `app/Http/Controllers/Auth`, owner MFA, platform step-up, [auth design](../shared/auth-and-subscriptions.md) |
| Sharing and capabilities | A Brand reading private Partner records; partnership, join-link and invitation misuse; onboarding and public-link tokens (guessing, replay, expiry, logging); support access outside its grant | portals, lead registrations, onboarding sessions, media kits, lead links, `app_support_records` |
| Uploads | Unscanned or malicious files served; content-type and disposition handling; path or key injection; cross-workspace download; checksum bypass | onboarding documents, media kit images, Partner setup contract files, `UploadSafety` |
| Exports and closure | Export containing another person's or workspace's private data; download after revocation; closure bypass and replay of revoked work | `PrivacyExportData`, privacy contract, closure functions |
| Workers and scheduler | Job running without tenant context or with stale context; context leaking between jobs; scheduled work after suspension or closure; outbox replay | `TenantJobContext`, schedules, notification outbox |
| Finance | Non-owner access; idempotency-key reuse with a changed payload; cross-workspace allocation | `InvoiceDrafts`, `ManualPayments` |
| Entitlements | Quota bypass under concurrency; expired or suspended plans still permitting writes | `app_enforce_pilot_quota`, Professional subscription guards |
| Logs and errors | Tokens, URLs, personal data or SQL in logs, alert mail or error pages | monitoring contract redaction rules, exception sanitizer |
| Web surface | CSRF coverage, security headers, cache headers on private pages, open redirects in intended-URL handling | `src/routes/web.php`, middleware |

Out of scope: staging and production systems, live data, an external penetration test, third-party provider configuration (Brevo, Google, Cloudflare R2) and the historical staging `failed_jobs` review, which needs separate approval.

## Method

1. **Threat list per area.** For each row above, list concrete threats (who, what asset, which entry point) and the control that should stop each one.
2. **Map controls to code and tests.** Read the control in code and name the existing test that proves it: an Acceptance test as `weavdash_app`, `Integration/rls.sql`, or a Browser journey. A control without a denying test is a gap, even if the code looks right.
3. **Automated database audit.** On a disposable Compose project (`-p weavdash-m605`), migrate and run read-only catalog queries as the migration role: tables in `public` without `relforcerowsecurity`, tables with RLS but no policy and a runtime grant, `SECURITY DEFINER` functions without `search_path` in `proconfig`, functions executable by `PUBLIC`, and runtime-role privileges compared with `runtime-grants.sql`.
4. **Existing suites as a baseline.** On the same disposable project, run the Integration, RLS SQL and Acceptance suites once and record counts, so later fixes have a known starting point. No Acceptance or Browser run uses the shared `weavdash` stack.
5. **Reviewer agents.** Use `tenancy-reviewer` per area as an independent read, and `/security-review` on the code paths with findings. Reviewers get the code, not my conclusions.
6. **Record.** The repository is public, so the tracked `planning/m6/security-review-evidence.md` carries only revision, commands, results, confirmed controls and finding counts by severity. **Confirmed (user, 2026-12-12):** details of unfixed findings (object, threat, evidence, proposed fix) stay in an untracked, Git-excluded file until the fix is merged; each fix PR then publishes its own finding.

## Severity

**Confirmed (user, 2026-12-12).**

- **Critical:** another workspace's or person's private data is readable or writable, authentication or MFA can be bypassed, or a privileged role is reachable at runtime. Blocks launch.
- **High:** a control holds only in the application with no database backstop where the design requires one, or a sensitive value reaches logs. Fix before pilot.
- **Medium:** a missing denying test for a control that works, or defence-in-depth gaps (headers, throttles). Fix or accept with a recorded reason.
- **Low:** documentation or hygiene.

Who accepts residual Medium and Low risk is also **Assumption / Open**; it belongs with M6-06 ownership and M6-09 launch decisions.

## Slices

1. Database audit and suite baseline (steps 3 and 4). **Done 2026-12-12** ([evidence](security-review-evidence.md#slice-1-database-audit-and-suite-baseline-2026-12-12)).
2. Identities and the web surface. **Done 2026-12-12** ([evidence](security-review-evidence.md#slice-2-identities-and-web-surface-2026-12-12)).
3. Sharing and capabilities. **Done 2026-12-12** ([evidence](security-review-evidence.md#slice-3-sharing-and-capabilities-2026-12-12)).
4. Uploads, exports and closure. **Done 2026-12-12** ([evidence](security-review-evidence.md#slice-4-uploads-exports-and-closure-2026-12-12)).
5. Workers, finance, entitlements and logs. **Done 2026-12-12** ([evidence](security-review-evidence.md#slice-5-workers-finance-entitlements-and-logs-2026-12-12)).

Each slice ends with an evidence entry and a handoff update. Fixes are proposed separately and are not part of these slices.

## Approval needed

- This plan and its scope.
- The severity scale above.
- Running Integration, RLS SQL and Acceptance suites on a disposable Compose project `weavdash-m605` (new volumes, removed afterwards).
