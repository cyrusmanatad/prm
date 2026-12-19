import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { checkStaticExport } from './check-static-export.mjs';

const ROBOTS = '<meta name="robots" content="noindex, nofollow"/>';
const INDEX = `${ROBOTS}<h1>Website</h1><button type="button" class="px-4">Go</button>`;
const NOT_FOUND = `${ROBOTS}<h1>Page not found</h1>`;

function problems(t, files) {
    const folder = mkdtempSync(path.join(tmpdir(), 'static-export-'));
    t.after(() => rmSync(folder, { recursive: true }));
    for (const [name, html] of Object.entries(files)) writeFileSync(path.join(folder, name), html);
    return checkStaticExport(folder);
}

test('accepts a complete export', (t) => {
    assert.deepEqual(problems(t, { 'index.html': INDEX, '404.html': NOT_FOUND }), []);
});

test('reports missing pages', (t) => {
    assert.deepEqual(problems(t, {}), ['index.html is missing', '404.html is missing']);
});

test('reports missing content and an indexable page', (t) => {
    assert.deepEqual(problems(t, { 'index.html': '<h1></h1>', '404.html': NOT_FOUND.replace('noindex', 'index') }), [
        'index.html lacks a heading',
        'index.html lacks the shared button',
        'index.html lacks no-index',
        '404.html lacks no-index',
    ]);
});
