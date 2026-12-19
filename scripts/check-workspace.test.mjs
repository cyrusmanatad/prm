import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { checkWorkspace, parseWorkspaceFile } from './check-workspace.mjs';

const YAML = `packages:
  - 'apps/*'
  - "packages/*"
strictPeerDependencies: true
catalog:
  # Comment
  react: 19.3.1 # trailing comment
  '@types/react': 19.3.3
`;
const ui = { name: '@weavdash/ui' };
const files = (extra = {}) => ({
    'pnpm-workspace.yaml': YAML,
    'package.json': { name: 'root' },
    'packages/ui/package.json': ui,
    'apps/prm/package.json': { name: '@weavdash/prm' },
    ...extra,
});

function problems(t, content) {
    const root = mkdtempSync(path.join(tmpdir(), 'workspace-check-'));
    t.after(() => rmSync(root, { recursive: true }));
    for (const [file, body] of Object.entries(content)) {
        mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
        writeFileSync(path.join(root, file), typeof body === 'string' ? body : JSON.stringify(body));
    }
    return checkWorkspace(root).problems;
}
const prm = (manifest, extra) => files({ 'apps/prm/package.json': { name: '@weavdash/prm', ...manifest }, ...extra });

test('reads folders and catalog entries', () => {
    const { folders, catalog } = parseWorkspaceFile(YAML);
    assert.deepEqual(folders, ['apps/*', 'packages/*']);
    assert.deepEqual(
        [...catalog],
        [
            ['react', '19.3.1'],
            ['@types/react', '19.3.3'],
        ],
    );
});

test('accepts catalog and internal workspace dependencies in every field', (t) => {
    const manifest = {
        dependencies: { react: 'catalog:', '@weavdash/ui': 'workspace:*' },
        devDependencies: { '@types/react': 'catalog:' },
        optionalDependencies: { react: 'catalog:' },
        peerDependencies: { react: 'catalog:' },
    };
    assert.deepEqual(problems(t, prm(manifest)), []);
});

for (const field of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
    test(`refuses a version written in ${field}`, (t) => {
        const found = problems(t, prm({ [field]: { react: '19.3.1' } }));
        assert.equal(found.length, 1);
        assert.match(found[0], new RegExp(`^apps/prm/package\\.json: ${field} react is "19\\.3\\.1"\\..*"catalog:"`));
    });
}

for (const version of ['^19.3.1', 'latest', 'npm:other@1.0.0', 'file:../x', 'link:../x', 'github:a/b', 'catalog:old']) {
    test(`refuses the specifier ${version}`, (t) => {
        assert.equal(problems(t, prm({ dependencies: { react: version } })).length, 1);
    });
}

test('checks the root and package manifests too', (t) => {
    const content = files({
        'package.json': { name: 'root', devDependencies: { react: '19.3.1' } },
        'packages/ui/package.json': { ...ui, dependencies: { react: '19.3.1' } },
    });
    assert.equal(problems(t, content).length, 2);
});

test('refuses a dependency that the catalog does not have', (t) => {
    assert.match(problems(t, prm({ dependencies: { vue: 'catalog:' } }))[0], /catalog .* has no vue/);
});

test('refuses a fixed version of, or a wrong name for, an internal package', (t) => {
    assert.match(problems(t, prm({ dependencies: { '@weavdash/ui': '1.0.0' } }))[0], /"workspace:\*"/);
    assert.match(problems(t, prm({ dependencies: { '@weavdash/iu': 'workspace:*' } }))[0], /check the spelling/);
});

test('refuses a dependency on an app', (t) => {
    const content = files({ 'packages/ui/package.json': { ...ui, dependencies: { '@weavdash/prm': 'workspace:*' } } });
    assert.match(problems(t, content)[0], /Nothing may depend on an app/);
});

test('refuses a version range in the catalog', (t) => {
    assert.match(
        problems(t, files({ 'pnpm-workspace.yaml': YAML.replace('19.3.1 ', '^19.3.1 ') }))[0],
        /exact version/,
    );
});

test('never reads src/, and refuses to add it to the workspace', (t) => {
    const legacy = { 'src/package.json': { name: 'weavdash', dependencies: { vue: '^3.5.44' } } };
    assert.deepEqual(problems(t, files(legacy)), []);
    const added = files({ ...legacy, 'pnpm-workspace.yaml': YAML.replace('"packages/*"', '"packages/*"\n  - src') });
    assert.match(problems(t, added)[0], /src\/ stays outside/);
});

test('accepts a documented exception, and refuses one without a reason or without a match', (t) => {
    const exception = { file: 'apps/prm/package.json', dependency: 'react', version: '18.3.1', reason: 'Synthetic' };
    const list = 'scripts/workspace-dependency-exceptions.json';
    const declared = { dependencies: { react: '18.3.1' } };
    assert.deepEqual(problems(t, prm(declared, { [list]: [exception] })), []);
    assert.match(problems(t, prm(declared, { [list]: [{ ...exception, reason: ' ' }] }))[0], /no "reason"/);
    assert.match(problems(t, files({ [list]: [exception] }))[0], /matches nothing/);
    assert.equal(problems(t, prm({ dependencies: { react: '18.3.2' } }, { [list]: [exception] })).length, 2);
});
