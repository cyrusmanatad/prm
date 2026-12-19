// Checks that `next build` exported the marketing site: both pages exist, hold their content and are not indexed.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const NO_INDEX = /<meta name="robots" content="[^"]*\bnoindex\b[^"]*"/;
const PAGES = {
    'index.html': {
        'a heading': /<h1>[^<]+<\/h1>/,
        'the shared button': /<button type="button"[ >]/,
        'no-index': NO_INDEX,
    },
    '404.html': { 'the not-found heading': /<h1>Page not found<\/h1>/, 'no-index': NO_INDEX },
};

export function checkStaticExport(folder) {
    return Object.entries(PAGES).flatMap(([page, rules]) => {
        const file = path.join(folder, page);
        if (!existsSync(file)) return [`${page} is missing`];
        const html = readFileSync(file, 'utf8');
        return Object.entries(rules).flatMap(([name, rule]) => (rule.test(html) ? [] : [`${page} lacks ${name}`]));
    });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const problems = checkStaticExport(fileURLToPath(new URL('../apps/web/out', import.meta.url)));
    console.log(
        problems.length ? `Static export check failed:\n- ${problems.join('\n- ')}` : 'Static export check passed.',
    );
    process.exitCode = problems.length ? 1 : 0;
}
