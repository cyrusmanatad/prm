import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { classify } from './classify-changes.mjs';

const NONE = { workspace: false, application: false, webkit: false };
const WORKSPACE = { workspace: true, application: false, webkit: false };
const APPLICATION = { workspace: false, application: true, webkit: false };
const ALL = { workspace: true, application: true, webkit: false };
const VUE = { ...APPLICATION, webkit: true };
const files = (...paths) => paths.map((path) => ({ path, regular: true }));

for (const [name, expected, paths] of [
    [
        'documents need no suite',
        NONE,
        ['planning/a/b.md', 'README.md', 'AGENTS.md', 'docs/x.md', '.claude/skills/x/SKILL.md'],
    ],
    ['workspace files', WORKSPACE, ['apps/prm/src/main.tsx']],
    ['shared packages', WORKSPACE, ['packages/ui/src/button.tsx']],
    ['root scripts', WORKSPACE, ['scripts/check-links.mjs']],
    ['manifest, catalog, lockfile, Turbo and format settings', WORKSPACE, ['package.json']],
    ['catalog', WORKSPACE, ['pnpm-workspace.yaml']],
    ['lockfile', WORKSPACE, ['pnpm-lock.yaml']],
    ['Turbo', WORKSPACE, ['turbo.json']],
    ['format settings', WORKSPACE, ['.prettierrc.json']],
    ['Laravel and Vue', APPLICATION, ['src/app/Http/Kernel.php']],
    ['Compose', APPLICATION, ['compose.yaml', 'compose.staging.yaml']],
    ['Markdown inside the application is source', APPLICATION, ['src/app/AGENTS.md']],
    ['Vue pages', VUE, ['src/app/a.php', 'src/resources/js/pages/Home.vue']],
    ['styles', VUE, ['src/resources/css/foundation.css']],
    ['browser specs', VUE, ['src/tests/Browser/crm.spec.ts']],
    ['Vue dependencies', VUE, ['src/package-lock.json']],
    ['the build and browser settings of Vue', VUE, ['src/vite.config.ts', 'src/playwright.config.ts']],
    ['other tests of the application', APPLICATION, ['src/tests/Acceptance/CrmTest.php']],
    ['Markdown inside the workspace is source', WORKSPACE, ['packages/README.md']],
    ['a document with one source file', APPLICATION, ['planning/a.md', 'src/a.php']],
    ['both applications', ALL, ['planning/a.md', 'src/a.php', 'apps/web/a.ts']],
    ['workflows', ALL, ['.github/workflows/backend.yml']],
    ['Markdown for GitHub', ALL, ['.github/pull_request_template.md']],
    ['recorded contracts, which both sides must match', ALL, ['contracts/fixtures/get-pipeline/success.json']],
    ['shared client schemas', ALL, ['apps/prm/src/lib/contracts/session.ts']],
    ['client schemas of a feature', ALL, ['apps/prm/src/features/leads/api/schemas.ts']],
    ['other files of a feature', WORKSPACE, ['apps/prm/src/features/leads/api/queries.ts']],
    [
        'the list of client schemas and the manifest of the contracts',
        ALL,
        ['contracts/answers.ts', 'contracts/manifest.json'],
    ],
    ['the classifier itself', ALL, ['scripts/classify-changes.mjs']],
    ['the tests of the classifier', ALL, ['scripts/classify-changes.test.mjs']],
]) {
    test(`classifies ${name}`, () => assert.deepEqual(classify(files(...paths)), expected));
}

test('runs everything for any path without a rule', () => {
    for (const path of [
        '.gitignore',
        '.gitattributes',
        '.editorconfig',
        '.npmrc',
        'new-folder/file.ts',
        'planning/evidence/favicon/check.mjs',
        'planning/evidence/m2/crm.json',
        'planning/evidence/unit.log',
        'planning/notes.mdx',
        'docs/plan.pdf',
        'mockup/index.html',
        'srcx/a.php',
        'apps',
        'src',
        'compose.yaml.bak',
        'nested/compose.yaml',
        'nested/package.json',
        'Src/a.php',
    ]) {
        assert.deepEqual(classify(files(path)), ALL, path);
    }
});

test('a symbolic link or submodule never counts as a document', () => {
    assert.deepEqual(classify([{ path: 'planning/a.md', regular: false }]), { ...ALL, webkit: true });
});

test('refuses an empty list', () => {
    assert.throws(() => classify([]), /no changed file/i);
});

// The tests below run the script in real repositories, checked out as GitHub does it for a pull request.
const folders = [];
after(() => folders.forEach((folder) => rmSync(folder, { recursive: true, force: true })));

const SCRIPT = fileURLToPath(new URL('classify-changes.mjs', import.meta.url));
const GIT_ENV = {
    PATH: process.env.PATH,
    HOME: tmpdir(),
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 't',
    GIT_AUTHOR_EMAIL: 't@example.invalid',
    GIT_COMMITTER_NAME: 't',
    GIT_COMMITTER_EMAIL: 't@example.invalid',
};

/** Creates a repository with a base commit, then a merge of `change` into a base that has moved on. */
function pullRequest(change) {
    const folder = mkdtempSync(join(tmpdir(), 'classify-'));
    folders.push(folder);
    const git = (...args) => execFileSync('git', args, { cwd: folder, env: GIT_ENV, encoding: 'utf8' }).trim();
    const write = (path, text) => {
        mkdirSync(dirname(join(folder, path)), { recursive: true });
        writeFileSync(join(folder, path), text);
    };
    const commit = () => {
        git('add', '--all', '.');
        git('commit', '-qm', 'x', '--allow-empty');
    };
    git('init', '-q', '-b', 'main');
    write('src/old.php', 'A file with enough text to be found as a rename.\n'.repeat(5));
    write('src/kept.php', 'Keeps the folder, so that Git sees a moved file and not a moved folder.\n');
    write('planning/a.md', 'a\n');
    commit();
    git('checkout', '-qb', 'topic');
    change({ git, write, folder });
    commit();
    const head = git('rev-parse', 'HEAD');
    git('checkout', '-q', 'main');
    write('src/other.php', 'Merged by someone else.\n');
    commit();
    git('merge', '-q', '--no-ff', '--no-edit', 'topic');
    return { folder, head, git };
}

function run(folder, env) {
    const output = join(folder, '.git', 'output');
    writeFileSync(output, '');
    const result = spawnSync(process.execPath, [SCRIPT], {
        cwd: folder,
        env: { ...GIT_ENV, GITHUB_OUTPUT: output, ...env },
        encoding: 'utf8',
    });
    return { code: result.status, output: readFileSync(output, 'utf8'), text: result.stdout + result.stderr };
}

const asPullRequest = ({ folder, head }) => run(folder, { EVENT: 'pull_request', PR_HEAD: head });

test('reads only the changes of the pull request, not those already on main', () => {
    const result = asPullRequest(pullRequest(({ write }) => write('planning/a.md', 'b\n')));
    assert.equal(result.code, 0, result.text);
    assert.equal(result.output, 'workspace=false\napplication=false\nwebkit=false\n');
});

test('counts both sides of a move, and a deletion', () => {
    const moved = pullRequest(({ git, folder }) => {
        mkdirSync(join(folder, 'apps/prm'), { recursive: true });
        git('mv', 'src/old.php', 'apps/prm/new.php');
    });
    assert.equal(asPullRequest(moved).output, 'workspace=true\napplication=true\nwebkit=false\n');
    const deleted = pullRequest(({ git }) => git('rm', '-q', 'src/old.php'));
    assert.equal(asPullRequest(deleted).output, 'workspace=false\napplication=true\nwebkit=false\n');
});

test('a document replaced by a symbolic link runs everything', () => {
    const linked = pullRequest(({ folder }) => {
        rmSync(join(folder, 'planning/a.md'));
        symlinkSync('../src/old.php', join(folder, 'planning/a.md'));
    });
    assert.equal(asPullRequest(linked).output, 'workspace=true\napplication=true\nwebkit=true\n');
});

test('handles unusual file names and does not print them raw', () => {
    const result = asPullRequest(pullRequest(({ write }) => write('planning/ü\n::error::x.md', 'x')));
    assert.equal(result.output, 'workspace=false\napplication=false\nwebkit=false\n');
    assert.doesNotMatch(result.text, /^::/m);
});

test('main and manual runs need everything', () => {
    const { folder } = pullRequest(({ write }) => write('planning/a.md', 'b\n'));
    for (const EVENT of ['push', 'workflow_dispatch']) {
        assert.equal(run(folder, { EVENT }).output, 'workspace=true\napplication=true\nwebkit=true\n');
    }
});

test('fails without an answer when the list of changes cannot be trusted', () => {
    const good = pullRequest(({ write }) => write('planning/a.md', 'b\n'));
    const refused = (folder, env) => {
        const result = run(folder, env);
        assert.equal(result.code, 1, result.text);
        assert.equal(result.output, '');
    };
    refused(good.folder, { EVENT: 'pull_request', PR_HEAD: '0'.repeat(40) });
    refused(good.folder, { EVENT: 'pull_request' });
    refused(good.folder, {});
    const empty = pullRequest(() => {});
    refused(empty.folder, { EVENT: 'pull_request', PR_HEAD: empty.head });

    const clone = (depth) => {
        const folder = mkdtempSync(join(tmpdir(), 'classify-'));
        folders.push(folder);
        execFileSync('git', ['clone', '-q', `--depth=${depth}`, `file://${good.folder}`, folder], { env: GIT_ENV });
        return folder;
    };
    refused(clone(1), { EVENT: 'pull_request', PR_HEAD: good.head });
    assert.equal(run(clone(2), { EVENT: 'pull_request', PR_HEAD: good.head }).code, 0);

    const tree = good.git('rev-parse', 'HEAD^{tree}');
    const parents = ['HEAD^1', good.head, 'HEAD'].flatMap((parent) => ['-p', parent]);
    good.git('checkout', '-q', good.git('commit-tree', tree, ...parents, '-m', 'three parents'));
    refused(good.folder, { EVENT: 'pull_request', PR_HEAD: good.head });

    good.git('checkout', '-q', good.head);
    refused(good.folder, { EVENT: 'pull_request', PR_HEAD: good.head });
});
