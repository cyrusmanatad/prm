# Frontend rebuild: marketing website

Source: the plan approved on 2026-12-15. Section codes (B4, C6 and so on) are kept so references work across files; [status](status.md) maps them.

## E1. Site

- **Source:** none exists, so it is built from scratch. Content draws on implemented features. Market claims and prices in the business plan PDF are unverified and must not be published as fact.
- **Pages:** Home, For creators, For brands, For professionals, Features, Pricing (pilot access until D06 is decided), About, Contact, Privacy, Terms, 404.
- **Conversion:** brands lead to the reviewed workspace request; creators to registration; both to contact. Sign-in links point to `app.weavdash.com`.
- **Rendering:** static for every page. Typed content files in the repository; no CMS.
- **SEO:** per-page metadata, canonical URLs, sitemap, robots, social images, and Organization/SoftwareApplication structured data without ratings or prices. Staging is `noindex`. The PRM is `noindex` too; public kits keep their current behaviour.
- **Contact:** a mail link at launch. The form below is designed only; **do not build it until R11 is approved.**
- **Analytics:** cookieless and provider-neutral until chosen; consent needs depend on the provider and target markets.
- **Design:** shares tokens, type, logo and basic components. Its own layouts and larger type; real product screens with synthetic data instead of stock imagery.
- **Isolation:** separate domain, build and container. No API client, no session access.
- **Budgets:** Lighthouse at least 95 for accessibility and SEO, 90 for mobile performance.

## Future contact endpoint (R11, deferred)

The static page's browser script posts to `weavdash.com/contact/submit`. The marketing Nginx forwards **that one path and method** to one Laravel route. No Next.js server is involved, and no other Laravel path is reachable from the marketing domain.

| Concern | Design |
|---|---|
| Allowlist | Exact-match location, POST only, fixed upstream path, 16 KB body, JSON only. Everything else is served as static files or 404 |
| No session | The route sits outside Laravel's `web` group. Otherwise it would start a session and set a PRM cookie on `weavdash.com`. Nginx also removes `Cookie`, `Authorization` and `Set-Cookie` |
| No PRM access | The handler only validates and queues one email. It reads no user, workspace or tenant data, and has no tenant context |
| CSRF and origin | With no session there is nothing for CSRF to abuse. The handler still requires `Origin` to be exactly `https://weavdash.com` and refuses cross-site `Sec-Fetch-Site`. No CORS headers are sent. This stops other websites, not scripts |
| Rate limit | Nginx and Laravel limits per client address, plus a global daily cap. Trusted-proxy settings must pass the real address |
| Mail abuse | Fixed recipient from configuration; visitor's address only in a validated reply-to; plain text; line breaks stripped from headers; no confirmation email to the visitor; honeypot and minimum fill time |
| Mail budget | Own small daily share inside the confirmed 250-message limit, so spam cannot block verification or password emails |
| Privacy | Name, email, company and message only. Not stored in the database or logged. Privacy notice beside the form. Mailbox retention and any storage need your decision |
| Failure | The same success text for accepted and filtered messages; a mail link if the service is unavailable |

**Alternatives:** calling `app.weavdash.com` directly needs CORS on the PRM domain; a third-party form adds a data processor. **Acceptance when approved:** only the allowlisted request reaches Laravel, no cookie is set, limits and the mail share hold under a flood test, and a security review passes.
