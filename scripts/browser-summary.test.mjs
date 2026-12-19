import assert from 'node:assert/strict';
import { test } from 'node:test';
import { summarize } from './browser-summary.mjs';

const run = (status, outcome = 'expected', extra = {}) => ({
    file: 'app.spec.ts',
    line: 3,
    title: 'opens https://example.test/x?signature=planted',
    tests: [{ projectName: 'chromium', status: outcome, results: [{ status, duration: 12, ...extra }] }],
});
const report = (...specs) => ({ suites: [{ specs: [], suites: [{ specs }] }], errors: [] });

test('accepts a report where every test passed', () => {
    const { tests, problems } = summarize(report(run('passed'), run('passed')));
    assert.equal(tests.length, 2);
    assert.deepEqual(problems, []);
});

test('rejects failed, skipped, flaky and expected-to-fail tests', () => {
    const { problems } = summarize(
        report(run('failed', 'unexpected'), run('skipped', 'skipped'), run('passed', 'flaky'), run('failed')),
    );
    assert.equal(problems.length, 4);
});

test('rejects an empty report and errors outside the tests', () => {
    assert.deepEqual(summarize({ suites: [], errors: [{ message: 'x' }] }).problems, [
        'no test ran',
        '1 error(s) outside the tests',
    ]);
});

test('keeps cookies, tokens, signed links and page content out of the summary', () => {
    const planted = ['weavdash_session=planted', 'Bearer planted', 'https://example.test/x?signature=planted'];
    const secrets = {
        error: { message: planted[0] },
        stdout: [{ text: planted[1] }],
        attachments: [{ name: 'trace', path: planted[2] }],
    };
    const summary = JSON.stringify(
        summarize({ ...report(run('failed', 'unexpected', secrets)), errors: [{ message: planted[0] }] }),
    );
    assert.doesNotMatch(summary, /planted/);
});
