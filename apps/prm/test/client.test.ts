import { afterEach, expect, test } from 'vitest';
import { ApiError } from '../src/lib/errors/api-error';
import { scopedCache, workspaceKey, workspaceQuery } from '../src/lib/http/queries';
import { A, anything, B, Backend, createBrowser, json, refusal, type Tab } from './support/backend';

const tabs: Tab[] = [];
afterEach(() => tabs.splice(0).forEach((tab) => tab.close()));

async function openIn(workspaceId: string, backend = new Backend(), options = {}) {
    const tab = createBrowser(backend).openTab(options);
    tabs.push(tab);
    await tab.session.start(workspaceId);
    return { backend, tab, scope: tab.open().scope };
}

const read = { path: '/pipeline', schema: anything } as const;
const create = { method: 'POST', path: '/pipeline', schema: anything, body: { brand_name: 'Acme' } } as const;
const codeOf = (promise: Promise<unknown>) =>
    promise.then(
        () => 'an answer',
        (error: unknown) => (error instanceof ApiError ? error.code : error),
    );

test('every request names the workspace of its scope', async () => {
    const { backend, tab, scope } = await openIn(A);
    await tab.api.read(scope, read);
    await tab.api.write(scope, create);
    await tab.api.read(tab.session.accountScope(), { path: '/session/context', schema: anything });
    expect(backend.requests.slice(1).map((request) => request.headers.get('X-Workspace-Id'))).toEqual([A, A, null]);
});

test('a request that waited for a switch is not sent to either workspace', async () => {
    const { backend, tab, scope } = await openIn(A);
    const held = backend.hold('POST /workspace/enter');
    const switched = tab.session.enter(B);
    await held.arrived;
    const waiting = [codeOf(tab.api.write(scope, create)), codeOf(tab.api.read(scope, read))];
    held.release();
    await switched;
    expect(await Promise.all(waiting)).toEqual(['workspace_changed', 'workspace_changed']);
    expect(backend.sent('POST /pipeline')).toEqual([]);
    expect(backend.sent('GET /pipeline')).toEqual([]);
});

test('a late answer is neither given nor stored, also after going back to the same workspace', async () => {
    const { backend, tab, scope } = await openIn(A, new Backend(), { ignoresAbort: true });
    // The workspace is lost during the read, so nothing waits for it, and it cannot be cancelled.
    const held = backend.hold('GET /pipeline');
    const { queryClient, api, session } = tab;
    const direct = codeOf(api.read(scope, read));
    const cached = codeOf(queryClient.fetchQuery(workspaceQuery(api, scope, ['leads'], read)));
    await held.arrived;
    backend.on('GET /pipeline/x', () => refusal('membership_revoked', 403));
    await codeOf(api.read(scope, { ...read, path: '/pipeline/x' }));
    expect(tab.signedIn()).toMatchObject({ workspace: null, problem: 'membership_revoked' });
    held.release();
    expect(await direct).toBe('workspace_changed');
    expect(await cached).not.toBe('an answer');

    await session.enter(A);
    expect(queryClient.getQueryData(workspaceKey(tab.open().scope, 'leads'))).toBeUndefined();
    expect(session.isCurrent(scope)).toBe(false);
    expect(await codeOf(api.read(scope, read))).toBe('workspace_changed');
    expect(await codeOf(api.read(tab.open().scope, read))).toBe('an answer');
});

test('a write that ends after the workspace was lost reports its result and leaves the cache alone', async () => {
    const { backend, tab, scope } = await openIn(A);
    const held = backend.hold('POST /pipeline');
    const written = tab.api.write(scope, create);
    await held.arrived;
    backend.on('GET /pipeline', () => refusal('workspace_suspended', 403));
    await codeOf(tab.api.read(scope, read));
    held.release();
    await expect(written).resolves.toEqual({ from: A });

    const cache = scopedCache(tab.queryClient, tab.session, scope);
    cache.set(['leads'], ['private']);
    await cache.invalidate(['leads']);
    expect(cache.get(['leads'])).toBeUndefined();
    expect(tab.queryClient.getQueryCache().getAll()).toEqual([]);
});

test('the cache of the current workspace is changed under its own key', async () => {
    const { tab, scope } = await openIn(A);
    const cache = scopedCache(tab.queryClient, tab.session, scope);
    cache.set(['leads', 'list'], [1]);
    expect(tab.queryClient.getQueryData(['ws', A, 'leads', 'list'])).toEqual([1]);
    expect(cache.get(['leads', 'list'])).toEqual([1]);
    await cache.invalidate(['leads']);
    expect(tab.queryClient.getQueryState(['ws', A, 'leads', 'list'])?.isInvalidated).toBe(true);
});

test('a query stores its answer under the workspace that it asked', async () => {
    const { tab, scope } = await openIn(A);
    const query = workspaceQuery(tab.api, scope, ['leads', { due: true }], { ...read, query: { due: true } });
    expect(query.queryKey).toEqual(['ws', A, 'leads', { due: true }]);
    await tab.queryClient.ensureQueryData(query);
    expect(tab.queryClient.getQueryData(['ws', A, 'leads', { due: true }])).toEqual({ from: A });
});

test('an expired token is replaced once, and the write is not repeated', async () => {
    const { backend, tab, scope } = await openIn(A);
    backend.on('POST /pipeline', () => refusal('csrf_expired', 419));
    const context = backend.routes.get('GET /session/context');
    backend.on('GET /session/context', (request) => {
        backend.cookies = 'XSRF-TOKEN=token-2';
        return context?.(request) ?? json({});
    });
    const loads = backend.sent('GET /session/context').length;
    expect(await Promise.all([codeOf(tab.api.write(scope, create)), codeOf(tab.api.write(scope, create))])).toEqual([
        'csrf_expired',
        'csrf_expired',
    ]);
    expect(backend.sent('POST /pipeline')).toHaveLength(2);
    expect(backend.sent('GET /session/context')).toHaveLength(loads + 1);

    // The new cookie is in place when the caller gets the error, so trying again works.
    backend.on('POST /pipeline', (request) => backend.inWorkspace(request, {}));
    await tab.api.write(scope, create);
    expect(backend.sent('POST /pipeline').at(-1)?.headers.get('X-XSRF-TOKEN')).toBe('token-2');
});
