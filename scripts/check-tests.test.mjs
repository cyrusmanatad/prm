import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkTests } from './check-tests.mjs';

const scripts = { typecheck: 'tsc', lint: 'eslint .', test: 'vitest run' };
const manifest = (extra) => JSON.stringify({ scripts: { ...scripts, ...extra } });
const UNIT = "import { test } from 'vitest';\ntest('x', () => {});\n";
const BROWSER = UNIT.replace('vitest', '@playwright/test');
const check = (extra = {}) =>
    checkTests(
        new Map(
            Object.entries({
                'apps/prm/package.json': manifest({ 'test:browser': 'playwright test' }),
                'apps/prm/src/main.tsx': 'export {};',
                'apps/prm/test/a.test.ts': UNIT,
                'apps/prm/e2e/a.spec.ts': BROWSER,
                'packages/rules/package.json': JSON.stringify({ scripts: { lint: 'eslint .', test: 'node --test' } }),
                'packages/rules/index.js': 'export {};',
                'packages/rules/test/a.test.js': UNIT.replace('vitest', 'node:test'),
                'packages/settings/package.json': '{}',
                'packages/settings/base.json': '{}',
                'scripts/a.test.mjs': UNIT.replace('vitest', 'node:test'),
                ...extra,
            }),
        ),
    );

test('accepts the conventions, and packages without code', () => {
    assert.deepEqual(check(), []);
});

test('accepts support for browser tests, which extends the test of Playwright', () => {
    assert.deepEqual(check({ 'apps/prm/e2e/support/api.ts': BROWSER }), []);
});

for (const name of Object.keys(scripts)) {
    test(`refuses a package without a ${name} script`, () => {
        const found = check({
            'apps/prm/package.json': manifest({ [name]: undefined, 'test:browser': 'playwright test' }),
        });
        assert.equal(found.length, 1);
        assert.match(found[0], new RegExp(`no "${name}" script`));
    });
}

test('refuses code without a manifest', () => {
    assert.equal(check({ 'packages/new/index.js': 'export {};' }).length, 2);
});

for (const [file, text] of [
    ['apps/prm/src/a.test.ts', UNIT],
    ['apps/prm/test/a.test.js', UNIT],
    ['apps/prm/test/helper.ts', UNIT],
    ['apps/prm/e2e/a.ts', BROWSER],
    ['apps/prm/e2e/a.test.ts', BROWSER],
    ['apps/prm/e2e/deep.ts', BROWSER.replace('@playwright/test', './support/api')],
    ['apps/prm/e2e/support/a.test.ts', BROWSER],
    ['packages/rules/e2e/a.spec.ts', BROWSER],
    ['scripts/deep/a.test.mjs', UNIT],
]) {
    test(`refuses a test in ${file}`, () => {
        assert.ok(check({ [file]: text }).some((problem) => problem.startsWith(`${file}: no test runner`)));
    });
}

// Built from parts, so that this file does not report itself.
const call = (name, modifier) => `${name}.${modifier}('x', () => {});`;
for (const line of [
    call('test', 'skip'),
    call('test', 'only'),
    call('it', 'todo'),
    call('describe', 'skip'),
    call('test.describe', 'only'),
    call('test', 'fixme'),
    call('test', 'skipIf(true)'),
    call('t', 'skip'),
    `${'x'}it('x', () => {});`,
    `test('x', { ${'skip'}: true }, () => {});`,
]) {
    test(`refuses ${line}`, () => {
        assert.deepEqual(check({ 'apps/prm/test/a.test.ts': `${UNIT}${line}\n` }), [
            'apps/prm/test/a.test.ts:3: skipped, focused or expected-to-fail test. Fix it or remove it.',
        ]);
    });
}
