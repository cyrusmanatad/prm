import { ApiError, clientError } from '../errors/api-error';
import type { RequestGate } from './request-gate';
import type { Scope } from './scope';
import { routeOf, type ApiRequest, type Send } from './transport';

export type ReadRequest<T> = Pick<ApiRequest<T>, 'path' | 'query' | 'schema' | 'signal' | 'timeout'>;

/** Has no `signal`: aborting does not stop the server, so a write that has started is never withdrawn (C7). */
export type WriteRequest<T> = Pick<ApiRequest<T>, 'path' | 'query' | 'body' | 'schema' | 'timeout'> & {
    method: Exclude<ApiRequest<T>['method'], 'GET'>;
};

/** What the client needs to know from the session. */
export interface ScopeOwner {
    isCurrent(scope: Scope): boolean;
    /** Called for every failed request whose scope is current. Awaited before the caller gets the error. */
    handleFailure(error: ApiError, scope: Scope): Promise<void>;
}

/** The way to Laravel for every feature. */
export interface ApiClient {
    /** Fails with `workspace_changed` instead of giving an answer that came too late. */
    read<T>(scope: Scope, request: ReadRequest<T>): Promise<T>;
    /**
     * Never repeated by itself. An answer that comes after a change of workspace is still given, because the server
     * has saved it. Use `scopedCache` in the callbacks: it ignores a scope that is no longer current.
     */
    write<T>(scope: Scope, request: WriteRequest<T>): Promise<T>;
}

export function createClient(send: Send, gate: RequestGate, owner: ScopeOwner): ApiClient {
    async function run<T>(scope: Scope, request: Omit<ApiRequest<T>, 'workspaceId'>): Promise<T> {
        const changed = () => clientError('workspace_changed', request.method, routeOf(request.path));
        let answer: T;
        try {
            answer = await gate.pass(() => {
                // Checked after the wait: a step may have changed the workspace in the meantime.
                if (!owner.isCurrent(scope)) throw changed();
                return send({ ...request, workspaceId: scope.workspaceId });
            });
        } catch (error) {
            if (error instanceof ApiError && owner.isCurrent(scope)) await owner.handleFailure(error, scope);
            throw error;
        }
        if (request.method === 'GET' && !owner.isCurrent(scope)) throw changed();
        return answer;
    }

    return {
        read: (scope, request) => run(scope, { ...request, method: 'GET' }),
        write: (scope, request) => run(scope, request),
    };
}
