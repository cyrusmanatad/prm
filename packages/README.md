# Shared packages

| Package                       | Use                                                                                                            |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `@weavdash/typescript-config` | `./base`; `./react` for Vite apps and React packages; `./nextjs`                                               |
| `@weavdash/eslint-config`     | `./base`; `./react` for Vite apps and React packages; `./nextjs`                                               |
| `@weavdash/ui`                | The design system: `./styles.css` and one path for each control, see below and its [usage rules](ui/README.md) |

## Conventions

- Names are `@weavdash/<folder>`. Every package is private and has version `0.0.0`.
- A new package needs two real consumers. Until then the code stays in its app.
- Nobody imports an app. An import never leaves its package through a relative path.
- Declare an internal package as `"workspace:*"` and import only paths in its `exports`. There is no root export that collects everything.
- Other dependencies use `"catalog:"`. The exact version is in `pnpm-workspace.yaml`. A reviewed exception goes in `scripts/workspace-dependency-exceptions.json` with `file`, `dependency`, `version` and `reason`.
- Scripts are named `build`, `typecheck`, `lint` and `test`, so that Turborepo finds them.

**Tests:** unit and component tests are `test/**/*.test.ts` or `.test.tsx` (`.test.js` in packages without TypeScript), browser tests `e2e/**/*.spec.ts`, and tests of root scripts `scripts/*.test.mjs`. A package with code needs `lint` and `test` scripts, and `typecheck` if it has TypeScript. Skipped, focused and expected-to-fail tests are refused.

ESLint checks the import rules, and `pnpm check:workspace` checks the manifests and the test conventions. Neither sees CSS `@import` paths or file names built at run time.

## Using the design system

Which part to use, and how, is in the [usage rules](ui/README.md).

An app has one style sheet with `@import '@weavdash/ui/styles.css';` and the Tailwind plugin for Vite or PostCSS. That brings Tailwind, the fonts, the tokens and the element defaults.

- **Colours, sizes and breakpoints** are in `ui/src/tokens.css`. Tailwind's own colours, fonts, type sizes, weights, radii, shadows, breakpoints and animations are removed. Its other scales remain, such as widths, line heights and blur. Use the role (`bg-primary`), not the brand value.
- **Accent:** `data-appearance="burgundy"` on `<html>`; purple is the default.
- **Size of controls:** `h-control`, `min-h-control` and `size-control` are 44 px on touch and 36 px with a mouse.
- **Focus** returns to the control that opened a dialog or a sheet, also from a menu item. If that control is gone, set the focus in `onCloseAutoFocus`.
- **Links** that look like a button: `<Button asChild>` around the link.
- **Stages:** `Stage` from `./stage`. A stage colour never stands without its name.
- `TooltipProvider` goes once around the app.

`pnpm --filter @weavdash/prototype dev` shows everything at http://localhost:3110/components. The fonts are under the [SIL Open Font License](ui/fonts/OFL.txt).

## Using the configurations

```js
// eslint.config.js
export { react as default } from '@weavdash/eslint-config/react';
```

```json
{ "extends": "@weavdash/typescript-config/react", "include": ["src"] }
```

Lint rules use type information, so every TypeScript file, including tool configuration, must be in a `tsconfig.json`.

`./react` and `./nextjs` include the Rules of Hooks; a missing effect dependency is an error. Next.js rules are not included: `@next/eslint-plugin-next` mostly concerns links, images, fonts and scripts, which the placeholder site does not have. Decide on it with the first real marketing pages (Phase 7).
