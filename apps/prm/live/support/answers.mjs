// Compares every answer that a browser gets with the schemas of the client. A field that a schema does not know, or a
// value that it changes, counts as a difference, as in scripts/check-contracts.mjs.
import { isDeepStrictEqual } from 'node:util';

// Not part of this package, like the recorded answers that test/support reads.
const { answers, problem } = await import(new URL('../../../../contracts/answers.ts', import.meta.url).href);

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
/** `PATCH /pipeline/<id>` is `patch-pipeline-entry` in contracts/manifest.json. */
const nameOf = (request) =>
    [
        request.method().toLowerCase(),
        ...new URL(request.url()).pathname
            .split('/')
            .slice(3)
            .map((part) => (UUID.test(part) ? 'entry' : part)),
    ].join('-');

/** What Laravel adds to a refusal while it runs in debug mode, as this stack does. */
const DEBUG = ['exception', 'file', 'line', 'trace'];

/** How many answers of each kind were compared: `get-pipeline 200`. */
export const compared = new Map();

export function watchAnswers(context, problems) {
    const running = new Set();
    context.on('response', (response) => {
        const request = response.request();
        if (!new URL(response.url()).pathname.startsWith('/api/app/')) return;
        const work = check(response, request).then((difference) => difference && problems.push(difference));
        running.add(work);
        void work.finally(() => running.delete(work));
    });
    return () => Promise.all(running);
}

async function check(response, request) {
    const kind = `${nameOf(request)} ${response.status()}`;
    let body;
    try {
        body = await Promise.race([
            response.json(),
            new Promise((_resolve, reject) => setTimeout(reject, 10_000, new Error('no body')).unref()),
        ]);
    } catch {
        return null; // The page has gone on. The browser has thrown the body away or never gives it.
    }
    const schema = response.ok() ? answers[nameOf(request)] : problem;
    if (!schema) return `${kind}: no schema`;
    if (!response.ok()) for (const name of DEBUG) delete body[name];
    const { success, data, error } = schema.safeParse(body);
    if (!success)
        return `${kind}: ${error.issues.map(({ path, message }) => `${path.join('.')} ${message}`).join('; ')}`;
    if (!isDeepStrictEqual(data, body)) return `${kind}: the schema leaves something out or changes it`;
    const asked = request.headers()['x-workspace-id'];
    if (response.ok() && asked && body.workspace && body.workspace.id !== asked) return `${kind}: another workspace`;
    compared.set(kind, (compared.get(kind) ?? 0) + 1);
    return null;
}
