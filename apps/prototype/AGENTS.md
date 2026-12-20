# Interactive prototype (`apps/prototype`)

Root [AGENTS.md](../../AGENTS.md) rules still apply. Purpose and rules: [design D6](../../planning/revamp/design.md#d6-interactive-prototype).

- **Nothing here is production code.** It exists to approve the experience at gate G2 and is removed at G3. No app may import it; lint refuses that.
- **Synthetic data only**, in memory. Invented people, brands and amounts; addresses on `.example`. No network access, no environment files, nothing copied from a real workspace.
- **Show only what current endpoints can supply.** Note the source in a comment, and report a gap instead of inventing a figure.
- **Every choice lives in the address** (`src/app/view.ts`), so that a view can be shared and tested. The control panel is not part of the product and never covers content on a phone.
- **One store plays Laravel** (`src/mock/store.ts`): every screen reads the same records, writes check versions, and a reload starts again. `save=fails` or `save=conflict` in the address makes the next write go wrong.
- **Vue is the reference for functions, not for looks.** Check behaviour and wording in `src/resources/js` and the controllers.
- **`packages/ui` and `src/components-page` have another owner.** Build around a missing control here and report it.

| Folder            | Holds                                                                | After approval                                           |
| ----------------- | -------------------------------------------------------------------- | -------------------------------------------------------- |
| `src/layouts`     | The shell. Presentational: data, permissions and links are passed in | Candidate for `apps/prm`, after the review in D6         |
| `src/screens`     | Screens                                                              | Reference only                                           |
| `src/mock`        | Synthetic data and simulated behaviour                               | Never moves                                              |
| `src/experiments` | Options to compare, by topic                                         | The losing option is deleted once the decision is logged |
| `src/app`         | Routes, address, navigation; connects the rest                       | Never moves                                              |
| `src/panel`       | Control panel                                                        | Never moves                                              |

`src/layouts` imports no router, mock data or screen. A promotion is its own pull request.

**Commands** (repository root): `pnpm --filter @weavdash/prototype <script>` with `dev` (port 3110), `typecheck`, `lint`, `test`, `build` or `test:browser` (builds first, port 3111; one browser suite at a time). Before completion, follow the `verify-change` skill.
