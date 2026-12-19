import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ESLint } from 'eslint';
import tseslint from 'typescript-eslint';
import { hooks } from '../hooks.js';
import { nextjs } from '../nextjs.js';
import { react } from '../react.js';

const eslint = new ESLint({
    overrideConfigFile: true,
    overrideConfig: [{ files: ['**/*.tsx'], languageOptions: { parser: tseslint.parser } }, hooks],
});
const errors = async (body) => {
    const code = `import { useEffect, useState } from 'react';\nexport function Probe({ id }: { id: string }) {\n${body}\n}`;
    const [result] = await eslint.lintText(code, { filePath: 'probe.tsx' });
    return result.messages.filter(({ severity }) => severity === 2).map(({ ruleId }) => ruleId);
};

test('accepts hooks used correctly', async () => {
    const code =
        'const [open] = useState(false); useEffect(() => { document.title = id; }, [id]); return open ? id : null;';
    assert.deepEqual(await errors(code), []);
});

test('refuses a conditional hook', async () => {
    assert.deepEqual(await errors('if (id) { useState(0); } return null;'), ['react-hooks/rules-of-hooks']);
});

test('refuses a missing effect dependency', async () => {
    const code = 'useEffect(() => { document.title = id; }, []); return null;';
    assert.deepEqual(await errors(code), ['react-hooks/exhaustive-deps']);
});

test('is part of the React and Next.js configurations', () => {
    assert.ok(react.includes(hooks));
    assert.ok(nextjs.includes(hooks));
});
