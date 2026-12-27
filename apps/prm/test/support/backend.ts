import type { QueryClient } from '@tanstack/react-query';
import { vi } from 'vitest';
import { createQueryClient } from '../../src/app/query-client';
import type { SessionContext, Workspace } from '../../src/lib/contracts/session.ts';
import { createClient, type ApiClient } from '../../src/lib/http/client';
import { RequestGate, type Locks } from '../../src/lib/http/request-gate';
import { createTransport } from '../../src/lib/http/transport';
import { Session, type EndReason, type OpenWorkspace, type SignedIn } from '../../src/lib/session/session';
import { createTabs } from '../../src/lib/session/tabs';

export const ORIGIN = 'https://app.example.test';
export const A = '11111111-1111-4111-8111-111111111111';
export const B = '22222222-2222-4222-8222-222222222222';

export const workspace = (id: string, changes: Partial<Workspace> = {}): Workspace => ({
    id,
    name: id === A ? 'Workspace A' : 'Workspace B',
    kind: 'creator',
    experience: 'partner',
    role: 'owner',
    plan: null,
    ...changes,
});

export const context = (changes: Partial<SessionContext> = {}): SessionContext => ({
    user: { id: 7, name: 'Synthetic Person', email: 'person@example.test', emailVerified: true, appearance: 'purple' },
    next: changes.workspace ? 'app' : 'choose_workspace',
    workspace: null,
    workspaceProblem: null,
    workspaces: [workspace(A), workspace(B)].map(({ plan: _plan, ...listed }) => listed),
    features: { google: false, uploads: false, unscannedUploads: false },
    platformAccess: false,
    ...changes,
});

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json', 'X-Request-Id': 'server-id', ...headers },
    });
}

export const refusal = (code: string, status: number, headers: Record<string, string> = {}) =>
    json({ message: 'Text of the server', code }, status, headers);

type Handler = (request: Request) => Response | Promise<Response>;

/** Answers as Laravel does. Replace a route to test something else. */
export class Backend {
    readonly requests: Request[] = [];
    readonly routes = new Map<string, Handler>();
    cookies = 'XSRF-TOKEN=token-1';

    constructor() {
        this.on('GET /session/context', (request) => {
            const id = request.headers.get('X-Workspace-Id');
            return id === null
                ? json(context())
                : json(context({ workspace: workspace(id) }), 200, { 'X-Workspace-Id': id });
        });
        this.on('POST /workspace/enter', async (request) => {
            const { workspace_id: id = A } = (await request.clone().json()) as { workspace_id?: string };
            return json({ workspace: workspace(id), next: 'app' }, 200, { 'X-Workspace-Id': id });
        });
        this.on('POST /login', () => json({ verified: true, next: 'choose_workspace' }));
        this.on('POST /logout', () => json({ message: 'Signed out', next: 'sign_in' }));
        this.on('POST /workspace/select', () => json({ message: 'Workspace selected' }));
        this.on('GET /pipeline', (request) =>
            this.inWorkspace(request, { from: request.headers.get('X-Workspace-Id') }),
        );
        this.on('POST /pipeline', (request) =>
            this.inWorkspace(request, { from: request.headers.get('X-Workspace-Id') }),
        );
    }

    on(route: string, handler: Handler): void {
        this.routes.set(route, handler);
    }

    inWorkspace(request: Request, body: unknown, status = 200): Response {
        return json(body, status, { 'X-Workspace-Id': request.headers.get('X-Workspace-Id') ?? '' });
    }

    /** Holds the answers of a route back until `release` is called. */
    hold(route: string): { release: () => void; arrived: Promise<void> } {
        const original = this.routes.get(route);
        if (!original) throw new Error(`Unknown route: ${route}`);
        let release = () => {};
        let arrive = () => {};
        const open = new Promise<void>((resolve) => (release = resolve));
        const arrived = new Promise<void>((resolve) => (arrive = resolve));
        this.on(route, async (request) => {
            arrive();
            await open;
            return original(request);
        });
        return { release, arrived };
    }

    sent(route: string): Request[] {
        return this.requests.filter((request) => nameOf(request) === route);
    }

    /** `ignoresAbort` stands for an answer that arrives although the request was cancelled. */
    fetch = (request: Request, ignoresAbort = false): Promise<Response> => {
        this.requests.push(request);
        const handler = this.routes.get(nameOf(request));
        if (!handler) throw new Error(`No handler for ${nameOf(request)}`);
        const answer = Promise.resolve(handler(request));
        if (ignoresAbort) return answer;
        return Promise.race([
            answer,
            new Promise<never>((_resolve, reject) => {
                request.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
            }),
        ]);
    };
}

const nameOf = (request: Request) => `${request.method} ${new URL(request.url).pathname.replace('/api/app', '')}`;

export interface Tab {
    api: ApiClient;
    session: Session;
    queryClient: QueryClient;
    onEnd: ReturnType<typeof vi.fn<(reason: EndReason) => void>>;
    signedIn: () => SignedIn;
    open: () => OpenWorkspace;
    close: () => void;
}

export interface Browser {
    openTab(options?: { ignoresAbort?: boolean }): Tab;
}

let browsers = 0;

/** Tabs of one browser share the backend session, the browser locks and the channel between tabs. */
export function createBrowser(backend: Backend): Browser {
    const name = `test-${++browsers}`;
    const locks: Locks = {
        request: <T>(lock: string, options: Parameters<Locks['request']>[1], run: () => Promise<T>) =>
            navigator.locks.request(`${name}-${lock}`, options, run) as Promise<T>,
    };
    return {
        openTab({ ignoresAbort = false } = {}) {
            const queryClient = createQueryClient();
            const gate = new RequestGate(locks);
            const send = createTransport({
                origin: ORIGIN,
                fetch: (request) => backend.fetch(request, ignoresAbort),
                cookies: () => backend.cookies,
            });
            const channel = new BroadcastChannel(name);
            const onEnd = vi.fn<(reason: EndReason) => void>();
            const session = new Session({ send, gate, queryClient, tabs: createTabs(channel), onEnd });
            const signedIn = () => {
                const state = session.getState();
                if (state.status !== 'signed_in') throw new Error(`The session is ${state.status}.`);
                return state;
            };
            return {
                api: createClient(send, gate, session),
                session,
                queryClient,
                onEnd,
                signedIn,
                open: () => {
                    const { workspace: open } = signedIn();
                    if (!open) throw new Error('No workspace is open.');
                    return open;
                },
                close: () => {
                    channel.close();
                    queryClient.clear();
                },
            };
        },
    };
}

export const anything = { parse: (value: unknown) => value as Record<string, unknown> };
