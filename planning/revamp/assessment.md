# Frontend rebuild: existing application assessment

Source: the plan approved on 2026-12-15. Section codes (B4, C6 and so on) are kept so references work across files; [status](status.md) maps them.

Assessed at `55e24c2`. The five later commits up to the reference tag `pre-frontend-revamp` (`1c3bddd`) changed session encryption, tests and records, not routes, pages or tenancy code.

## B1. System

- **Backend:** 38 controllers, about 40 services, `User` as the only Eloquent model, and SQL files holding tables, forced RLS and `app_*` functions. `TenantContext` owns each tenant transaction.
- **Frontend:** 59 Inertia pages, about 40,600 lines in `src/resources/js` and 8,800 lines of global CSS.
- **Async:** Redis worker, scheduler, database outboxes with a daily mail budget. ClamAV scanning; R2 or local private storage, always proxied through PHP.
- **Absent:** websockets, polling, API tokens, AI integration, and any way to add members or assign roles.
- **Environments:** local Compose and staging at `app-stg.weavdash.com`. No production.

```mermaid
erDiagram
  USERS ||--o{ MEMBERSHIPS : has
  ORGANIZATIONS ||--o{ MEMBERSHIPS : has
  ORGANIZATIONS ||--o{ PIPELINE_ENTRIES : owns
  PIPELINE_ENTRIES ||--o{ PIPELINE_ACTIVITIES : logs
  PIPELINE_ENTRIES }o--o{ BRAND_CONTACTS : links
  PIPELINE_ENTRIES ||--o{ ONBOARDING_REQUESTS : starts
  ORGANIZATIONS ||--o| MEDIA_KITS : publishes
  ORGANIZATIONS ||--o{ PARTNERSHIPS : "brand or creator"
  PARTNERSHIPS ||--o{ LEAD_REGISTRATIONS : shares
  PIPELINE_ENTRIES ||--o{ LEAD_REGISTRATIONS : source
  CAMPAIGNS |o--o{ LEAD_REGISTRATIONS : credits
  INCENTIVES }o--o{ PARTNERSHIPS : offered_to
  INCENTIVES ||--o{ INCENTIVE_AWARDS : yields
  INVOICE_DRAFTS }o--o{ MANUAL_PAYMENTS : allocated
  BUSINESS_SCHEDULES ||--o{ SCHEDULE_RUNS : produces
  SCHEDULE_RUNS |o--o| FOLLOW_UP_DRAFTS : prepares
```

## B3. Roles as built

| Area | Read | Write |
|---|---|---|
| Leads, contacts, reminders, templates, media kit, onboarding | all roles | owner, admin, manager, member |
| Automation and drafts | own records only | own records; not viewer |
| Partnerships, sharing, campaigns, incentives, setup | all members; invitations and payout reveal restricted | owner, admin |
| Finance, workspace export/closure, support consent | owner | owner |
| Admin console | by capability (11) | capability, 15-minute step-up, sometimes a fresh password and code |

Manager and member are identical today, and every real membership is `owner`. Access also depends on suspension, closure, verified email, owner MFA, plan state and quotas.

## B4. API readiness

| Gap | Evidence | Class |
|---|---|---|
| No JSON for active workspace, role, operator capabilities, feature flags or pending step | `HandleInertiaRequests`, `WorkspaceContext` share them as Inertia props only | **Required** |
| No error codes; friendly messages are HTML-only | `src/bootstrap/app.php` | **Required** |
| Next step after sign-in, verification or workspace change is only a redirect | `Controller::completed()` has the destination but drops it from JSON | **Required** |
| `/portal/enter`, `/join/select`, invitation preparation and Google settings/connect are redirect-only | `PortalController`, `PartnerJoinController`, `GoogleController` | **Required** |
| Admin step-up pages and setup key are Inertia-only; `/admin` JSON is an older payload | `PlatformController` | **Required** (before admin) |
| Kit enquiry needs an encrypted form value issued only to the Inertia page | `KitEnquiryController` | **Required** |
| Tenant switch in another tab goes undetected | session `active_org_id` | **Required** |
| Four list formats (cursor, two page styles, Laravel paginator); some lists silently capped at 100–200 | several controllers | Recommended |
| Mixed naming (`version`/`expected_version`, snake/camel case) and some raw PostgreSQL timestamps | several controllers | Recommended; the client adapts meanwhile |
| Edits do not return the new version | most updates | Recommended; refetch meanwhile |
| Stale campaign returns 422, others 409; login lockout is 422 | `CampaignController`, `LoginRequest` | Recommended |
| Global search, board totals across pages, OpenAPI, realtime | not present | Optional |

**Defect, reproduced in the [baseline](baseline-evidence.md#runtime-checks):** kit images allow 5 MB and contracts 10 MB, but staging PHP allows 2 MB per file and Nginx 3 MB per request. Uploads above 2 MB fail, also with the default PHP settings used locally. Fix the limits with the deployment work.

## B5. Limitations and opportunities

- **Crowded screens:** `Crm.vue` (1,964 lines), `LeadManager.vue` (1,873), `OnboardingAdmin.vue`, `PublicPresence.vue` and `BrandSharing.vue` combine list, detail, form and settings.
- **Overlapping ideas:** Home and Hub; reminders, next actions and schedules; two partner contact profiles.
- **Empty promises:** many permanent "Unavailable" tiles and "Soon" links. `BrandDashboard.vue` still says incentives are unavailable although they exist.
- **Misleading figures:** board column values cover the current page while counts cover all pages.
- **Uneven safety:** only the lead editor warns about unsaved changes.
- **Style sprawl:** several CSS systems and about ten breakpoints.
- **Open accessibility reviews:** screen reader, 200%/400% zoom, native Safari.

## B6. Document conflicts found

- `decisions.md` still says D43–D45 are "not implemented"; the code exists (D45 Part A only).
- `api-design.md` describes `/api/v1`, `/orgs/{id}` and error codes that do not exist.
- `database-design.md` lists ten platform capabilities (code has eleven) and signed R2 links (files are proxied).
- `auth-and-subscriptions.md` plans member management that was never built.

## B7. Evidence status

| Class | Items |
|---|---|
| **Verified in source** | Dual JSON/Inertia controllers and the B4 gaps; role rules in services and SQL; no membership management; membership locked inside each tenant transaction; full session saved at the end of every request; CSRF check skipped under PHPUnit; Inertia used in 31 controllers, 5 middleware, 1 service, `bootstrap/app.php` and `routes/web.php` |
| **Needs runtime verification** | Full JSON response bodies; how often session races occur; actual screens and usability; staging memory headroom. Suite results are in the [baseline](baseline-evidence.md) |
| **Assumption needing a spike** | Prefix or shared routing (S1); request-scoped workspace (S2); deterministic fixtures (S3); chosen dependency set (S4) |
| **Defect reproduced** | Uploads above 2 MB fail; late response undoing a workspace switch |
| **Suspected defect to reproduce** | Board totals covering one page; `BrandDashboard.vue` text saying incentives are unavailable (confirmed in source) |
| **Decision needed** | R7 (final), R11, R12. R3 and R13 were approved at G1 (2026-12-19), R9 at G2 (2026-12-24) |
