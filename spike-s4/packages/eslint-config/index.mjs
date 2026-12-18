import tseslint from "typescript-eslint";

export const base = tseslint.config(...tseslint.configs.recommended, {
    rules: {
        "@typescript-eslint/no-unused-vars": [
            "error",
            { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
        ],
        "@typescript-eslint/no-explicit-any": "warn",
    },
});

export default base;
