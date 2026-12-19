// Tests .claude/hooks/format-edited.py in temporary copies: which formatter a file gets, and that it never blocks.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
    chmodSync,
    copyFileSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const repository = fileURLToPath(new URL('../', import.meta.url));
const hook = join(repository, '.claude/hooks/format-edited.py');
const UGLY = 'export const a = {b:"c"}\n';
const PRETTY = "export const a = { b: 'c' };\n";
const folders = [];

after(() => folders.forEach((folder) => rmSync(folder, { recursive: true, force: true })));

function write(root, file, text) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
}

/** A temporary checkout: the real root Prettier, and recorders in place of the tools in src/. */
function checkout({ installed = true } = {}) {
    const root = mkdtempSync(join(tmpdir(), 'format-hook-'));
    folders.push(root);
    for (const file of ['pnpm-workspace.yaml', '.prettierrc.json', '.gitignore']) {
        copyFileSync(join(repository, file), join(root, file));
    }
    if (installed) symlinkSync(join(repository, 'node_modules'), join(root, 'node_modules'));
    write(root, 'src/package.json', '{ "name": "app", "private": true }\n');
    for (const tool of ['node_modules/.bin/prettier', 'vendor/bin/pint']) {
        write(root, `src/${tool}`, `#!/bin/sh\necho "${tool} $*" >> "${root}/calls"\n`);
        chmodSync(join(root, 'src', tool), 0o755);
    }
    return root;
}

/** Writes `text`, runs the hook on the file, and returns the new text, the recorded src/ calls and the report. */
function edit(root, file, text = UGLY) {
    write(root, file, text);
    const input = JSON.stringify({ tool_input: { file_path: join(root, file) } });
    const result = spawnSync('python3', [hook], { cwd: tmpdir(), input, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    let calls = '';
    try {
        calls = readFileSync(join(root, 'calls'), 'utf8').trim();
    } catch {
        // No tool in src/ was called.
    }
    return { text: readFileSync(join(root, file), 'utf8'), calls, report: result.stdout };
}

for (const file of [
    'apps/prm/src/app/a.ts',
    'apps/web/app/a.tsx',
    'packages/ui/src/a.tsx',
    'packages/eslint-config/a.js',
    'scripts/a.mjs',
]) {
    test(`formats ${file} with the root Prettier and its settings`, () => {
        assert.deepEqual(edit(checkout(), file), { text: PRETTY, calls: '', report: '' });
    });
}

test('leaves generated files, the lockfile, ignored files and unknown types alone', () => {
    const root = checkout();
    for (const file of [
        'apps/prm/node_modules/a/a.js',
        'apps/prm/dist/a.js',
        'apps/web/out/a.js',
        'apps/web/.next/a.js',
        'packages/ui/.turbo/a.js',
        'packages/ui/coverage/a.js',
        'apps/prm/test-results/a.js',
        'apps/prm/playwright-report/a.js',
        'packages/pnpm-lock.yaml',
        'apps/web/next-env.d.ts',
        'scripts/a.py',
    ]) {
        assert.deepEqual(edit(root, file), { text: UGLY, calls: '', report: '' }, file);
    }
});

test('reports a syntax error and a missing Prettier without blocking', () => {
    assert.match(edit(checkout(), 'scripts/a.mjs', 'const = ;\n').report, /failed for scripts\/a\.mjs/);
    assert.match(edit(checkout({ installed: false }), 'scripts/a.mjs').report, /pnpm install --frozen-lockfile/);
});

test('keeps the tools of src/ for src/', () => {
    for (const [file, calls] of [
        ['src/resources/js/a.ts', 'node_modules/.bin/prettier --write --log-level warn resources/js/a.ts'],
        ['src/scripts/a.mjs', 'node_modules/.bin/prettier --write --log-level warn scripts/a.mjs'],
        ['src/app/A.php', 'vendor/bin/pint --quiet app/A.php'],
        ['src/resources/views/a.blade.php', ''],
        ['src/public/a.js', ''],
        ['src/package-lock.json', ''],
        ['planning/a.md', ''],
    ]) {
        assert.deepEqual(edit(checkout(), file), { text: UGLY, calls, report: '' }, file);
    }
});
