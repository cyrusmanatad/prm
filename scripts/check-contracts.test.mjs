import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { answers } from '../contracts/schemas/index.ts';
import { checkContracts, readFixtures, readManifest } from './check-contracts.mjs';

const recorded = readFixtures(fileURLToPath(new URL('../contracts/fixtures', import.meta.url)));

/** Runs the check on a copy of the committed contracts after one change. */
function after(change) {
    const contracts = structuredClone({ manifest: readManifest(), fixtures: recorded });
    contracts.answers = { ...answers };
    change(contracts, (name) => contracts.fixtures.get(name).response);
    return checkContracts(contracts);
}

test('the committed contracts pass', () =>
    assert.deepEqual(
        after(() => {}),
        [],
    ));

for (const [name, expected, change] of [
    [
        'a field the client does not know',
        /^get-pipeline-entry\/success: entry\.priority is not in the schema$/,
        (_, answer) => (answer('get-pipeline-entry/success').body.entry.priority = 1),
    ],
    [
        'an unknown field inside a list',
        /entry\.activities\.0\.author is not in the schema/,
        (_, answer) => (answer('get-pipeline-entry/success').body.entry.activities[0].author = 'x'),
    ],
    [
        'a missing field',
        /^get-pipeline-entry\/success: entry\.notes: /,
        (_, answer) => delete answer('get-pipeline-entry/success').body.entry.notes,
    ],
    [
        'another type',
        /entries\.0\.value_minor: /,
        (_, answer) => (answer('get-pipeline/success').body.entries[0].value_minor = 5),
    ],
    [
        'another error code',
        /code conflict, expected version_conflict/,
        (_, answer) => (answer('patch-pipeline-entry/version-conflict').body.code = 'conflict'),
    ],
    [
        'another field of a form',
        /errors for "stage", expected "version"/,
        (_, answer) =>
            (answer('post-pipeline-entry-stage/version-conflict').body.errors = { stage: ['Changed elsewhere.'] }),
    ],
    [
        'another status',
        /status 404, expected 403/,
        (_, answer) => (answer('get-pipeline/workspace-suspended').status = 404),
    ],
    [
        'an answer that tells a foreign lead from an unknown one',
        /not-found-foreign: differs from not-found/,
        (_, answer) => (answer('get-pipeline-entry/not-found-foreign').body.message = 'Not yours.'),
    ],
    [
        'an answer for another workspace',
        /answers for another workspace/,
        (_, answer) =>
            (answer('get-pipeline/success').headers['x-workspace-id'] = '00000000-0000-4000-8000-000000000099'),
    ],
    [
        'a scenario that was not recorded',
        /^post-login\/rate-limited: is in the manifest but was not recorded$/,
        ({ fixtures }) => fixtures.delete('post-login/rate-limited'),
    ],
    [
        'a scenario that nobody asked for',
        /^post-login\/extra: was recorded but is not in the manifest$/,
        ({ fixtures }) => fixtures.set('post-login/extra', fixtures.get('post-login/success')),
    ],
    [
        'an endpoint without a schema',
        /^post-login: is in the manifest but has no schema$/,
        (contracts) => delete contracts.answers['post-login'],
    ],
    [
        'a schema that expects another field',
        /^post-login\/success: remember: /,
        (contracts) =>
            (contracts.answers['post-login'] = contracts.answers['post-login'].extend({ remember: z.boolean() })),
    ],
    [
        'a schema that lost a field',
        /^post-login\/success: next is not in the schema$/,
        (contracts) => (contracts.answers['post-login'] = contracts.answers['post-login'].omit({ next: true })),
    ],
    [
        'a schema that changes a value',
        /^post-login\/success: verified is changed by the schema$/,
        (contracts) =>
            (contracts.answers['post-login'] = contracts.answers['post-login'].extend({
                verified: z.boolean().transform(String),
            })),
    ],
]) {
    test(`refuses ${name}`, () => {
        const problems = after(change);
        assert.ok(
            problems.some((problem) => expected.test(problem)),
            problems.join('\n') || 'no problem was found',
        );
    });
}
