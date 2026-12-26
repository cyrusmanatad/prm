# Task 5.3 evidence: HTTP client, error model, query defaults and session store

Date: 2026-12-26. Branch `revamp/5-3-client`, based on the unmerged `revamp/5-1-api`. Rules: [C4, C5 and C8](architecture.md#c4-state-ownership), [C6 and C7](api-and-security.md#c6-laravel-integration).

## Scope

In `apps/prm` only, without screens or routes. No dependency was added, and Laravel, Vue and CI are unchanged. `src/app/main.tsx` does not use the client yet; task 5.4 connects it.

| File in `apps/prm/src` | Content |
|---|---|
| `lib/errors/api-error.ts` | `ApiError`, all codes and what the session does about each |
| `lib/contracts.ts` | Hand-written shapes of the session answers. The generated contracts of task 5.2 replace it |
| `lib/http/transport.ts` | One request: headers, current token cookie, 20 s limit, checks of the answer |
| `lib/http/request-gate.ts` | Session-changing steps run alone, also across tabs |
| `lib/http/client.ts`, `scope.ts`, `queries.ts` | `read` and `write` for a captured workspace, query keys and options, cache changes for write callbacks |
| `lib/session/` | Session store, messages between tabs, React provider and hooks |
| `app/query-client.ts`, `app/services.ts` | Query defaults; connection to the browser |

## Commands and results

Node 24.18.0 and pnpm 11.29.1, frozen install.

| Check | Result |
|---|---|
| `pnpm peers check`, `check:workspace`, `format:check`, `audit:check` | Pass |
| `pnpm typecheck`, `lint`, `test`, `build`, each with `--force` | Pass. The app has 130 tests; 12 runs in a row passed |
| `node scripts/check-static-export.mjs`, `node scripts/check-links.mjs`, secret scan | Pass |
| `pnpm --filter @weavdash/prm test:browser` (Chromium) | 4 passed; they cover the placeholder only |

**Size:** the build has 114.95 kB of compressed JavaScript in one file. With the client connected to the start page, as a trial, it has 118.98 kB. The proposed budget is 200 KB for the first signed-in load.

**In Chromium, once, with a temporary script and invented answers:** two tabs with the real browser locks, channel and cookies. A read in one tab waited for the switch in the other, each tab kept its own workspace, the replaced token was sent with the next request, signing out ended both tabs, and local and session storage stayed empty. The script is not kept.

## Planted faults

Each was put in alone, made at least one test fail, and was removed again.

| Fault | Failing tests |
|---|---|
| Workspace read when the request is sent, not when it starts | 1 |
| Token kept from the first request | 2 |
| Late read accepted | 1 |
| Late write callback stores data | 1 |
| Answer of another workspace accepted | 2 |
| Generation does not rise | 5 |
| Step does not wait for running writes | 1 |
| Steps overlap | 1 |
| No lock across tabs | 4 |
| Programming error retried | 1 |
| Offline write kept for later | 1 |
| Workspace data kept after a role change | 1 |

The tests were written together with the code and not strictly before it; the planted faults show that they can fail.

## Choices to confirm

All are small and can be changed in one file.

- **Other tabs pause** through the browser's Web Locks. They need HTTPS or localhost. A tab that does not answer delays a step by at most 20 s.
- **Signing out** waits for a running step but not for running requests.
- **Tabs keep their own workspace.** A step in one tab makes the others reload their session, not change workspace.
- **The session is a store in React Context** (C4), so the `['session']` key root of C5 is unused.
- **The client's request ID** is the server's. Without an answer it is a local one that starts with `local-`.

## Assumption / Open

- How a tab knows its workspace after a page reload. C4 allows no business data in browser storage. `Session.start(id)` accepts an ID, for example from the address. Without one, the person chooses again, unless there is only one workspace.
- Whether a read retries after a timeout ([C5](architecture.md#c5-data-fetching)). It does not.
- `admin_step_up_required` only reaches the caller until Wave 5 decides on the step-up.

## Differences between documents and code

- C7 describes `workspace_mismatch` as "changed in another tab". As built, Laravel sends it only when a file address and its header differ. The client also raises it for an answer that names another workspace.
- C5 asks for an ID for each request. Laravel makes its own and ignores one from the client.

## Not verified

For task 5.8, against a running Laravel with PostgreSQL: T1 to T10 with this client; the real token cookie after sign-in and an authenticator check; `csrf_expired` in a browser without `Sec-Fetch-Site`; the hand-written shapes against real answers; Back after signing out. Also WebKit and Firefox, a suspended tab on a phone, and hosted CI.
