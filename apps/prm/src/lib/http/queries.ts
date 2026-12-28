import { queryOptions, type QueryClient, type QueryKey } from '@tanstack/react-query';
import type { ApiClient, ReadRequest, ScopeOwner } from './client';
import type { WorkspaceScope } from './scope';

/** Root of all data of one workspace: `['ws', id]`. */
export const workspaceKey = (scope: WorkspaceScope, ...rest: readonly unknown[]) =>
    ['ws', scope.workspaceId, ...rest] as const;

/** Root of data that belongs to the account and not to a workspace: `['user', id]`. */
export const userKey = (userId: number, ...rest: readonly unknown[]) => ['user', userId, ...rest] as const;

/** `staleTime` for queries that need another value than the default of 30 seconds (C5). */
export const FRESHNESS = { reference: 5 * 60_000, entitlements: 0, security: 0 } as const;

/** Options of a workspace query. Key and request use the same scope, so they cannot name different workspaces. */
export function workspaceQuery<T>(
    client: ApiClient,
    scope: WorkspaceScope,
    key: readonly unknown[],
    request: Omit<ReadRequest<T>, 'signal'>,
) {
    return queryOptions({
        queryKey: workspaceKey(scope, ...key),
        queryFn: ({ signal }) => client.read(scope, { ...request, signal }),
    });
}

/**
 * Changes the cached data of the workspace in which a write started. It does nothing when that workspace is no longer
 * the current one, so a late callback cannot bring back removed data. Keys are given without `['ws', id]`.
 */
export function scopedCache(queryClient: QueryClient, owner: Pick<ScopeOwner, 'isCurrent'>, scope: WorkspaceScope) {
    const inScope = (key: QueryKey) => workspaceKey(scope, ...key);
    return {
        get: <T>(key: QueryKey): T | undefined =>
            owner.isCurrent(scope) ? queryClient.getQueryData<T>(inScope(key)) : undefined,
        set: <T>(key: QueryKey, data: T): void => {
            if (owner.isCurrent(scope)) queryClient.setQueryData(inScope(key), data);
        },
        /** Changes every loaded query below the key. They stay as old as they were. */
        change: <T>(key: QueryKey, next: (data: T) => T): void => {
            if (!owner.isCurrent(scope)) return;
            for (const query of queryClient.getQueryCache().findAll({ queryKey: inScope(key) })) {
                const { data, dataUpdatedAt } = query.state;
                if (data !== undefined) query.setData(next(data as T), { updatedAt: dataUpdatedAt, manual: true });
            }
        },
        cancel: async (key: QueryKey): Promise<void> => {
            if (owner.isCurrent(scope)) await queryClient.cancelQueries({ queryKey: inScope(key) });
        },
        invalidate: async (...keys: QueryKey[]): Promise<void> => {
            if (!owner.isCurrent(scope)) return;
            await Promise.all(keys.map((key) => queryClient.invalidateQueries({ queryKey: inScope(key) })));
        },
    };
}
