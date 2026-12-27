import type { Request } from '@playwright/test';
import { sessionContext, type NextStep, type SessionContext } from '../../src/lib/contracts/session.ts';
import { recorded, WORKSPACE, type Recorded } from '../../test/support/recorded';
import type { FakeApi } from './api';

export const OTHER = '00000000-0000-4000-8000-000000000999';
type Listed = SessionContext['workspaces'][number];

/**
 * An account whose session follows what the browser does: it signs in, enters workspaces and signs out. Its answers are
 * recorded ones with other values, checked with the schema of the client.
 */
export class Account {
    next: NextStep;
    problems: Record<string, 'membership_revoked' | 'workspace_suspended'> = {};
    user: Partial<SessionContext['user']> = {};
    workspaces: Listed[] = [
        { id: WORKSPACE, name: 'Sample Studio', kind: 'creator', experience: 'partner', role: 'owner' },
        { id: OTHER, name: 'Second Studio', kind: 'creator', experience: 'partner', role: 'admin' },
    ];

    constructor(api: FakeApi, next: NextStep = 'app') {
        this.next = next;
        api.on('GET /session/context', (request) => this.#context(request.headers()['x-workspace-id'] ?? null));
        api.on('POST /login', () => this.#step('post-login/success', 'app'));
        api.on('POST /account/authenticator/*', () => this.#step('post-account-authenticator-verify/success', 'app'));
        api.on('POST /logout', () => this.#step('post-logout/success', 'sign_in'));
        api.on('POST /workspace/enter', (request) => this.enter(request));
        api.on('POST /workspace/select', 'post-workspace-select/success');
        // The first page of a workspace. The tests of the shell only need it to load.
        api.on('GET /pipeline', (request) =>
            recorded('get-pipeline/success', request.headers()['x-workspace-id'] ?? WORKSPACE),
        );
    }

    #step(name: string, next: NextStep): Recorded {
        this.next = next;
        return recorded(name);
    }

    #context(id: string | null): Recorded {
        if (this.next === 'sign_in') return recorded('get-session-context/signed-out');
        const answer = recorded('get-session-context/success');
        const settled = !['verify_email', 'authenticator_setup', 'authenticator_check', 'account_closure'].includes(
            this.next,
        );
        const problem =
            !settled || id === null ? null : (this.problems[id] ?? (this.#find(id) ? null : 'membership_revoked'));
        const found = !settled || id === null || problem ? null : this.#find(id);
        const { user } = answer.body as SessionContext;
        const body = sessionContext.parse({
            ...(answer.body as SessionContext),
            user: { ...user, ...this.user },
            next: this.next === 'app' && !found ? 'choose_workspace' : this.next,
            workspace: found ? { ...found, plan: null } : null,
            workspaceProblem: problem,
            workspaces: settled ? this.workspaces : [],
        });
        return { ...answer, headers: withWorkspace(answer, found?.id), body };
    }

    /** What Laravel answers, to be held back or replaced by a test. */
    enter(request: Request): Recorded {
        const { workspace_id: named } = request.postDataJSON() as { workspace_id?: string };
        const id = named ?? (this.workspaces.length === 1 ? this.workspaces[0]?.id : undefined);
        if (!id) return recorded('post-workspace-enter/choose-workspace');
        if (this.problems[id] === 'workspace_suspended') return recorded('post-workspace-enter/workspace-suspended');
        const found = this.problems[id] ? undefined : this.#find(id);
        if (!found) return recorded('post-workspace-enter/membership-revoked');
        const answer = recorded('post-workspace-enter/success');
        return {
            ...answer,
            headers: withWorkspace(answer, id),
            body: { next: this.next, workspace: { ...found, plan: null } },
        };
    }

    #find(id: string) {
        return this.workspaces.find((workspace) => workspace.id === id);
    }
}

function withWorkspace({ headers }: Recorded, id: string | undefined) {
    const { 'x-workspace-id': _old, ...others } = headers;
    return id ? { ...others, 'x-workspace-id': id } : others;
}
