// The gates are shell scripts without a checkout, so they cannot share a file. These tests keep the three copies equal
// and make sure that no job is left out of its gate.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const SUITES = { workspace: 'workspace', backend: 'application', frontend: 'application' };

/** Reads the few parts of a workflow that matter here. Jobs are indented by two spaces and their keys by four. */
function read(name) {
    const text = readFileSync(new URL(`../.github/workflows/${name}.yml`, import.meta.url), 'utf8');
    const jobs = new Map();
    let job;
    for (const line of text.slice(text.indexOf('\njobs:\n') + 7).split('\n')) {
        const start = /^ {2}([\w-]+):$/.exec(line);
        if (start) jobs.set(start[1], (job = { keys: {}, lines: [] }));
        else job?.lines.push(line);
        const key = /^ {4}([\w-]+): (.+)$/.exec(line);
        if (key && job) job.keys[key[1]] = key[2];
    }
    const gate = jobs.get(`${name}-gate`);
    const body = gate.lines.join('\n');
    const env = (variable) => new RegExp(`^ {10}${variable}: (.+)$`, 'm').exec(body)[1];
    return { jobs, gate, env, script: body.slice(body.indexOf('        run: |\n')).replace(/\n( {2}#.*)?\s*$/, '') };
}

for (const [name, suite] of Object.entries(SUITES)) {
    const { jobs, gate, env } = read(name);
    const others = [...jobs.keys()].filter((job) => job !== `${name}-gate`);
    const maySkip = env('MAY_SKIP').split(' ');

    test(`${name}: the gate always runs and covers every other job`, () => {
        assert.equal(gate.keys.if, '${{ always() }}');
        assert.deepEqual(env('EXPECTED').split(' ').sort(), [...others].sort());
        assert.deepEqual(gate.keys.needs.slice(1, -1).split(', ').sort(), [...others].sort());
        assert.equal(env('SUITE'), suite);
    });

    test(`${name}: only the listed jobs can be skipped, and only for the answer "false"`, () => {
        assert.ok(maySkip.length > 0 && !maySkip.includes('changes'));
        for (const job of others) {
            const condition = maySkip.includes(job)
                ? `\${{ !cancelled() && needs.changes.outputs.${suite} != 'false' }}`
                : undefined;
            assert.equal(jobs.get(job).keys.if, condition, job);
            if (condition) assert.equal(jobs.get(job).keys.needs, '[changes]', job);
        }
        assert.equal(jobs.get('changes').keys.uses, './.github/workflows/changes.yml');
    });
}

test('all gates use the same script', () => {
    const scripts = Object.keys(SUITES).map((name) => read(name).script);
    assert.match(scripts[0], /exit "\$failed"$/);
    assert.equal(new Set(scripts).size, 1);
});

test('the clean setup runs every part, and leaves out only WebKit for the answer "false"', () => {
    const matrix = read('backend').jobs.get('clean-setup').lines.join('\n');
    const [short, full] = [...matrix.matchAll(/'(\["suites".*?\])'/g)].map(([, list]) => JSON.parse(list));
    assert.match(matrix, /fromJSON\(needs\.changes\.outputs\.webkit == 'false'\n/);
    const halves = (projects) => projects.flatMap((project) => [`${project}-1`, `${project}-2`]);
    assert.deepEqual(short, ['suites', ...halves(['desktop', 'mobile'])]);
    assert.deepEqual(full, [...short, ...halves(['webkit-desktop', 'webkit-mobile'])]);
});

test('every browser project of the PRM has its own job', () => {
    const config = readFileSync(new URL('../apps/prm/playwright.config.ts', import.meta.url), 'utf8');
    const projects = [...config.matchAll(/\{ name: '([\w-]+)'/g)].map(([, name]) => name);
    assert.ok(projects.length > 0);
    const job = read('workspace').jobs.get('browser').lines.join('\n');
    assert.deepEqual(/^ {8}project: \[(.+)\]$/m.exec(job)[1].split(', '), projects);
});
