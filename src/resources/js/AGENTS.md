# Frontend Conventions (`src/resources/js`)

**Frozen (2026-12-15, D51):** this Vue application is the functional reference for the React rebuild. Add no features or redesign here. Security fixes are allowed; ask before any other change. The approved exceptions are the [command dialog in the portal headers](../../../planning/shared/decisions.md#exception-to-r2-command-dialog-in-the-vue-headers-2026-12-31) (2026-12-31) and the [Partner workspace redesign](../../../planning/shared/decisions.md#exception-to-r2-partner-workspace-redesign-in-vue-2027-01-02) (2027-01-02), in the steps of its plan. New screens belong to the [rebuild plan](../../../planning/revamp/status.md), which has not started implementation.

Root [AGENTS.md](../../../AGENTS.md) UI standards are mandatory; this file only maps where things live.

- **Pages:** Inertia pages are flat files in `pages/`, resolved by name in `app.ts`. Layouts: `FoundationShell`, `PortalShell`, `ProfessionalShell`, `AdminShell`.
- **Feature code:** domain components, dialogs, composables and types go in `features/<domain>/` (for example `features/finance/`). Shared presentation goes in `components/`.
- **Reuse before adding:** `FormField`, `FieldGroup`, `SelectField`, `MultiSelectField`, `ContentSection`, `DataTable`, `FilterBar`, `FilterChips`, `Pagination`, `EmptyState`, `StatusBadge`, `StatCard`, `RecordHeader`, `RowActionMenu`, `Tabs`, `TabNav`, `DetailList`, `UnavailableNotice`, and the shadcn-vue button in `components/ui/button`.
- **Composables:** `confirmAction` from `useConfirmation` (destructive actions), `useNotify`/`useFlashToast` (feedback), `useValidationFocus`, `useDialogFocus`, `useListFilters`, `usePortalContext`, `useWorkspaceExperience`, `useAppearance`.
- **Navigation:** use Inertia `router`, `Link` and `useForm` with plain URL strings; there is no route helper, client router or Pinia store.
- **Styling:** use tokens and classes from `resources/css/foundation.css` (`--wd-*`), `portal-theme.css` and `app.css`. Purple is the default accent and Burgundy is optional (`useAppearance`). Do not hard-code colours.
- **Types:** TypeScript with typed page props; shared types live in `types/` or the feature's `types.ts`.
- **Checks:** `npm run format:check:changed`, `npm run typecheck`, `npm test`, `npm run build`, then relevant browser specs at desktop and mobile.
