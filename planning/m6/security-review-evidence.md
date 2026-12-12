# M6-05 Security Review Evidence

Results from the approved [review plan](security-review-plan.md). Each slice records its revision; later features need a delta pass. The repository is public, so details of unfixed findings are held privately until each fix is merged; this page records results and counts only. Fixes need their own approval.

## Slice 1: database audit and suite baseline, 2026-12-12

**Revision:** `src/` identical to `main` `13aa4bc`. **Environment:** disposable Compose project `weavdash-m605` with no published ports, new volumes, 59 migrations and `scripts/grant-runtime.php`; containers, volumes and images removed after the run. The shared `weavdash` stack was not touched.

### Commands and results

| Step | Result |
| --- | --- |
| Read-only catalog audit as `postgres`, before any test fixture: role attributes, RLS and forced RLS, policies, views, `SECURITY DEFINER` hygiene, `PUBLIC` execute, runtime table privileges, schema `CREATE`, test helpers | Completed |
| `Integration/rls-fixtures.sql`, then `Integration/rls.sql` | `RLS_CHECKS_PASSED` |
| `phpunit -c phpunit.pgsql.xml` (Integration) | OK, 45 tests, 923 assertions |
| `phpunit -c phpunit.acceptance.xml` (Acceptance, as `weavdash_app`) | 293 tests, 6,966 assertions: 289 passed, 3 skipped, 1 failed. The failure is `SyntheticRecoveryTest::test_smtp_disconnect_after_data_is_uncertain_and_replay_does_not_contact_smtp`, the recorded environment failure that also fails on unchanged `main` without the isolated recovery broker ([administration handoff](../administration/implementation-handoff.md)). The three skips need the recovery broker. |

An independent `tenancy-reviewer` assessed the raw audit output and the SQL; its main claim was re-checked in the SQL.

### Controls confirmed

- `weavdash_app` is not a superuser, has no `BYPASSRLS`, `CREATEROLE` or `CREATEDB`, belongs to no role and owns no object; it cannot create objects in `public`, and neither can `PUBLIC`.
- Every tenant table has RLS enabled and forced. No policy has a literal `true` condition. There are no views.
- Every `SECURITY DEFINER` function (159) fixes `search_path` starting with `pg_catalog`, and none is executable by `PUBLIC`.
- No test-only helper exists before fixtures are loaded.

### Findings

| Severity | Count | Status |
| --- | --- | --- |
| Critical | 0 | — |
| High | 1 | Severity confirmed by the user 2026-12-12; fix before pilot; fix not yet approved |
| Medium | 2 | One is the per-function review that slices 2–5 cover |
| Low | 2 | Hygiene |

Details are held privately until each fix is merged.

### Not covered

Function bodies and per-function grants, policy expressions per command, and application code paths outside this audit. Slices 2–5 cover these areas.

## Slice 2: identities and web surface, 2026-12-12

**Revision:** `src/` identical to `main` `41d8425`. Read-only code review of sign-in, registration, password reset, email verification, session revocation, Google sign-in, owner and operator MFA, suspension and closure enforcement, CSRF, cookies, shared page data and response headers. An independent `tenancy-reviewer` reviewed the same code; its main claims were re-checked. No tests, runtime, staging or edge checks were run in this slice.

### Controls confirmed

- Sessions are regenerated on sign-in, registration and MFA proof, and invalidated with a new CSRF token on sign-out; revoking sessions and resetting a password delete the account's database sessions.
- Sign-in failure messages do not depend on whether an account exists, and forgot-password gives the same response for known and unknown emails.
- No open redirect was found: the stored intended URL is dropped at sign-in, and MFA and administration return paths stay on the site.
- Google sign-in requires a verified Google email and the OAuth state check, binds the callback to the session that started it, and never links an account by email match alone: linking needs the current password.
- Suspension, account closure and owner MFA are enforced on every web request in that order; before MFA passes an owner reaches only sign-out, email verification and the authenticator page.
- Authenticator codes are single-use under a row lock.
- There are no CSRF exemptions; session cookies are HTTP-only and `SameSite=Lax`, and secure on staging.
- Shared page data is limited to the signed-in account's own details and display-only workspace hints read under row-level security; private responses send `no-store, private` and `no-referrer`.

### Findings

| Severity | Count | Status |
| --- | --- | --- |
| Critical | 0 | — |
| High | 0 | — |
| Medium | 4 | Fixes not yet approved; one depends on live configuration that was not checked |
| Low | 3 | Hygiene and defence in depth |

Details are held privately until each fix is merged.

### Not covered

Live proxy configuration, staging environment values, SQL bodies of the MFA and session functions, and runtime checks. Slices 3–5 cover the remaining areas.

## Slice 3: sharing and capabilities, 2026-12-12

**Revision:** `src/` identical to `main` `a442020`. Read-only code review of Partner invitations and acceptance, reusable join links, onboarding invitation and return-link capabilities, public media kits, kit enquiries and lead links, Brand lead visibility (D38), Partner setup sharing, payout reveal and contract files (D45), and operator support access. An independent `tenancy-reviewer` reviewed the same code; its main claims were re-checked in the SQL and tests, and one was set aside because suspension already ends support grants. No tests, runtime, staging or edge checks were run in this slice.

### Controls confirmed

- Invitation, onboarding, return-link and lead-link tokens are 256-bit random values. They are stored only as SHA-256 hashes, travel in URL fragments or POST bodies, and expire. Outbox copies are encrypted and cleared once sent or cancelled.
- Invitation acceptance needs a verified account whose email matches the invitation, owner or admin of a creator workspace, and a row lock. It is single use, and revocation that holds the lock first denies a waiting acceptance (`PartnershipSecurityTest`).
- Issuing a join link replaces the previous one. Joining needs owner or admin of a creator workspace, a verified account and the membership lock; viewer, member and manager are refused (`JoinLinkTest`). Join codes are throttled 10 per minute.
- Onboarding exchange is single use and opens a session of at most 24 hours bound to one request ID. Renewal deletes sessions, revocation denies a waiting capability, and capabilities see only their own request's rows (`OnboardingSecurityTest`, `OnboardingLifecycleTest`).
- Public kits, kit images and enquiries are served only for a published, consented kit, and unpublished or suspended kits answer like a missing one (`KitEnquiriesTest`, `MediaKitImagesTest`). Lead and enquiry capture use idempotency keys and throttles.
- A Brand reads a registered lead only while it is active, its partnership is active and neither side is suspended. Withdrawal, source deletion, partnership end and suspension remove access (`BrandLeadVisibilityTest`).
- Payout secrets are encrypted with a separate key. Reveal requires Brand owner or admin, the account password, an active shared relationship, an audit entry and `no-store`; a Brand member is refused (`PartnerSetupTest`).
- Support access requires the operator's own grant approved by a workspace owner. It is limited to the requested areas through a fixed projection, lasts at most 24 hours, is audited on every view and ends on workspace suspension or closure (`PlatformGovernanceTest`).
- Every `SECURITY DEFINER` function on these paths fixes `search_path` and is not executable by `PUBLIC`.

### Findings

| Severity | Count | Status |
| --- | --- | --- |
| Critical | 0 | One High finding may meet the Critical definition; its severity needs the user's confirmation |
| High | 1 | Fix not yet approved |
| Medium | 2 | Fixes not yet approved |
| Low | 5 | Hygiene and defence in depth |

Details are held privately until each fix is merged.

### Not covered

Upload content handling and scan-state integrity (slice 4), live throttling behind the proxy (see slice 2), runtime checks and `Integration/rls.sql` coverage of these tables, which rely on Acceptance tests as `weavdash_app` instead.
