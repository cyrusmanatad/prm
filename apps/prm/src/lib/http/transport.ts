import { ApiError, codeOfStatus, SERVER_CODES, type ErrorCode, type ServerCode } from '../errors/api-error';

const BASE_PATH = '/api/app';
export const REQUEST_TIMEOUT = 20_000;

export type QueryValue = string | number | boolean | null | undefined;

/** What the client needs of a Zod schema: gives the checked value or throws an error with `issues`. */
export interface Schema<T> {
    parse(value: unknown): T;
}

export interface ApiRequest<T> {
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    /** Without `/api/app` and without a query. Encode values from an address with `encodeURIComponent`. */
    path: `/${string}`;
    /** Empty values are left out. */
    query?: Record<string, QueryValue>;
    /** Sent as JSON, or as it is when it is FormData. */
    body?: unknown;
    schema: Schema<T>;
    /** Sent as `X-Workspace-Id`. Null for requests about the account. */
    workspaceId: string | null;
    /** `optional` only for the session context, which answers without a workspace when it cannot be opened. */
    workspaceAnswer?: 'required' | 'optional';
    signal?: AbortSignal | undefined;
    /** Milliseconds. Uploads need more than the default. */
    timeout?: number | undefined;
}

/** Sends one request and gives the checked answer, or fails with an ApiError. It knows nothing about the session. */
export type Send = <T>(request: ApiRequest<T>) => Promise<T>;

export interface TransportOptions {
    origin: string;
    fetch: (request: Request, init: { signal: AbortSignal }) => Promise<Response>;
    /** The current `document.cookie`. */
    cookies: () => string;
}

export function createTransport({ origin, fetch, cookies }: TransportOptions): Send {
    return async <T>(request: ApiRequest<T>): Promise<T> => {
        const { method, path, schema, workspaceId, signal } = request;
        let requestId = `local-${crypto.randomUUID()}`;
        let status: number | null = null;
        const failure = (code: ErrorCode, details: Partial<ConstructorParameters<typeof ApiError>[0]> = {}) =>
            new ApiError({ code, status, requestId, method, route: routeOf(path), ...details });

        const stop = new AbortController();
        const withdraw = () => stop.abort();
        if (signal?.aborted) throw failure('cancelled');
        // Outside the try below, so that a mistake in the call is not taken for a network failure.
        const message = build(origin, cookies(), request, stop.signal);
        signal?.addEventListener('abort', withdraw);
        let timedOut = false;
        const timer = setTimeout(() => {
            timedOut = true;
            stop.abort();
        }, request.timeout ?? REQUEST_TIMEOUT);

        let response: Response;
        let text: string;
        try {
            // The signal is given here too. WebKit forgets the one inside a request when it cleans up its memory, and
            // then neither the time limit nor a cancelled read would end the request.
            response = await fetch(message, { signal: stop.signal });
            status = response.status || null;
            requestId = response.headers.get('X-Request-Id') ?? requestId;
            text = await response.text();
        } catch (cause) {
            // Without a complete answer the status says nothing.
            status = null;
            throw failure(timedOut ? 'timeout' : signal?.aborted ? 'cancelled' : 'network', { cause });
        } finally {
            clearTimeout(timer);
            signal?.removeEventListener('abort', withdraw);
        }

        const body = parseJson(response, text);
        const answered = response.headers.get('X-Workspace-Id');
        // A refusal may come before Laravel looks at the workspace, and then names none.
        const mayOmit = !response.ok || request.workspaceAnswer === 'optional';
        if (workspaceId !== null && answered !== workspaceId && !(answered === null && mayOmit)) {
            throw failure('workspace_mismatch');
        }
        if (!response.ok) throw errorOf(response, body, failure);
        if (body === undefined) throw failure('unexpected_answer');
        try {
            return schema.parse(body);
        } catch (error) {
            throw failure('unexpected_answer', { fields: fieldsOf(error) });
        }
    };
}

function build(origin: string, cookies: string, request: ApiRequest<unknown>, signal: AbortSignal): Request {
    const { method, path, query = {}, body, workspaceId } = request;
    const url = new URL(BASE_PATH + path, origin);
    // An ID such as `../logout` would otherwise reach another address.
    if (url.pathname !== BASE_PATH + path) throw new Error('The path of a request holds a value that is not encoded.');
    for (const [name, value] of Object.entries(query)) {
        if (value === null || value === undefined || value === '') continue;
        // Laravel's `boolean` rule refuses the words true and false in an address.
        url.searchParams.set(name, typeof value === 'boolean' ? String(Number(value)) : String(value));
    }

    const headers = new Headers({ Accept: 'application/json' });
    // Read again for every request, because Laravel replaces the token at sign-in and after an authenticator check.
    const token = xsrfToken(cookies);
    if (token !== null) headers.set('X-XSRF-TOKEN', token);
    if (workspaceId !== null) headers.set('X-Workspace-Id', workspaceId);
    const isForm = body instanceof FormData;
    if (body !== undefined && !isForm) headers.set('Content-Type', 'application/json');

    return new Request(url, {
        method,
        headers,
        signal,
        credentials: 'same-origin',
        cache: 'no-store',
        // The API never redirects. Following one could take a page for an answer.
        redirect: 'manual',
        ...(body === undefined ? {} : { body: isForm ? body : JSON.stringify(body) }),
    });
}

function xsrfToken(cookies: string): string | null {
    const cookie = cookies.split('; ').find((entry) => entry.startsWith('XSRF-TOKEN='));
    if (!cookie) return null;
    try {
        return decodeURIComponent(cookie.slice('XSRF-TOKEN='.length));
    } catch {
        return null;
    }
}

function parseJson(response: Response, text: string): unknown {
    if (!/^application\/(?:[\w.-]+\+)?json\b/i.test(response.headers.get('Content-Type') ?? '')) return undefined;
    try {
        return JSON.parse(text) as unknown;
    } catch {
        return undefined;
    }
}

function errorOf(
    response: Response,
    body: unknown,
    failure: (code: ErrorCode, details?: Partial<ConstructorParameters<typeof ApiError>[0]>) => ApiError,
): ApiError {
    const { status, headers } = response;
    const seconds = headers.get('Retry-After');
    const retryAfter = seconds !== null && /^\d+$/.test(seconds) ? Number(seconds) : null;
    if (typeof body !== 'object' || body === null) {
        // Not from Laravel: the web server in front of it, or something in between.
        return failure([502, 503, 504].includes(status) ? 'unavailable' : 'unexpected_answer', { retryAfter });
    }
    const { code, message, errors } = body as Record<string, unknown>;
    return failure(isServerCode(code) ? code : codeOfStatus(status), {
        message: typeof message === 'string' ? message : undefined,
        fieldErrors: fieldErrorsOf(errors),
        retryAfter,
    });
}

const isServerCode = (code: unknown): code is ServerCode => (SERVER_CODES as readonly unknown[]).includes(code);

function fieldErrorsOf(errors: unknown): Record<string, string[]> {
    if (typeof errors !== 'object' || errors === null) return {};
    return Object.fromEntries(
        Object.entries(errors).flatMap(([field, messages]) => {
            const texts = (Array.isArray(messages) ? messages : [messages]).filter((text) => typeof text === 'string');
            return texts.length ? [[field, texts]] : [];
        }),
    );
}

/** Reads Zod's `issues`. Names only: the values are private. */
function fieldsOf(error: unknown): string[] {
    const issues = typeof error === 'object' && error !== null && 'issues' in error ? error.issues : null;
    if (!Array.isArray(issues)) return [];
    return (issues as { path?: unknown }[]).map(({ path }) => (Array.isArray(path) ? path.map(String).join('.') : ''));
}

/** `/pipeline/0b1c…/stage` becomes `/pipeline/{id}/stage`. */
export function routeOf(path: string): string {
    return path
        .split('/')
        .map((part) => (/^[a-z-]*$/.test(part) ? part : '{id}'))
        .join('/');
}
