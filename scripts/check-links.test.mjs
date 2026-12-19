import assert from 'node:assert/strict';
import { test } from 'node:test';
import { anchorsOf, checkLinks, linksOf } from './check-links.mjs';

const GUIDE = '# Guide\n\n## First part\n\n## First part\n';

/** Builds the list of files from Markdown contents and the paths of other files. */
function check(markdown, { others = [], exceptions = [] } = {}) {
    const paths = new Set([...Object.keys(markdown), ...others]);
    return checkLinks(paths, new Map(Object.entries(markdown)), exceptions);
}

const exception = { source: 'docs/a.md', target: '../mockup/old.html', reason: 'Never committed.' };

test('accepts links to files, folders, headings and websites', () => {
    const text = [
        '[file](guide.md) [folder](../src/app) [folder](../src/app/) [root](/README.md) [web](https://example.com/x.md)',
        '[heading](guide.md#first-part) [repeated](guide.md#first-part-1) [own](#title) [mail](mailto:a@example.com)',
        '[spaces](<my file.md>) [encoded](my%20file.md "Title") ![image](../src/app/logo.png) [code](../src/app/a.php#L3)',
        '# Title',
    ].join('\n');
    const others = ['README.md', 'src/app/logo.png', 'src/app/a.php', 'docs/my file.md'];
    assert.deepEqual(check({ 'docs/a.md': text, 'docs/guide.md': GUIDE }, { others }), []);
});

test('refuses a broken link and names the file and line', () => {
    const problems = check({ 'docs/a.md': 'Text\n\n[x](missing.md)\n' });
    assert.equal(problems.length, 1);
    assert.match(problems[0], /^docs\/a\.md:3: "missing\.md"/);
});

test('refuses a broken heading in the same and in another file', () => {
    const problems = check({ 'docs/a.md': '[x](#none) [y](guide.md#first-part-2)', 'docs/guide.md': GUIDE });
    assert.equal(problems.length, 2);
});

test('refuses a wrong letter case, a path outside the repository and an invalid encoding', () => {
    for (const target of ['Guide.md', '../../guide.md', '%E0%A4%A.md']) {
        assert.equal(check({ 'docs/a.md': `[x](${target})`, 'docs/guide.md': GUIDE }).length, 1, target);
    }
});

test('finds every way to write a link', () => {
    const text = [
        '[a](a.md) ![b](b.png) [![c](c.png)](d.md)',
        '[e]: e.md "Title"',
        '> [f]: <f f.md>',
        '<a class="x" href="g.md">g</a> <img src=\'h.png\'>',
        '[with (round) [square] brackets](i_(1).md)',
        '[split over',
        'two lines](j.md)',
        '| [k](k.md) | [`l`](l.md) |',
        '[m]( m.md )',
    ].join('\n');
    assert.deepEqual(
        linksOf(text)
            .map((link) => link.target)
            .sort(),
        [
            'a.md',
            'b.png',
            'c.png',
            'd.md',
            'e.md',
            'f f.md',
            'g.md',
            'h.png',
            'i_(1).md',
            'j.md',
            'k.md',
            'l.md',
            'm.md',
        ],
    );
    assert.equal(linksOf(text).find((link) => link.target === 'k.md').line, 8);
});

test('ignores code and comments, and continues after them', () => {
    const text = [
        '```md',
        '[a](a.md)',
        '~~~',
        '```',
        '   ~~~~',
        '[b](b.md)',
        '~~~',
        '~~~~',
        '`[c](c.md)` ``[d](d.md) ` ``',
        '<!-- [e](e.md)',
        '[f](f.md) -->',
        'An open ` tick and [g](g.md)',
        '\\[h](h.md)',
    ].join('\n');
    assert.deepEqual(linksOf(text), [{ target: 'g.md', line: 12 }]);
});

test('an unclosed code block or comment does not hide the links before it', () => {
    assert.equal(linksOf('[a](a.md)\n```\n[b](b.md)').length, 1);
    assert.equal(linksOf('[a](a.md)\n<!-- open\n[b](b.md)').length, 2);
});

test('builds heading anchors as GitHub does', () => {
    const text = [
        '# R3: `/api/app/*` routing, "draft" & more',
        '## [Linked](x.md) heading ##',
        '### snake_case and **bold**',
        'Underlined',
        '---',
        '## Día 1',
        '```',
        '# Not a heading',
        '```',
        '<a id="custom"></a>',
    ].join('\n');
    assert.deepEqual(
        [...anchorsOf(text)],
        ['r3-apiapp-routing-draft--more', 'linked-heading', 'snake_case-and-bold', 'underlined', 'día-1', 'custom'],
    );
});

test('accepts exactly the link named by an exception', () => {
    assert.deepEqual(check({ 'docs/a.md': '[x](../mockup/old.html)' }, { exceptions: [exception] }), []);
});

test('refuses another broken link in a file that has an exception', () => {
    const problems = check(
        { 'docs/a.md': '[x](../mockup/old.html) [y](../mockup/new.html)' },
        { exceptions: [exception] },
    );
    assert.equal(problems.length, 1);
    assert.match(problems[0], /new\.html/);
});

test('refuses the same broken link in another file', () => {
    const files = { 'docs/a.md': '[x](../mockup/old.html)', 'docs/b.md': '[x](../mockup/old.html)' };
    assert.equal(check(files, { exceptions: [exception] }).length, 1);
});

test('refuses an obsolete exception: the link is gone, or its target exists', () => {
    assert.match(check({ 'docs/a.md': 'No link' }, { exceptions: [exception] })[0], /obsolete/);
    const repaired = { others: ['mockup/old.html'], exceptions: [exception] };
    assert.match(check({ 'docs/a.md': '[x](../mockup/old.html)' }, repaired)[0], /obsolete/);
});

test('refuses wildcards, folders, missing reasons, unknown fields and duplicates', () => {
    const files = { 'docs/a.md': '[x](../mockup/old.html)' };
    for (const change of [
        { target: '../mockup/*' },
        { source: 'docs/*.md' },
        { source: 'docs' },
        { target: '../mockup/' },
        { reason: ' ' },
        { reason: undefined },
        { extra: true },
    ]) {
        const problems = check(files, { exceptions: [{ ...exception, ...change }] });
        assert.ok(
            problems.some((problem) => problem.includes('exception 1')),
            JSON.stringify(change),
        );
    }
    assert.ok(check(files, { exceptions: [exception, exception] }).some((problem) => /duplicate/.test(problem)));
    assert.ok(check(files, { exceptions: {} }).length > 0);
});
