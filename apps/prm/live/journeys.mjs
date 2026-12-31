// Journeys in a browser, against the real Laravel with PostgreSQL that run.py starts. Each one brings its own accounts and
// data and can run alone. One that this browser cannot do gives the reason. Arguments:
//   chromium, webkit   the browsers, by default Chromium
//   phone              the small screen as well
//   phone-only         the small screen alone
//   --only=<text>      only the journeys whose file or title contains the text. Can be repeated
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from '@playwright/test';
import { preview } from 'vite';
import { compared, watchAnswers } from './support/answers.mjs';
import { PORT } from './support/page.mjs';
import { releaseAll, reset } from './support/stack.mjs';

const FILES = ['sign-in', 'list', 'board', 'moves', 'write', 'conflicts', 'access', 'isolation', 'session'];
const browsers = { chromium, webkit };
const names = process.argv.slice(2).filter((name) => name in browsers);
const only = process.argv.flatMap((text) => (text.startsWith('--only=') ? [text.slice(7)] : []));
const desktop = { viewport: { width: 1440, height: 900 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const sizes = process.argv.includes('phone-only')
    ? { phone }
    : { desktop, ...(process.argv.includes('phone') && { phone }) };
/** Neither the zone of the server nor a whole number of hours away from it, so that a mix-up is seen. */
const timezoneId = 'Asia/Kolkata';
/** WebKit says this when a page is left while it still asks, as in e2e/support/api.ts. */
const isLeftBehind = (text) => /\/localhost:\d+\/api\/app\/\S* due to access control checks\.$/.test(text);

/** A step without a time limit of its own must not stop everything. The longest journey takes about half a minute. */
const LIMIT = 120_000;
async function inTime(work) {
    let timer;
    const end = new Promise((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error(`It did not end within ${LIMIT / 1000} s.`)), LIMIT);
    });
    return Promise.race([work, end]).finally(() => clearTimeout(timer));
}

/** What each page showed when a journey failed, and its last requests. All accounts and leads are synthetic. */
async function describe({ context, asked }) {
    const pages = context.pages().map(async (page) => {
        const text = await inTime(page.locator('body').innerText({ timeout: 2_000 })).catch(({ message }) => message);
        return `Page ${page.url()}\n${text.slice(0, 600)}`;
    });
    return [...(await Promise.all(pages)), ...asked.slice(-12)].join('\n');
}

const journeys = [];
for (const file of FILES) {
    const module = await import(`./journeys/${file}.mjs`);
    for (const [title, run] of Object.entries(module.journeys)) journeys.push({ title: `${file}: ${title}`, run });
}
const chosen = journeys.filter(({ title }) => !only.length || only.some((text) => title.includes(text)));

const root = fileURLToPath(new URL('..', import.meta.url));
const server = await preview({ root, preview: { port: PORT, strictPort: true } });
let failed = 0;
for (const name of names.length ? names : ['chromium']) {
    const browser = await browsers[name].launch();
    for (const [size, options] of Object.entries(sizes)) {
        for (const { title, run } of chosen) {
            reset();
            const problems = [];
            const contexts = [];
            /** Another browser profile, for another person. */
            const open = async (others = {}, from = browser) => {
                const context = await from.newContext({ timezoneId, ...options, ...others });
                context.setDefaultTimeout(15_000);
                context.on('weberror', (error) => {
                    const { message } = error.error();
                    if (!isLeftBehind(message)) problems.push(message);
                });
                const asked = [];
                const note = (request, end) => {
                    const { pathname } = new URL(request.url());
                    if (pathname.startsWith('/api/app/'))
                        asked.push(`${Date.now() - start} ms ${request.method()} ${pathname} ${end}`);
                };
                context.on('request', (request) => note(request, 'sent'));
                context.on('response', (response) => note(response.request(), response.status()));
                context.on('requestfailed', (request) => note(request, request.failure()?.errorText));
                contexts.push({ context, asked, compareAll: watchAnswers(context, problems) });
                return context;
            };
            const start = Date.now();
            const took = () => `${((Date.now() - start) / 1000).toFixed(0)} s`;
            try {
                const reason = await inTime(run(await open(), { open, engine: name }));
                for (const { compareAll } of contexts) await inTime(compareAll());
                assert.deepEqual(problems, []);
                console.log(`${reason ? 'NOT RUN' : 'passed '} ${name} ${size}: ${title} (${reason ?? took()})`);
            } catch (error) {
                failed++;
                console.log(`FAILED  ${name} ${size}: ${title} (${took()})\n${[error.stack, ...problems].join('\n')}`);
                for (const one of contexts) console.log(await describe(one).catch(String));
            }
            await releaseAll();
            for (const { context } of contexts) await inTime(context.close()).catch(() => {});
        }
    }
    await browser.close();
}
await server.close();
console.log(
    `Answers compared: ${[...compared]
        .sort()
        .map(([kind, times]) => `${kind} (${times})`)
        .join(', ')}`,
);
console.log(failed ? `${failed} journeys failed` : 'All journeys passed');
process.exit(failed ? 1 : 0);
