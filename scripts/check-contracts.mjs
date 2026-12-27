// Checks the client schemas of apps/prm (listed in contracts/answers.ts) and the manifest against the recorded answers of the API:
// node scripts/check-contracts.mjs [folder]. Without a folder it reads contracts/fixtures.
//
// The schemas ignore unknown fields, as the client does in production. Here a parsed answer must equal the recorded
// one, so that an unknown field fails too. For the same reason a schema must not change a value.
//
// src/scripts/check-contracts.py records the answers and compares them with the committed ones.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import * as schemas from '../contracts/answers.ts';

const uuid = z.string().regex(/^00000000-0000-4000-8000-\d{12}$/);
const manifestFile = z.record(
    z.string(),
    z.strictObject({
        endpoint: z.string().regex(/^(GET|POST|PATCH|PUT|DELETE) [\w/{}-]+$/),
        scenarios: z.record(
            z.string(),
            z.strictObject({
                status: z.int(),
                /** Error code and form fields of a refusal. */
                code: z.string().optional(),
                fields: z.array(z.string()).optional(),
                /** This answer must not differ from the one of another scenario, or it would tell them apart. */
                sameAs: z.string().optional(),
            }),
        ),
    }),
);
const fixtureFile = z.strictObject({
    request: z.strictObject({
        method: z.string(),
        path: z.string(),
        workspace: z.string().nullable(),
        body: z.record(z.string(), z.unknown()).nullable(),
    }),
    response: z.strictObject({
        status: z.int(),
        headers: z.strictObject({
            'cache-control': z.literal('no-store, private'),
            'content-type': z.literal('application/json'),
            'referrer-policy': z.literal('no-referrer'),
            'retry-after': z.string().regex(/^\d+$/).optional(),
            'x-request-id': uuid,
            'x-workspace-id': uuid.optional(),
        }),
        body: z.unknown(),
    }),
});

const isObject = (value) => typeof value === 'object' && value !== null;

/** Names the fields that parsing left out or changed. */
function changes(recorded, parsed, at = '') {
    if (isDeepStrictEqual(recorded, parsed)) return [];
    if (!isObject(recorded) || !isObject(parsed)) return [`${at || 'body'} is changed by the schema`];
    return Object.keys(recorded).flatMap((key) =>
        key in parsed
            ? changes(recorded[key], parsed[key], at ? `${at}.${key}` : key)
            : [`${at ? `${at}.` : ''}${key} is not in the schema`],
    );
}

function parse(schema, value) {
    const result = schema.safeParse(value);
    return result.success
        ? changes(value, result.data)
        : result.error.issues.map((issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`);
}

/** `fixtures` maps `<endpoint>/<scenario>` to the content of the file. */
export function checkContracts({ manifest, fixtures, answers = schemas.answers, problem = schemas.problem }) {
    const shape = manifestFile.safeParse(manifest);
    if (!shape.success) return [`manifest.json: ${z.prettifyError(shape.error)}`];
    const problems = [];
    const required = new Map(
        Object.entries(manifest).flatMap(([folder, { endpoint, scenarios }]) =>
            Object.entries(scenarios).map(([name, scenario]) => [`${folder}/${name}`, { folder, endpoint, scenario }]),
        ),
    );
    for (const folder of Object.keys(answers)) {
        if (!(folder in manifest)) problems.push(`${folder}: has a schema but is not in the manifest`);
    }
    for (const folder of Object.keys(manifest)) {
        if (!(folder in answers)) problems.push(`${folder}: is in the manifest but has no schema`);
    }
    for (const name of required.keys()) {
        if (!fixtures.has(name)) problems.push(`${name}: is in the manifest but was not recorded`);
    }

    for (const [name, fixture] of fixtures) {
        const found = required.get(name);
        if (!found) {
            problems.push(`${name}: was recorded but is not in the manifest`);
            continue;
        }
        const report = (text) => problems.push(`${name}: ${text}`);
        const envelope = fixtureFile.safeParse(fixture);
        if (!envelope.success) {
            report(z.prettifyError(envelope.error));
            continue;
        }
        const { folder, endpoint, scenario } = found;
        const { request, response } = envelope.data;
        const [method, address] = endpoint.split(' ');
        const pattern = new RegExp(`^/api/app/${address.replace(/\{\w+\}/g, '[^/?]+')}(\\?.*)?$`);
        if (request.method !== method || !pattern.test(request.path)) report(`the request is not ${endpoint}`);
        if (response.status !== scenario.status) report(`status ${response.status}, expected ${scenario.status}`);
        const answeredFor = response.headers['x-workspace-id'];
        if (request.workspace && answeredFor && answeredFor !== request.workspace)
            report('answers for another workspace');

        if (response.status >= 400) {
            parse(problem, response.body).forEach(report);
            const fields = Object.keys(response.body?.errors ?? {}).sort();
            if (response.body?.code !== scenario.code) report(`code ${response.body?.code}, expected ${scenario.code}`);
            if (!isDeepStrictEqual(fields, [...(scenario.fields ?? [])].sort()))
                report(`errors for "${fields}", expected "${scenario.fields ?? ''}"`);
        } else if (answers[folder]) {
            parse(answers[folder], response.body).forEach(report);
        }
        if (scenario.sameAs) {
            const other = fixtures.get(`${folder}/${scenario.sameAs}`);
            if (!isDeepStrictEqual(other?.response, response)) report(`differs from ${scenario.sameAs}`);
        }
    }
    return problems;
}

/** Reads every file below a folder of fixtures. */
export function readFixtures(folder) {
    const files = readdirSync(folder, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
    return new Map(
        files.map((entry) => {
            const file = path.join(entry.parentPath, entry.name);
            const name = path
                .relative(folder, file)
                .split(path.sep)
                .join('/')
                .replace(/\.json$/, '');
            return [name, JSON.parse(readFileSync(file, 'utf8'))];
        }),
    );
}

export function readManifest() {
    return JSON.parse(readFileSync(new URL('../contracts/manifest.json', import.meta.url), 'utf8'));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const folder = process.argv[2] ?? fileURLToPath(new URL('../contracts/fixtures', import.meta.url));
    const fixtures = readFixtures(folder);
    const problems = checkContracts({ manifest: readManifest(), fixtures });
    console.log(
        problems.length
            ? `Contract check failed:\n- ${problems.join('\n- ')}`
            : `Contract check passed: ${fixtures.size} recorded answers match the client schemas and the manifest.`,
    );
    process.exitCode = problems.length ? 1 : 0;
}
