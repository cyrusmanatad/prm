# Google sign-in

Merged in cyrusmanatad/prm#133 and [deployed to staging](../shared/staging-deployment.md) as `2005280` on 2026-11-30. The staging Google OAuth client is set up in Testing status. **Confirmed (2026-12-01):** the user signed in on staging with Google to an existing account. A new signup through a portal is not yet verified on staging.

## Account behavior

The general, Brand, Partner and Professional entrances share the Google button. Laravel Socialite exchanges the authorization code on the server and checks session state. We store Google's stable subject in `auth_identities`. The account link is unique in both directions. Provider tokens are discarded. The link appears in the account privacy export (`sign_in_identities`) and in the account closure review inventory. There is no self-service disconnect; the runtime role cannot update or delete links.

A matching email prompts existing users to sign in, pass applicable workspace-owner MFA and confirm the link with their password. A signed-in user can connect a different Google account from the account menu. New users choose whether to create an account. They set a WeavDash password because security and recovery actions require it, then follow the existing email verification, invitation and portal-specific approval flows.

## Staging setup

1. Create a staging Google Cloud project using a personal Google account or the company organization. In Google Auth Platform, complete Branding and contact information, choose **External** and keep publishing status at **Testing**.
2. Create a **Web application** OAuth client. Register the exact redirect URI `https://app-stg.weavdash.com/auth/google/callback`. This server-side flow requires no JavaScript origin. It requests basic sign-in scopes only.
3. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `GOOGLE_REDIRECT_URI` in the staging host's private `staging.env`. Keep the client JSON outside the repository and chat. The option appears only when all three settings are present.
4. Follow the [staging deployment procedure](../shared/staging-deployment.md#deployment-and-updates) for backup, matching app/web images, migration and runtime grants. Test an existing staging account, then a clean signup through the appropriate portal. A Google account chooser and successful redirect alone do not establish a working WeavDash session.
5. Use a separate company-managed project and web client for production, with its own exact HTTPS callback. See [Google OAuth production guidance](https://developers.google.com/identity/protocols/oauth2/production-readiness/policy-compliance).

## Local checks

- PHP 8.5 PHPUnit, default suite. 67 tests and 789 assertions passed, including Socialite fixtures for matching emails, different emails, changed Google email with stable subject, linked sign-in with invitation context, explicit signup, invalid OAuth state, cancellation and disabled configuration.
- PostgreSQL migration rollback and reapply, then runtime grants. With the restricted runtime role, `GoogleLoginAccessTest` (MFA, suspension, closure inventory), `PrivacyExportTest` and `PrivacyClosureTest` passed: 28 tests, 392 assertions.
- Full acceptance suite with the source mounted as the host user: 285 tests ran. Seven upload/scanner/SMTP tests failed from that setup (private storage `UnableToCreateDirectory`, SMTP recovery fixture), not from auth code. Rerun the full suite in a normally built image before merging.
- Prettier changed-file check, Vue type checking and Vite production build passed. Vitest passed 297 tests in 49 files.
- Inspected Chromium at 1280 × 720 and 390 × 844. The official Google button appears below password sign-in, portal links are distinct, account settings fit at both widths and the phone page has no horizontal overflow. The screens reuse FoundationShell, ContentSection, FormField and the shared button. Temporary screenshots were removed.

## Sign-in layout (2026-12-01)

**Confirmed:** the user approved the redesigned sign-in and sign-up card from mockups on 2026-12-01. This replaces the Google image below the password form described above.

- A full-width `GoogleButton` (inline four-colour mark on a white button, per Google branding) leads the card: **Sign in with Google** or **Sign up with Google**, then an "or sign in/up with email" divider. It is hidden while Google is unconfigured and during Google registration.
- **Forgot password?** sits beside the Password label through a new `label-action` slot on `FormField`; it follows the input in tab order.
- The footer offers one prompt per line: create an account or sign in, and the other portal's entrance (Partner/Brand sign in or sign up).
- Links in the auth card use the shared green focus outline.

Checks on `ui/auth-google-layout`:

- Prettier changed-file check, vue-tsc and the Vite build passed. Vitest passed 301 tests in 49 files, including four new `AuthScreen` cases.
- Chromium against the local app with fixture Google settings, `--project=desktop --project=mobile`: `portals.spec.ts`, `foundation.spec.ts` and `accessibility.spec.ts` passed (14 tests, axe scans included). Two existing assertions now allow for a configured Google entry: the first focusable control on `/login` and the account menu icon count.
- Inspected 1280 × 800 and 390 × 844 for `/login`, `/brand/login`, `/brand/register`, `/partner/register` and `/forgot-password`: no horizontal overflow; keyboard order is Email, Password, Forgot password?, Sign in. Temporary screenshots were kept outside the repository.
