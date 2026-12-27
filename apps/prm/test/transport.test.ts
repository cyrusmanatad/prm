import { afterEach, expect, test, vi } from 'vitest';
import { ZodError } from 'zod';
import { sessionContext } from '../src/lib/contracts/session.ts';
import { ApiError, SERVER_CODES } from '../src/lib/errors/api-error';
import { createTransport, type ApiRequest } from '../src/lib/http/transport';
import { A, anything, B, context, json, ORIGIN, refusal } from './support/backend';

afterEach(() => vi.useRealTimers());

function setup(answer: (request: Request) => Response | Promise<Response>) {
    const jar = { value: 'other=1; XSRF-TOKEN=first%3D%3D' };
    const requests: Request[] = [];
    const signals: AbortSignal[] = [];
    const send = createTransport({
        origin: ORIGIN,
        cookies: () => jar.value,
        fetch: async (request, { signal }) => {
            requests.push(request);
            signals.push(signal);
            return answer(request);
        },
    });
    const call = (changes: Partial<ApiRequest<unknown>> = {}) =>
        send<unknown>({ method: 'GET', path: '/pipeline', schema: anything, workspaceId: null, ...changes });
    const fail = async (changes: Partial<ApiRequest<unknown>> = {}) => {
        const error: unknown = await call(changes).catch((reason: unknown) => reason);
        if (!(error instanceof ApiError)) throw new Error('Expected an ApiError.', { cause: error });
        return error;
    };
    return { call, fail, jar, requests, signals, last: () => requests.at(-1) as Request };
}

const hang = (request: Request) =>
    new Promise<Response>((_resolve, reject) => {
        request.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    });

test('a request has the address, headers and body that Laravel expects', async () => {
    const { call, last } = setup(() => json({ id: 'x' }, 201, { 'X-Workspace-Id': A }));
    await call({ method: 'POST', body: { brand_name: 'Acme' }, workspaceId: A });
    const { url, method, headers, credentials, redirect, cache } = last();
    expect({ url, method, credentials, redirect, cache }).toEqual({
        url: `${ORIGIN}/api/app/pipeline`,
        method: 'POST',
        credentials: 'same-origin',
        redirect: 'manual',
        cache: 'no-store',
    });
    expect(Object.fromEntries(headers)).toEqual({
        accept: 'application/json',
        'content-type': 'application/json',
        'x-workspace-id': A,
        'x-xsrf-token': 'first==',
    });
    expect(await last().json()).toEqual({ brand_name: 'Acme' });
});

test('query values suit the rules of Laravel and empty ones are left out', async () => {
    const { call, last } = setup(() => json({}));
    await call({ query: { q: 'a & b', due: true, done: false, stage: '', cursor: undefined, size: 0 } });
    expect(new URL(last().url).search).toBe('?q=a+%26+b&due=1&done=0&size=0');
});

test('a form keeps its own content type', async () => {
    const { call, last } = setup(() => json({}));
    const body = new FormData();
    body.set('name', 'value');
    await call({ method: 'POST', body });
    expect(last().headers.get('Content-Type')).toContain('multipart/form-data');
});

test('the token cookie is read again for every request', async () => {
    const { call, jar, last } = setup(() => json({}));
    await call();
    expect(last().headers.get('X-XSRF-TOKEN')).toBe('first==');
    jar.value = 'XSRF-TOKEN=second';
    await call();
    expect(last().headers.get('X-XSRF-TOKEN')).toBe('second');
    jar.value = 'MY-XSRF-TOKEN=wrong';
    await call();
    expect(last().headers.has('X-XSRF-TOKEN')).toBe(false);
    jar.value = 'XSRF-TOKEN=%E0%A4%A';
    await call();
    expect(last().headers.has('X-XSRF-TOKEN')).toBe(false);
});

test.each(['/pipeline/../logout', '/pipeline/x?due=1', '/pipeline/x#y'] as const)(
    'the address %s is a programming error and sends nothing',
    async (path) => {
        const { call, requests } = setup(() => json({}));
        const error: unknown = await call({ path }).catch((reason: unknown) => reason);
        expect(error).toBeInstanceOf(Error);
        expect(error).not.toBeInstanceOf(ApiError);
        expect(requests).toEqual([]);
    },
);

test.each(SERVER_CODES)('the code %s is taken from the answer', async (code) => {
    const { fail } = setup(() => refusal(code, 422));
    expect(await fail()).toMatchObject({ code, status: 422, requestId: 'server-id' });
});

test('an unknown or missing code falls back to the status', async () => {
    expect(await setup(() => refusal('brand_new_code', 409)).fail()).toMatchObject({ code: 'conflict' });
    expect(await setup(() => json({ message: 'x' }, 419)).fail()).toMatchObject({ code: 'csrf_expired' });
});

test('field errors and the waiting time are kept', async () => {
    const body = {
        message: 'Check the form',
        code: 'validation_failed',
        errors: { brand_name: ['Required'], odd: 5, one: 'Single' },
    };
    const { fail } = setup(() => json(body, 422, { 'Retry-After': '60' }));
    expect(await fail({ method: 'POST' })).toMatchObject({
        message: 'Check the form',
        fieldErrors: { brand_name: ['Required'], one: ['Single'] },
        retryAfter: 60,
    });
    expect(await setup(() => refusal('unavailable', 503, { 'Retry-After': 'soon' })).fail()).toMatchObject({
        retryAfter: null,
    });
});

test('a failed connection is a network error with an ID of its own', async () => {
    const error = await setup(() => Promise.reject(new TypeError('Failed to fetch'))).fail({
        path: `/pipeline/${A}/stage`,
    });
    expect(error).toMatchObject({ code: 'network', status: null, route: '/pipeline/{id}/stage', isTemporary: true });
    expect(error.requestId).toMatch(/^local-/);
});

test('an answer that breaks off is a network error, whatever its status was', async () => {
    const broken = () =>
        new Response(new ReadableStream({ pull: (controller) => controller.error(new TypeError('terminated')) }), {
            headers: { 'Content-Type': 'application/json', 'X-Request-Id': 'server-id' },
        });
    expect(await setup(broken).fail({ method: 'POST' })).toMatchObject({
        code: 'network',
        status: null,
        requestId: 'server-id',
        isOutcomeUnknown: true,
    });
});

test('no answer within 20 seconds is a timeout', async () => {
    vi.useFakeTimers();
    const failed = setup(hang).fail();
    let done = false;
    void failed.then(() => (done = true));
    await vi.advanceTimersByTimeAsync(19_999);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await failed).toMatchObject({ code: 'timeout', isTemporary: false });
});

test('the caller can cancel, before and during the request', async () => {
    const { fail, requests, signals } = setup(hang);
    expect(await fail({ signal: AbortSignal.abort() })).toMatchObject({ code: 'cancelled' });
    expect(requests).toEqual([]);
    const controller = new AbortController();
    const failed = fail({ signal: controller.signal });
    controller.abort();
    expect(await failed).toMatchObject({ code: 'cancelled' });
    expect(requests).toHaveLength(1);
    // Given to `fetch` itself, because WebKit can lose the signal of a request.
    expect(signals[0]?.aborted).toBe(true);
});

test.each([
    ['a page', () => new Response('<html>', { headers: { 'Content-Type': 'text/html' } }), 200, 'unexpected_answer'],
    ['a page of the web server', () => new Response('<html>', { status: 502 }), 502, 'unavailable'],
    ['a page with another error', () => new Response('<html>', { status: 413 }), 413, 'unexpected_answer'],
    [
        'broken JSON',
        () => new Response('{', { headers: { 'Content-Type': 'application/json' } }),
        200,
        'unexpected_answer',
    ],
    ['an empty answer', () => new Response(null, { status: 204 }), 204, 'unexpected_answer'],
])('%s is not taken for an answer', async (_name, answer, status, code) => {
    expect(await setup(answer).fail()).toMatchObject({ code, status });
});

test('a redirect is not followed', async () => {
    const redirect = () => {
        const response = Response.error();
        Object.defineProperty(response, 'type', { value: 'opaqueredirect' });
        return response;
    };
    expect(await setup(redirect).fail()).toMatchObject({ code: 'unexpected_answer', status: null });
});

test('an answer of another shape names the fields and never the values', async () => {
    const wrong = { ...context(), user: { ...context().user, email: 4711 } };
    const error = await setup(() => json(wrong)).fail({ path: '/session/context', schema: sessionContext });
    expect(error).toMatchObject({ code: 'unexpected_answer', status: 200, fields: ['user.email'] });
    expect(JSON.stringify(error)).not.toContain('4711');
});

test('the session context leaves out fields it does not know', () => {
    expect(sessionContext.parse({ ...context(), extra: 1 })).toEqual(context());
    expect(() => sessionContext.parse({ ...context(), next: 'elsewhere' })).toThrow(ZodError);
});

test('an answer for another workspace is refused', async () => {
    const answered = (id?: string, status = 200) =>
        setup(() => json({ code: 'not_found' }, status, id === undefined ? {} : { 'X-Workspace-Id': id }));
    await expect(answered(A).call({ workspaceId: A })).resolves.toBeDefined();
    expect(await answered(B).fail({ workspaceId: A })).toMatchObject({ code: 'workspace_mismatch' });
    expect(await answered(B, 404).fail({ workspaceId: A })).toMatchObject({ code: 'workspace_mismatch' });
    expect(await answered().fail({ workspaceId: A })).toMatchObject({ code: 'workspace_mismatch' });
    // A refusal before Laravel looked at the workspace names none, and the session context may answer without one.
    expect(await answered(undefined, 404).fail({ workspaceId: A })).toMatchObject({ code: 'not_found' });
    await expect(answered().call({ workspaceId: A, workspaceAnswer: 'optional' })).resolves.toBeDefined();
});
