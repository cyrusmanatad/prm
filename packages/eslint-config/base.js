import tseslint from 'typescript-eslint';
import { workspaceImports } from './workspace-imports.js';

/** Rules for every workspace package. TypeScript files get type-aware rules from the nearest tsconfig.json. */
export const base = tseslint.config(
    { linterOptions: { reportUnusedDisableDirectives: 'error' } },
    {
        files: ['**/*.{ts,tsx,mts,cts}'],
        extends: [tseslint.configs.recommendedTypeChecked],
        languageOptions: { parserOptions: { projectService: true } },
        rules: {
            '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
        },
    },
    {
        files: ['**/*.{js,mjs,cjs,jsx,ts,tsx,mts,cts}'],
        plugins: { weavdash: { rules: { 'workspace-imports': workspaceImports } } },
        rules: { 'weavdash/workspace-imports': 'error' },
    },
);

export default base;
