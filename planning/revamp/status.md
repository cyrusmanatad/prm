# Frontend rebuild: status

Updated: 2026-12-18. This is the starting point for the rebuild. Plan and decisions: [D51](../shared/decisions.md#d51--frontend-rebuild-in-react).

## Current state

| Phase 1 task | Status |
|---|---|
| 1.1 Planning package, decisions, document conflicts | Done; reviewed and approved by the user 2026-12-18 |
| 1.2 Vue reference and freeze notice | Done. Uses the existing tag `pre-frontend-revamp` (`1c3bddd`) |
| 1.3 Parity register | Done: [parity](parity.md) |
| 1.4 Baseline | Done: [baseline](baseline-evidence.md). All suites pass; one flaky test and the known WebKit limit recorded |
| 1.5 Spike S1, API routing | Done 2026-12-18: every C6 row answered for A and C; recommends C. [Evidence](spikes-evidence.md#s1-api-routing), [prompt](spike-prompts/s1-claude.md). R3 open until G1 |
| 1.6 Spike S2, workspace isolation | Not started. Needs user approval |
| 1.7 Spike S3, contract generation | Not started. Needs user approval |
| 1.8 Spike S4, dependency set | Done 2026-12-18: strict install and all checks pass; pinned set recorded. [Evidence](spikes-evidence.md#s4-dependency-set), [prompt](spike-prompts/s4-codex.md). Set approved at G1 |
| 1.9 Feasibility report, gate G1 | Not started |

**Backend baseline for technical work (2026-12-18):** spikes and later backend experiments start from `main` at `a2c74b2`, which also runs on staging. Since the reference tag it adds the S1-01 and S3-01 migrations, session fixes (sessions are encrypted and replaced after sign-in and authenticator checks; sign-out and revocation also end replaced sessions) and dependency security updates; see the [baseline update](baseline-evidence.md#backend-baseline-update-a2c74b2-2026-12-18). The tag `pre-frontend-revamp` (`1c3bddd`) stays the **Vue functional reference**. `/logout` is exempt from route throttling ([D52](../shared/decisions.md#d52--logout-is-exempt-from-route-throttling)); the exemption covers that route only.

**Not authorized yet:** spikes S2 and S3, application code, new dependencies, repository restructuring, CI or infrastructure changes.

## Open decisions

| Decision | Decided at |
|---|---|
| R3 API routing, R13 request-scoped workspace | Gate G1 |
| R9 Home and Hub merge | Gate G2 |
| R7 contract method (final), R12 pilot timing | Gate G3 |
| R11 contact endpoint | Separate approval; mail link until then |

## Files

| File | Contents | Plan sections |
|---|---|---|
| [overview](overview.md) | Context, summary, risks, assumptions, blockers | A1, A2, H |
| [assessment](assessment.md) | Existing system, roles, API gaps, limits, evidence status | B1, B3–B7 |
| [parity](parity.md) | Capabilities to keep, route map | B2 |
| [architecture](architecture.md) | Repository, React app, state, data, dependencies | C1–C5, C8, C9 |
| [api-and-security](api-and-security.md) | Laravel integration, contracts, spikes S1–S3, tenancy | C6, C7 |
| [design](design.md) | Direction, navigation, design system, prototype | D |
| [marketing](marketing.md) | Public site, deferred contact endpoint | E |
| [quality-and-delivery](quality-and-delivery.md) | Tests, infrastructure, Vue reference, agent workflow | F |
| [roadmap](roadmap.md) | Phases, tasks, gates | G |
| [baseline-evidence](baseline-evidence.md) | Test and runtime results before the rebuild | F1 |
| [spikes-evidence](spikes-evidence.md) | Feasibility spike results (S1 and S4 so far) | 1.5–1.8 |

Section A3 of the plan is decision D51.
