import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { clearWithSession } from '../src/app/clear-with-session';
import { currentMessage, showMessage } from '../src/components/messages/messages';
import { recentVisits, rememberVisit } from '../src/components/shell/recent';
import type { Workspace } from '../src/lib/contracts/session.ts';
import { ApiError } from '../src/lib/errors/api-error';
import { scopedCache } from '../src/lib/http/queries';
import {
    A,
    anything,
    B,
    Backend,
    context,
    createBrowser,
    json,
    refusal,
    workspace,
    type Browser,
    type Tab,
} from './support/backend';

let backend: Backend;
let browser: Browser;
const tabs: Tab[] = [];

beforeEach(() => {
    backend = new Backend();
    browser = createBrowser(backend);
});
afterEach(() => tabs.splice(0).forEach((tab) => tab.close()));

function openTab(options?: { ignoresAbort?: boolean }): Tab {
    const tab = browser.openTab(options);
    tabs.push(tab);
    return tab;
}

async function signedInTab(id: string | null = A): Promise<Tab> {
    const tab = openTab();
    await tab.session.start(id);
    return tab;
}

const signedOut = () => refusal('unauthenticated', 401);
const read = { path: '/pipeline', schema: anything } as const;
const create = { method: 'POST', path: '/pipeline', schema: anything, body: {} } as const;
const paths = () => backend.requests.map((request) => `${request.method} ${new URL(request.url).pathname.slice(8)}`);
const codeOf = (promise: Promise<unknown>) =>
    promise.then(
        () => 'done',
        (error: unknown) => (error instanceof ApiError ? error.code : error),
    );

test('a guest is signed out without a reason and without leaving the page', async () => {
    backend.on('GET /session/context', signedOut);
    const tab = openTab();
    expect(tab.session.getState()).toEqual({ status: 'loading' });
    await tab.session.start();
    expect(tab.session.getState()).toEqual({ status: 'signed_out', reason: null });
    expect(tab.onEnd).not.toHaveBeenCalled();
});

test('starting shows the account and opens the workspace that was named', async () => {
    const tab = await signedInTab(A);
    expect(tab.signedIn()).toMatchObject({ next: 'app', user: { id: 7 }, workspace: { id: A }, problem: null });
    expect(tab.open().scope.workspaceId).toBe(A);
    const other = await signedInTab('broken');
    expect(backend.requests.at(-1)?.headers.has('X-Workspace-Id')).toBe(false);
    expect(other.signedIn()).toMatchObject({ next: 'choose_workspace', workspace: null });
});

test('a start that fails can be repeated', async () => {
    backend.on('GET /session/context', () => refusal('unavailable', 503));
    const tab = await signedInTab();
    expect(tab.session.getState()).toMatchObject({ status: 'failed', error: { code: 'unavailable' } });
    backend.on('GET /session/context', () => json(context()));
    await tab.session.start();
    expect(tab.signedIn().next).toBe('choose_workspace');
});

test('signing in loads the account and enters no workspace by itself', async () => {
    const answer = backend.routes.get('GET /session/context');
    backend.on('GET /session/context', signedOut);
    const tab = openTab();
    await tab.session.start();
    if (answer) backend.on('GET /session/context', answer);
    tab.queryClient.setQueryData(['user', 1], 'data of a guest');
    await tab.session.signIn({ email: 'person@example.test', password: 'synthetic' });
    expect(tab.signedIn()).toMatchObject({ next: 'choose_workspace', workspace: null });
    expect(tab.queryClient.getQueryData(['user', 1])).toBeUndefined();
    expect(paths()).toEqual(['GET /session/context', 'POST /login', 'GET /session/context']);
    expect(JSON.stringify([tab.session.getState(), tab.queryClient.getMutationCache().getAll()])).not.toContain(
        'synthetic',
    );
});

test('a refused sign-in keeps the page and gives the field errors', async () => {
    backend.on('GET /session/context', signedOut);
    const tab = openTab();
    await tab.session.start();
    backend.on('POST /login', () => json({ message: 'No', code: 'validation_failed', errors: { email: ['No'] } }, 422));
    await expect(tab.session.signIn({ email: 'a@example.test', password: 'x' })).rejects.toMatchObject({
        fieldErrors: { email: ['No'] },
    });
    expect(tab.session.getState()).toEqual({ status: 'signed_out', reason: null });
});

test('an authenticator check loads the session again and leaves entering to the caller', async () => {
    backend.on('GET /session/context', () => json(context({ next: 'authenticator_check', workspaces: [] })));
    const tab = await signedInTab(null);
    backend.on('POST /account/authenticator/verify', () => json({ message: 'ok', next: 'choose_workspace' }));
    backend.on('POST /account/authenticator/recover', () => json({ message: 'ok', next: 'choose_workspace' }));
    backend.on('GET /session/context', () => json(context()));
    await tab.session.verifyAuthenticator('123456');
    expect(await backend.sent('POST /account/authenticator/verify')[0]?.json()).toEqual({ code: '123456' });
    expect(tab.signedIn().next).toBe('choose_workspace');
    await tab.session.recoverWithCode('synthetic-code');
    expect(await backend.sent('POST /account/authenticator/recover')[0]?.json()).toEqual({
        recovery_code: 'synthetic-code',
    });
    expect(backend.sent('POST /workspace/enter')).toEqual([]);
});

test('a switch lets writes finish, cancels reads and removes the data of the old workspace', async () => {
    const tab = await signedInTab(A);
    const { scope } = tab.open();
    tab.queryClient.setQueryData(['ws', A, 'leads'], ['private']);
    tab.queryClient.setQueryData(['user', 7, 'profile'], 'kept');
    const write = backend.hold('POST /pipeline');
    const slowRead = backend.hold('GET /pipeline');
    const written = tab.api.write(scope, create);
    const reading = codeOf(
        tab.queryClient.fetchQuery({
            queryKey: ['ws', A, 'slow'],
            queryFn: ({ signal }) => tab.api.read(scope, { ...read, signal }),
        }),
    );
    await Promise.all([write.arrived, slowRead.arrived]);

    const switched = tab.session.enter(B);
    expect(await reading).not.toBe('done');
    expect(backend.sent('GET /pipeline')[0]?.signal.aborted).toBe(true);
    expect(backend.sent('POST /pipeline')[0]?.signal.aborted).toBe(false);
    expect(backend.sent('POST /workspace/enter')).toEqual([]);
    write.release();
    await expect(written).resolves.toEqual({ from: A });
    await switched;

    expect(tab.open()).toMatchObject({ id: B, scope: { workspaceId: B } });
    expect(tab.session.isCurrent(scope)).toBe(false);
    expect(tab.queryClient.getQueriesData({ queryKey: ['ws'] })).toEqual([]);
    expect(tab.queryClient.getQueryData(['user', 7, 'profile'])).toBe('kept');
    expect(backend.requests.at(-1)?.headers.get('X-Workspace-Id')).toBe(B);
});

test('a refused switch stays in the workspace and loads the cancelled reads again', async () => {
    const tab = await signedInTab(A);
    const { scope } = tab.open();
    tab.queryClient.setQueryData(['ws', A, 'leads'], ['kept']);
    backend.on('POST /workspace/enter', () => refusal('membership_revoked', 403));
    expect(await codeOf(tab.session.enter(B))).toBe('membership_revoked');
    expect(tab.session.isCurrent(scope)).toBe(true);
    expect(tab.open().id).toBe(A);
    expect(tab.queryClient.getQueryState(['ws', A, 'leads'])).toMatchObject({ data: ['kept'], isInvalidated: true });
});

test('a switch counts even if the session cannot be loaded afterwards', async () => {
    const tab = await signedInTab(A);
    backend.on('GET /session/context', () => refusal('unavailable', 503));
    await tab.session.enter(B);
    expect(tab.signedIn()).toMatchObject({ next: 'app', workspace: { id: B } });
});

test('entering can lead to the authenticator first', async () => {
    const tab = await signedInTab(null);
    backend.on('POST /workspace/enter', () => json({ workspace: null, next: 'authenticator_setup' }));
    backend.on('GET /session/context', () => json(context({ next: 'authenticator_setup', workspaces: [] })));
    await tab.session.enter(B);
    expect(tab.signedIn()).toMatchObject({ next: 'authenticator_setup', workspace: null, lastWorkspaceId: B });
});

test('session-changing steps never overlap', async () => {
    const tab = await signedInTab(A);
    let running = 0;
    let most = 0;
    const enter = backend.routes.get('POST /workspace/enter');
    backend.on('POST /workspace/enter', async (request) => {
        most = Math.max(most, ++running);
        await new Promise((resolve) => setTimeout(resolve, 10));
        running--;
        return enter?.(request) ?? json({});
    });
    const other = await signedInTab(A);
    await Promise.all([tab.session.enter(B), tab.session.enter(A), other.session.enter(B)]);
    expect(most).toBe(1);
    expect([tab.open().id, other.open().id]).toEqual([A, B]);
});

test('requests of other tabs wait for a step and their workspace stays', async () => {
    const tab = await signedInTab(A);
    const other = await signedInTab(A);
    const held = backend.hold('POST /workspace/enter');
    const switched = tab.session.enter(B);
    await held.arrived;
    const reading = other.api.read(other.open().scope, read);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(backend.sent('GET /pipeline')).toEqual([]);
    held.release();
    await switched;
    await expect(reading).resolves.toEqual({ from: A });
    expect(other.open().id).toBe(A);
});

test('signing out clears this tab and the others', async () => {
    const tab = await signedInTab(A);
    const other = await signedInTab(B);
    for (const { queryClient } of [tab, other]) queryClient.setQueryData(['ws', A, 'leads'], ['private']);
    const { scope } = tab.open();
    await tab.session.signOut();
    await vi.waitFor(() => expect(other.onEnd).toHaveBeenCalled());
    for (const { session, queryClient, onEnd } of [tab, other]) {
        expect(session.getState()).toEqual({ status: 'signed_out', reason: 'signed_out' });
        expect(queryClient.getQueryCache().getAll()).toEqual([]);
        expect(onEnd.mock.calls).toEqual([['signed_out']]);
    }
    expect(await codeOf(tab.api.read(scope, read))).toBe('workspace_changed');
});

test('signing out does not wait for a slow write', async () => {
    const tab = await signedInTab(A);
    const slow = backend.hold('POST /pipeline');
    void codeOf(tab.api.write(tab.open().scope, create));
    await slow.arrived;
    await tab.session.signOut();
    expect(tab.onEnd).toHaveBeenCalledWith('signed_out');
    slow.release();
});

test('a failed sign-out is reported, and an ended session counts as signed out', async () => {
    const tab = await signedInTab(A);
    backend.on('POST /logout', () => refusal('unavailable', 503));
    expect(await codeOf(tab.session.signOut())).toBe('unavailable');
    expect(tab.open().id).toBe(A);
    backend.on('POST /logout', signedOut);
    await tab.session.signOut();
    expect(tab.onEnd.mock.calls).toEqual([['signed_out']]);
});

test.each([
    ['unauthenticated', 401, 'session_ended'],
    ['account_suspended', 403, 'account_suspended'],
])('%s ends the session in every tab', async (code, status, reason) => {
    const tab = await signedInTab(A);
    const other = await signedInTab(A);
    tab.queryClient.setQueryData(['ws', A, 'leads'], ['private']);
    backend.on('GET /pipeline', () => refusal(code, status));
    backend.on('GET /session/context', signedOut);
    expect(await codeOf(tab.api.read(tab.open().scope, read))).toBe(code);
    expect(tab.session.getState()).toEqual({ status: 'signed_out', reason });
    expect(tab.queryClient.getQueryCache().getAll()).toEqual([]);
    expect(tab.onEnd.mock.calls).toEqual([[reason]]);
    await vi.waitFor(() => expect(other.onEnd.mock.calls).toEqual([['session_ended']]));
});

test('a late 401 from before the sign-in does not end the new session', async () => {
    const answer = backend.routes.get('GET /session/context');
    backend.on('GET /session/context', signedOut);
    const tab = openTab();
    await tab.session.start();
    const guest = tab.session.accountScope();
    if (answer) backend.on('GET /session/context', answer);
    await tab.session.signIn({ email: 'person@example.test', password: 'synthetic' });
    const late = new ApiError({ code: 'unauthenticated', status: 401, method: 'GET', requestId: 'x', route: '/' });
    await tab.session.handleFailure(late, guest);
    expect(tab.signedIn().user.id).toBe(7);
});

test.each(['membership_revoked', 'workspace_suspended', 'workspace_mismatch', 'workspace_required'])(
    '%s closes the workspace and keeps the account',
    async (code) => {
        const tab = await signedInTab(A);
        tab.queryClient.setQueryData(['ws', A, 'leads'], ['private']);
        backend.on('GET /pipeline', () => refusal(code, code.startsWith('workspace_') ? 422 : 403));
        expect(await codeOf(tab.api.read(tab.open().scope, read))).toBe(code);
        const closed = {
            next: 'choose_workspace',
            workspace: null,
            problem: code,
            problemWorkspaceId: A,
            lastWorkspaceId: A,
        };
        expect(tab.signedIn()).toMatchObject(closed);
        expect(tab.queryClient.getQueryCache().getAll()).toEqual([]);
        // The reason stays when the session is loaded again without a workspace.
        await tab.session.reload();
        expect(tab.signedIn()).toMatchObject(closed);
        expect(tab.onEnd).not.toHaveBeenCalled();
        await tab.session.enter(B);
        expect(tab.signedIn()).toMatchObject({ problem: null, problemWorkspaceId: null });
    },
);

test('an answer of another workspace closes the workspace', async () => {
    const tab = await signedInTab(A);
    backend.on('GET /pipeline', () => json({}, 200, { 'X-Workspace-Id': B }));
    expect(await codeOf(tab.api.read(tab.open().scope, read))).toBe('workspace_mismatch');
    expect(tab.signedIn()).toMatchObject({ workspace: null, problem: 'workspace_mismatch' });
});

test('a workspace lost while the tab was idle is noticed at the next reload', async () => {
    const tab = await signedInTab(A);
    tab.queryClient.setQueryData(['ws', A, 'leads'], ['private']);
    backend.on('GET /session/context', () => json(context({ workspaceProblem: 'membership_revoked' })));
    await tab.session.reload();
    expect(tab.signedIn()).toMatchObject({ workspace: null, problem: 'membership_revoked', lastWorkspaceId: A });
    expect(tab.queryClient.getQueryCache().getAll()).toEqual([]);
});

test('a workspace that is refused at the start is named with its problem', async () => {
    backend.on('GET /session/context', () => json(context({ workspaceProblem: 'membership_revoked' })));
    const tab = await signedInTab(B);
    const refused = { workspace: null, problem: 'membership_revoked', problemWorkspaceId: B, lastWorkspaceId: null };
    expect(tab.signedIn()).toMatchObject(refused);
    // Asked again without a workspace, Laravel names no problem. The one we know stays.
    backend.on('GET /session/context', () => json(context()));
    await tab.session.reload();
    expect(tab.signedIn()).toMatchObject(refused);
});

test('forbidden reloads the session, and only another role removes the data', async () => {
    const tab = await signedInTab(A);
    const { scope } = tab.open();
    tab.queryClient.setQueryData(['ws', A, 'leads'], ['private']);
    backend.on('POST /pipeline', () => refusal('forbidden', 403));
    const listener = vi.fn();
    tab.session.subscribe(listener);

    expect(await codeOf(tab.api.write(scope, create))).toBe('forbidden');
    await tab.session.reload();
    expect(tab.session.isCurrent(scope)).toBe(true);
    expect(tab.queryClient.getQueryData(['ws', A, 'leads'])).toEqual(['private']);
    expect(listener).not.toHaveBeenCalled();

    backend.on('GET /session/context', () =>
        json(context({ workspace: workspace(A, { role: 'viewer' }) }), 200, { 'X-Workspace-Id': A }),
    );
    expect(await codeOf(tab.api.write(scope, create))).toBe('forbidden');
    await tab.session.reload();
    expect(tab.open().role).toBe('viewer');
    expect(tab.session.isCurrent(scope)).toBe(false);
    expect(tab.queryClient.getQueryCache().getAll()).toEqual([]);
});

/** Laravel answers with these values from now on. */
const answersAs = (changes: Partial<Workspace>) =>
    backend.on('GET /session/context', () =>
        json(context({ workspace: workspace(A, changes) }), 200, { 'X-Workspace-Id': A }),
    );

test('another role, up or down, opens the workspace anew within the same visit', async () => {
    const tab = await signedInTab(A);
    const { visit } = tab.open();
    for (const role of ['viewer', 'manager', 'viewer'] as const) {
        const { scope } = tab.open();
        tab.queryClient.setQueryData(['ws', A, 'leads'], ['private']);
        answersAs({ role });
        await tab.session.reload();
        expect(tab.open()).toMatchObject({ role, visit });
        expect(tab.session.isCurrent(scope)).toBe(false);
        expect(tab.queryClient.getQueryCache().getAll()).toEqual([]);
    }
});

test('any change besides the role is another visit', async () => {
    const tab = await signedInTab(A);
    const seen = [tab.open().visit];
    const expectAnother = () => {
        expect(seen).not.toContain(tab.open().visit);
        seen.push(tab.open().visit);
    };
    answersAs({ role: 'viewer', experience: 'professional' });
    await tab.session.reload();
    expectAnother();
    answersAs({ role: 'member', kind: 'brand' });
    await tab.session.reload();
    expectAnother();
    backend.on('GET /session/context', () => json(context({ workspaceProblem: 'membership_revoked' })));
    await tab.session.reload();
    expect(tab.signedIn().workspace).toBeNull();
    answersAs({ role: 'member', kind: 'brand' });
    await tab.session.enter(A);
    expectAnother();
    await tab.session.enter(A);
    expectAnother();
});

test('answers from before a change of the role come too late', async () => {
    const tab = openTab({ ignoresAbort: true });
    await tab.session.start(A);
    const { scope } = tab.open();
    const slowRead = backend.hold('GET /pipeline');
    const slowWrite = backend.hold('POST /pipeline');
    const queryKey = ['ws', A, 'leads'];
    const reading = codeOf(tab.queryClient.fetchQuery({ queryKey, queryFn: () => tab.api.read(scope, read) }));
    const direct = codeOf(tab.api.read(scope, read));
    const cache = scopedCache(tab.queryClient, tab.session, scope);
    const writing = tab.api.write(scope, create).then(() => cache.set(['leads'], ['old']));
    await Promise.all([slowRead.arrived, slowWrite.arrived]);

    answersAs({ role: 'viewer' });
    await tab.session.reload();
    tab.queryClient.setQueryData(queryKey, ['new']);
    slowRead.release();
    slowWrite.release();
    expect(await direct).toBe('workspace_changed');
    expect(await reading).not.toBe('done');
    await writing;
    expect(tab.queryClient.getQueryData(queryKey)).toEqual(['new']);
    expect(await codeOf(tab.api.write(scope, create))).toBe('workspace_changed');
});

test.each([
    ['email_unverified', 'verify_email'],
    ['owner_mfa_required', 'authenticator_check'],
    ['account_closing', 'account_closure'],
] as const)('%s leads to its step and shows no workspace', async (code, next) => {
    const tab = await signedInTab(A);
    tab.queryClient.setQueryData(['ws', A, 'leads'], ['private']);
    backend.on('GET /pipeline', () => refusal(code, 403));
    backend.on('GET /session/context', () => json(context({ next, workspaces: [] })));
    expect(await codeOf(tab.api.read(tab.open().scope, read))).toBe(code);
    await tab.session.reload();
    expect(tab.signedIn()).toMatchObject({ next, workspace: null, lastWorkspaceId: A });
    expect(tab.queryClient.getQueryCache().getAll()).toEqual([]);
});

test('another account in the same browser ends this session', async () => {
    const tab = await signedInTab(A);
    backend.on('GET /session/context', () => json(context({ user: { ...context().user, id: 8 } })));
    await tab.session.reload();
    expect(tab.session.getState()).toEqual({ status: 'signed_out', reason: 'user_changed' });
    expect(tab.onEnd.mock.calls).toEqual([['user_changed']]);
});

test('a reload without a connection changes nothing', async () => {
    const tab = await signedInTab(A);
    const before = tab.session.getState();
    backend.on('GET /session/context', () => Promise.reject(new TypeError('Failed to fetch')));
    await tab.session.reload();
    expect(tab.session.getState()).toBe(before);
});

test('a page from the page cache shows nothing private until the session is checked', async () => {
    const tab = await signedInTab(A);
    const { scope } = tab.open();
    const checked = tab.session.recheck();
    expect(tab.session.getState()).toEqual({ status: 'loading' });
    await checked;
    expect(tab.open().scope).toEqual(scope);
    backend.on('GET /session/context', signedOut);
    await tab.session.recheck();
    expect(tab.onEnd.mock.calls).toEqual([['session_ended']]);
});

test('the workspace of the Vue pages is set only on request', async () => {
    const tab = await signedInTab(A);
    await tab.session.enter(B);
    expect(backend.sent('POST /workspace/select')).toEqual([]);
    await tab.session.selectForVue(tab.open().scope);
    expect(await backend.sent('POST /workspace/select')[0]?.json()).toEqual({ org_id: B });
});

test('signing in elsewhere continues a signed-out tab', async () => {
    const answer = backend.routes.get('GET /session/context');
    backend.on('GET /session/context', signedOut);
    const [tab, other] = [openTab(), openTab()];
    await Promise.all([tab.session.start(), other.session.start()]);
    if (answer) backend.on('GET /session/context', answer);
    await tab.session.signIn({ email: 'person@example.test', password: 'synthetic' });
    await vi.waitFor(() => expect(other.signedIn().user.id).toBe(7));
});

test('a reload that fails leaves a guest at the form', async () => {
    backend.on('GET /session/context', signedOut);
    const tab = openTab();
    await tab.session.start();
    for (const answer of [
        () => Promise.reject(new TypeError('Failed to fetch')),
        () => refusal('unavailable', 503),
        () => refusal('rate_limited', 429, { 'Retry-After': '60' }),
    ]) {
        backend.on('GET /session/context', answer);
        await tab.session.reload();
        expect(tab.session.getState()).toEqual({ status: 'signed_out', reason: null });
    }
});

test('a session that cannot be loaded after a step of signing in says so', async () => {
    const loaded = backend.routes.get('GET /session/context');
    backend.on('GET /session/context', signedOut);
    const tab = openTab();
    await tab.session.start();
    backend.on('GET /session/context', () => refusal('unavailable', 503));
    await tab.session.signIn({ email: 'person@example.test', password: 'synthetic' });
    expect(tab.session.getState()).toMatchObject({ status: 'failed', error: { code: 'unavailable' } });

    backend.on('GET /session/context', () => json(context({ next: 'authenticator_check' })));
    await tab.session.start();
    backend.on('POST /account/authenticator/verify', () => json({ message: 'Verified', next: 'app' }));
    backend.on('GET /session/context', () => refusal('unavailable', 503));
    await tab.session.verifyAuthenticator('123456');
    expect(tab.session.getState()).toMatchObject({ status: 'failed' });
    if (loaded) backend.on('GET /session/context', loaded);
    await tab.session.start();
    expect(tab.signedIn().user.id).toBe(7);
});

test('a tab whose session ended takes in nobody else, and leaves again when it is restored', async () => {
    const tab = await signedInTab(A);
    await tab.session.signOut();
    const over = { status: 'signed_out', reason: 'signed_out' };
    backend.on('GET /session/context', () => json(context({ user: { ...context().user, id: 8 } })));
    await tab.session.reload();
    expect(tab.session.getState()).toEqual(over);
    expect(tab.onEnd).toHaveBeenCalledTimes(1);
    await tab.session.recheck();
    expect(tab.session.getState()).toEqual(over);
    expect(tab.onEnd.mock.calls).toEqual([['signed_out'], ['signed_out']]);
});

test('the state names the workspace that is being opened instead', async () => {
    const tab = await signedInTab(A);
    const { release, arrived } = backend.hold('POST /workspace/enter');
    const entered = tab.session.enter(B);
    await arrived;
    expect(tab.signedIn()).toMatchObject({ entering: B, workspace: { id: A } });
    release();
    await entered;
    expect(tab.signedIn()).toMatchObject({ entering: null, workspace: { id: B } });
    backend.on('POST /workspace/enter', () => refusal('unavailable', 503));
    await tab.session.enter(A).catch(() => null);
    expect(tab.signedIn()).toMatchObject({ entering: null, workspace: { id: B } });
});

test('recent pages and the message go with their session and with their workspace', async () => {
    const tab = await signedInTab(A);
    clearWithSession(tab.session);
    const fill = () => {
        rememberVisit(A, { path: '/1', href: '/1', search: {}, label: 'Aster' });
        showMessage({ kind: 'done', title: 'Aster was saved.' }, { stays: true });
    };
    const kept = () => [recentVisits(A, '').length, currentMessage()?.title];
    fill();
    await tab.session.reload();
    await tab.session.recheck();
    expect(kept()).toEqual([1, 'Aster was saved.']);
    await tab.session.enter(B);
    expect(kept()).toEqual([0, undefined]);
    fill();
    backend.on('GET /session/context', () => json(context()));
    await tab.session.reload();
    expect(kept()).toEqual([0, undefined]);
    fill();
    await tab.session.signOut();
    expect(kept()).toEqual([0, undefined]);
});
