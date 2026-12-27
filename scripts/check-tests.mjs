// Fails when tests or checks could be left out without anyone noticing: a package with code but without a check script,
// a test file where no runner looks, or a test that is skipped or focused. Turbo ignores missing scripts, and the test
// runners accept skipped tests.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const CODE = /\.[cm]?[jt]sx?$/;
const TYPESCRIPT = /\.[cm]?tsx?$/;
const TEST_NAME = /\.(test|spec)\.[cm]?[jt]sx?$/;
const TEST_IMPORT =
    /import\s+(?:(?:test|it)\b|\{[^}]*\b(?:test|it|describe|suite)\b[^}]*\})[^;]*?from\s*['"](?:vitest|node:test|@playwright\/test|[^'"]*\/support\/[^'"]+)['"]/;
const HIDDEN = [
    /\b(?:test|it|describe|suite|t|ctx|context)(?:\.\w+)*\.(?:skip|skipIf|runIf|only|todo|fixme|fails?)\b/,
    /\bx(?:test|it|describe)\s*\(/,
    /[{,]\s*(?:skip|only|todo)\s*:/,
];

/** `files` maps each path to its content. Only apps/, packages/ and scripts/ are checked. */
export function checkTests(files) {
    const problems = [];
    const packages = new Map();
    for (const file of files.keys()) {
        const folder = /^(?:apps|packages)\/[^/]+(?=\/)/.exec(file)?.[0];
        if (folder && CODE.test(file)) packages.set(folder, packages.get(folder) || TYPESCRIPT.test(file));
    }

    const places = [/^scripts\/[^/]+\.test\.mjs$/];
    for (const [folder, typescript] of packages) {
        const manifest = files.get(`${folder}/package.json`);
        const scripts = manifest ? (JSON.parse(manifest).scripts ?? {}) : {};
        for (const name of ['lint', 'test', ...(typescript ? ['typecheck'] : [])]) {
            if (!scripts[name]?.trim())
                problems.push(`${folder}/package.json: no "${name}" script, so CI would skip it.`);
        }
        places.push(new RegExp(`^${folder}/test/.+\\.test\\.${typescript ? 'tsx?' : 'js'}$`));
        if (scripts['test:browser']) {
            places.push(new RegExp(`^${folder}/e2e/.+\\.spec\\.ts$`));
            // Extends the `test` that the specs beside it import. It holds no test of its own.
            places.push(new RegExp(`^${folder}/e2e/support/(?!.*\\.(?:test|spec)\\.).+\\.ts$`));
        }
    }

    for (const [file, text] of files) {
        if (!/^(?:apps|packages|scripts)\//.test(file) || !CODE.test(file)) continue;
        if (!TEST_NAME.test(file) && !TEST_IMPORT.test(text)) continue;
        if (!places.some((place) => place.test(file))) {
            problems.push(`${file}: no test runner looks here. See the test conventions in packages/README.md.`);
        }
        text.split('\n').forEach((line, index) => {
            if (HIDDEN.some((pattern) => pattern.test(line))) {
                problems.push(`${file}:${index + 1}: skipped, focused or expected-to-fail test. Fix it or remove it.`);
            }
        });
    }
    return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const root = fileURLToPath(new URL('../', import.meta.url));
    const list = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z', 'apps', 'packages', 'scripts'], {
        cwd: root,
        encoding: 'utf8',
    });
    const paths = list.split('\0').filter((file) => file && existsSync(root + file));
    const problems = checkTests(new Map(paths.map((file) => [file, readFileSync(root + file, 'utf8')])));
    console.log(problems.length ? `Test check failed:\n- ${problems.join('\n- ')}` : 'Test check passed.');
    process.exitCode = problems.length || !paths.length ? 1 : 0;
}
