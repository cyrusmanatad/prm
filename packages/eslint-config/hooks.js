import reactHooks from 'eslint-plugin-react-hooks';

const { plugins, rules } = reactHooks.configs.flat.recommended;

/** The plugin's recommended rules. A missing effect dependency is an error here, because a warning fails no check. */
export const hooks = {
    files: ['**/*.{js,jsx,ts,tsx}'],
    plugins,
    rules: { ...rules, 'react-hooks/exhaustive-deps': 'error' },
};
