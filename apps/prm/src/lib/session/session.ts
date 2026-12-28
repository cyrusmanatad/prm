import type { QueryClient } from '@tanstack/react-query';
import {
    enteredWorkspace,
    sessionContext,
    sessionStep,
    signedIn,
    type NextStep,
    type SessionContext,
    type Workspace,
} from '../contracts/session.ts';
import { done } from '../contracts/shared.ts';
import { ApiError, clientError } from '../errors/api-error';
import type { ScopeOwner } from '../http/client';
import type { RequestGate } from '../http/request-gate';
import type { AccountScope, Scope, WorkspaceScope } from '../http/scope';
import type { ApiRequest, Send } from '../http/transport';
import { isWorkspaceId } from './address';
import type { Tabs } from './tabs';

export type EndReason = 'signed_out' | 'session_ended' | 'account_suspended' | 'user_changed';

export type WorkspaceProblem =
    'membership_revoked' | 'workspace_suspended' | 'workspace_mismatch' | 'workspace_required';

/** The open workspace. Pass `scope` to the client. */
export type OpenWorkspace = Workspace & {
    scope: WorkspaceScope;
    /**
     * Rises whenever the workspace is opened anew, except when only the role changed. An open form may then stay
     * (`open-forms.ts`), although the generation of the scope rises and all data is read again.
     */
    visit: number;
};

export interface SignedIn extends Pick<SessionContext, 'user' | 'next' | 'workspaces' | 'features' | 'platformAccess'> {
    status: 'signed_in';
    workspace: OpenWorkspace | null;
    /** Why a workspace is not open. */
    problem: WorkspaceProblem | null;
    /** The workspace that `problem` is about. */
    problemWorkspaceId: string | null;
    /** Another workspace that is being opened. Until Laravel has answered, `workspace` is still the old one. */
    entering: string | null;
    /** The workspace that was open last in this tab, to offer it again. It may be out of reach. */
    lastWorkspaceId: string | null;
}

export type SessionState =
    /** Show nothing private: the session is not known yet, or has to be checked again. */
    | { status: 'loading' }
    | { status: 'failed'; error: unknown }
    /** `reason` is null when this tab was never signed in. */
    | { status: 'signed_out'; reason: EndReason | null }
    | SignedIn;

export interface SessionOptions {
    send: Send;
    gate: RequestGate;
    queryClient: QueryClient;
    tabs: Tabs;
    /** The session is over and its data is gone. Leave with a full page load, so that nothing stays in memory. */
    onEnd: (reason: EndReason) => void;
}

const get = <T>(request: Pick<ApiRequest<T>, 'path' | 'schema' | 'workspaceId' | 'workspaceAnswer'>) => ({
    ...request,
    method: 'GET' as const,
});
const post = <T>(path: ApiRequest<T>['path'], schema: ApiRequest<T>['schema'], body?: unknown) => ({
    method: 'POST' as const,
    path,
    schema,
    body,
    workspaceId: null,
});

/**
 * Who is signed in, what comes next and which workspace this tab has open. It lives in memory only. It decides what to
 * show and never what is allowed: Laravel does that for every request.
 *
 * Passwords and codes go straight to these methods. Do not wrap them in `useMutation`, which keeps its input.
 */
export class Session implements ScopeOwner {
    readonly #options: SessionOptions;
    readonly #listeners = new Set<() => void>();
    #state: SessionState = { status: 'loading' };
    #identity = 0;
    #generation = 0;
    #visit = 0;
    #userId: number | null = null;
    #workspace: OpenWorkspace | null = null;
    #entering: string | null = null;
    #ended: EndReason | null = null;
    #reloading: { scope: Scope; done: Promise<void> } | null = null;

    constructor(options: SessionOptions) {
        this.#options = options;
        options.tabs.listen((message) => {
            if (message === 'signed_out') this.#end('signed_out', false);
            else void this.reload();
        });
    }

    readonly getState = (): SessionState => this.#state;

    readonly subscribe = (listener: () => void): (() => void) => {
        this.#listeners.add(listener);
        return () => this.#listeners.delete(listener);
    };

    /** For requests about the account. For workspace data use `workspace.scope`. */
    accountScope(): AccountScope {
        return { workspaceId: null, identity: this.#identity };
    }

    isCurrent(scope: Scope): boolean {
        if (scope.identity !== this.#identity) return false;
        return scope.workspaceId === null || scope.generation === this.#generation;
    }

    /** Loads the session when the app starts, or again after `failed`. `workspaceId`: the workspace to open, if known. */
    async start(workspaceId: string | null = null): Promise<void> {
        this.#publish({ status: 'loading' });
        // Laravel refuses a malformed ID. An unknown one is answered with a problem.
        const named = workspaceId !== null && isWorkspaceId(workspaceId) ? workspaceId : null;
        const id = named ?? this.#workspace?.id ?? null;
        await this.#options.gate.pass(() => this.#load(id));
    }

    /** Asks Laravel again, for example when the window gets the focus. An unchanged answer changes nothing. */
    reload(): Promise<void> {
        // The page is about to be loaded anew. Until then it must not take in the next person.
        if (this.#ended) return Promise.resolve();
        const scope = this.#scope();
        if (this.#reloading && this.isCurrent(this.#reloading.scope)) return this.#reloading.done;
        const done = this.#options.gate
            .pass(() => this.#load(this.#workspace?.id ?? null))
            .finally(() => {
                if (this.#reloading?.done === done) this.#reloading = null;
            });
        this.#reloading = { scope, done };
        return done;
    }

    /** A page that comes back from the browser's page cache may belong to a session that is over. */
    recheck(): Promise<void> {
        if (this.#ended) {
            this.#options.onEnd(this.#ended);
            return Promise.resolve();
        }
        if (this.#state.status === 'signed_in') this.#publish({ status: 'loading' });
        // A reload from before the page was stored may have been cut off or be out of date.
        this.#reloading = null;
        return this.reload();
    }

    signIn(credentials: { email: string; password: string }): Promise<void> {
        return this.#step(async () => {
            await this.#options.send(post('/login', signedIn, credentials));
            this.#forget();
            await this.#load(null, true);
        });
    }

    verifyAuthenticator(code: string): Promise<void> {
        return this.#prove('/account/authenticator/verify', { code });
    }

    recoverWithCode(recoveryCode: string): Promise<void> {
        return this.#prove('/account/authenticator/recover', { recovery_code: recoveryCode });
    }

    /**
     * Opens a workspace in this tab, also as the switch to another one. Ask about unsaved changes before calling it and
     * go to Home afterwards. Without an ID, Laravel opens the only workspace there is, or none.
     *
     * Call it for the first workspace after a sign-in too: only this step credits the sign-in. Read the result from
     * the state, because a step such as the authenticator can come first.
     */
    async enter(workspaceId: string | null = null): Promise<void> {
        this.#setEntering(workspaceId);
        try {
            await this.#enter(workspaceId);
        } finally {
            // A later call may have named another one.
            if (this.#entering === workspaceId) this.#setEntering(null);
        }
    }

    #setEntering(workspaceId: string | null): void {
        this.#entering = workspaceId;
        if (this.#state.status === 'signed_in') this.#publish({ ...this.#state, entering: workspaceId });
    }

    #enter(workspaceId: string | null): Promise<void> {
        return this.#step(async () => {
            const body = workspaceId === null ? {} : { workspace_id: workspaceId };
            const answer = await this.#options.send(post('/workspace/enter', enteredWorkspace, body));
            if (workspaceId !== null && answer.workspace && answer.workspace.id !== workspaceId) {
                throw clientError('unexpected_answer', 'POST', '/workspace/enter');
            }
            this.#closeWorkspace();
            if (answer.workspace) this.#open(answer.workspace);
            if (this.#state.status === 'signed_in') {
                this.#publishSignedIn(this.#state, answer.next, null, workspaceId);
            }
            await this.#load(answer.workspace?.id ?? null);
        });
    }

    /** Sets the workspace of the Vue pages. Only for the moment before one is opened: open Vue tabs move along. */
    selectForVue(scope: WorkspaceScope): Promise<void> {
        return this.#step(async () => {
            if (!this.isCurrent(scope)) throw clientError('workspace_changed', 'POST', '/workspace/select');
            await this.#options.send(post('/workspace/select', done, { org_id: scope.workspaceId }));
        });
    }

    /** Ends the session on the server first. If that fails, the person is still signed in and gets the error. */
    async signOut(): Promise<void> {
        const scope = this.accountScope();
        try {
            await this.#options.gate.inTurn(async () => {
                try {
                    await this.#options.send(post('/logout', sessionStep));
                } catch (error) {
                    if (!(error instanceof ApiError && error.reaction === 'end_session')) throw error;
                }
                this.#end('signed_out');
            });
        } catch (error) {
            if (error instanceof ApiError) await this.handleFailure(error, scope);
            throw error;
        }
    }

    async handleFailure(error: ApiError, scope: Scope): Promise<void> {
        if (!this.isCurrent(scope)) return;
        switch (error.reaction) {
            case 'end_session':
                this.#end(error.code === 'account_suspended' ? 'account_suspended' : 'session_ended');
                return;
            case 'refresh_token':
                // The answer sets a new token cookie. The caller then asks the person to try again (C7).
                await this.reload();
                return;
            case 'leave_workspace':
                if (scope.workspaceId !== null) this.#leaveWorkspace(error.code as WorkspaceProblem);
                void this.reload();
                return;
            case 'reload_session':
                void this.reload();
                return;
            case 'none':
        }
    }

    #prove(path: '/account/authenticator/verify' | '/account/authenticator/recover', body: object): Promise<void> {
        return this.#step(async () => {
            await this.#options.send(post(path, sessionStep, body));
            await this.#load(this.#workspace?.id ?? null, true);
        });
    }

    async #step(run: () => Promise<void>): Promise<void> {
        const { gate, queryClient, tabs } = this.#options;
        const scope = this.accountScope();
        try {
            await gate.alone(run, () => void queryClient.cancelQueries());
        } catch (error) {
            if (error instanceof ApiError) await this.handleFailure(error, scope);
            throw error;
        } finally {
            // Also after a failure: the reads that were cancelled for the step have to run again.
            void queryClient.invalidateQueries();
        }
        tabs.notify('session_changed');
    }

    #scope(): Scope {
        return this.#workspace?.scope ?? this.accountScope();
    }

    /**
     * Never throws. A failure becomes part of the state if nothing is shown yet, or if a step has made what is shown out
     * of date. Otherwise the page stays, with what was typed in it.
     */
    async #load(workspaceId: string | null, outOfDate = false): Promise<void> {
        const scope = this.#scope();
        let context: SessionContext;
        try {
            context = await this.#options.send(
                get({
                    path: '/session/context',
                    schema: sessionContext,
                    workspaceId,
                    workspaceAnswer: 'optional',
                }),
            );
            if (context.workspace && context.workspace.id !== workspaceId) {
                throw clientError('unexpected_answer', 'GET', '/session/context');
            }
        } catch (error) {
            if (!this.isCurrent(scope)) return;
            if (error instanceof ApiError && error.reaction === 'end_session') await this.handleFailure(error, scope);
            else if (outOfDate || this.#state.status === 'loading' || this.#state.status === 'failed')
                this.#publish({ status: 'failed', error });
            return;
        }
        if (this.isCurrent(scope)) this.#apply(context, workspaceId);
    }

    #apply(context: SessionContext, askedFor: string | null): void {
        if (this.#userId !== null && this.#userId !== context.user.id) {
            this.#end('user_changed');
            return;
        }
        this.#userId = context.user.id;

        const { workspace } = context;
        const open = this.#workspace;
        const lastWorkspaceId = open?.id ?? null;
        const place = (of: Workspace) => [of.id, of.kind, of.experience].join();
        if (open && (!workspace || place(open) !== place(workspace))) this.#closeWorkspace();
        else if (open && open.role !== workspace?.role) this.#closeWorkspace({ onlyRole: true });
        if (workspace) this.#open(workspace);
        const problem = context.workspaceProblem && { code: context.workspaceProblem, workspaceId: askedFor };
        this.#publishSignedIn(context, context.next, problem, lastWorkspaceId);
    }

    #publishSignedIn(
        {
            user,
            workspaces,
            features,
            platformAccess,
        }: Pick<SignedIn, 'user' | 'workspaces' | 'features' | 'platformAccess'>,
        next: NextStep,
        problem: { code: WorkspaceProblem; workspaceId: string | null } | null,
        lastWorkspaceId: string | null,
    ): void {
        const workspace = this.#workspace;
        const previous = this.#state.status === 'signed_in' ? this.#state : null;
        this.#publish({
            status: 'signed_in',
            user,
            next,
            workspaces,
            features,
            platformAccess,
            workspace,
            // Kept until another workspace is open, so that the person can read why the last one closed.
            problem: workspace ? null : (problem?.code ?? previous?.problem ?? null),
            problemWorkspaceId: workspace
                ? null
                : problem
                  ? problem.workspaceId
                  : (previous?.problemWorkspaceId ?? null),
            entering: this.#entering,
            lastWorkspaceId: workspace?.id ?? lastWorkspaceId ?? previous?.lastWorkspaceId ?? null,
        });
    }

    /** Keeps the scope of an open workspace. */
    #open(workspace: Workspace): void {
        const scope = this.#workspace?.scope ?? {
            workspaceId: workspace.id,
            identity: this.#identity,
            generation: this.#generation,
        };
        this.#workspace = { ...workspace, scope, visit: this.#visit };
    }

    #leaveWorkspace(problem: WorkspaceProblem): void {
        const workspaceId = this.#workspace?.id ?? null;
        this.#closeWorkspace();
        if (this.#state.status !== 'signed_in') return;
        this.#publishSignedIn(this.#state, 'choose_workspace', { code: problem, workspaceId }, workspaceId);
    }

    /** From here on, answers for the workspace are late. Removing a query also aborts its request. */
    #closeWorkspace({ onlyRole } = { onlyRole: false }): void {
        const { queryClient } = this.#options;
        this.#generation++;
        if (!onlyRole) this.#visit++;
        this.#workspace = null;
        queryClient.removeQueries({ queryKey: ['ws'] });
        const mutations = queryClient.getMutationCache();
        for (const mutation of mutations.getAll()) {
            if (mutation.state.status !== 'pending') mutations.remove(mutation);
        }
    }

    #forget(): void {
        this.#closeWorkspace();
        this.#identity++;
        this.#userId = null;
        this.#options.queryClient.clear();
    }

    #end(reason: EndReason, notify = true): void {
        const wasSignedIn = this.#userId !== null;
        this.#forget();
        if (!wasSignedIn) {
            if (this.#state.status !== 'signed_out') this.#publish({ status: 'signed_out', reason: null });
            return;
        }
        this.#ended = reason;
        this.#publish({ status: 'signed_out', reason });
        if (notify) this.#options.tabs.notify(reason === 'signed_out' ? 'signed_out' : 'session_changed');
        this.#options.onEnd(reason);
    }

    #publish(state: SessionState): void {
        if (JSON.stringify(state) === JSON.stringify(this.#state)) return;
        this.#state = state;
        for (const listener of [...this.#listeners]) listener();
    }
}
