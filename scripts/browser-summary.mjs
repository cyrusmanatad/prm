// Reads Playwright's JSON report, fails unless every test ran and passed, and writes a summary that is safe to publish.
// The summary is built from a fixed list of fields. Everything else in the report is left out, such as error text and test
// titles, which can hold data. The file and line identify a test.
import { readFileSync, writeFileSync } from 'node:fs';
import { cpus, totalmem } from 'node:os';
import { fileURLToPath } from 'node:url';

const specs = (suite) => [...(suite.specs ?? []), ...(suite.suites ?? []).flatMap(specs)];

export function summarize(report) {
    const tests = (report.suites ?? []).flatMap(specs).flatMap((spec) =>
        spec.tests.map((test) => ({
            file: spec.file,
            line: spec.line,
            browser: test.projectName,
            outcome: test.status,
            result: test.results.at(-1)?.status ?? 'not run',
            durationMs: test.results.reduce((sum, result) => sum + result.duration, 0),
        })),
    );
    const problems = tests
        .filter((test) => test.outcome !== 'expected' || test.result !== 'passed')
        .map((test) => `${test.file}:${test.line} ${test.result}`);
    if (!tests.length) problems.push('no test ran');
    if (report.errors?.length) problems.push(`${report.errors.length} error(s) outside the tests`);
    return { tests, problems };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const [, , input, output] = process.argv;
    const { tests, problems } = summarize(JSON.parse(readFileSync(input, 'utf8')));
    const runner = {
        node: process.version,
        cpu: cpus()[0]?.model,
        cpus: cpus().length,
        memoryGb: Math.round(totalmem() / 2 ** 30),
    };
    writeFileSync(output, JSON.stringify({ runner, tests, problems }, null, 4));
    console.log(
        problems.length
            ? `Browser tests incomplete:\n- ${problems.join('\n- ')}`
            : `${tests.length} browser tests passed.`,
    );
    process.exitCode = problems.length ? 1 : 0;
}
