import { infiniteQueryOptions, queryOptions, type InfiniteData, type QueryClient } from '@tanstack/react-query';
import type { ApiClient } from '../../../lib/http/client';
import { workspaceKey, workspaceQuery } from '../../../lib/http/queries';
import type { WorkspaceScope } from '../../../lib/http/scope';
import type { LeadSearch } from '../lib/search';
import { received, type LeadPages } from './known-lead';
import { betweenMoves } from './moves';
import { leadList, leadRecord, type LeadList } from './schemas.ts';

/** Keys below the workspace. `all` covers every list and every lead. */
export const leadKeys = {
    all: ['leads'],
    lists: ['leads', 'list'],
    list: (search: LeadSearch) => ['leads', 'list', search],
    record: (id: string) => ['leads', 'record', id],
} as const;

export const leadQuery = (api: ApiClient, scope: WorkspaceScope, id: string) =>
    workspaceQuery(api, scope, leadKeys.record(id), {
        path: `/pipeline/${encodeURIComponent(id)}`,
        schema: leadRecord,
    });

/** The list of this visit that was read last, whatever its filters. */
export function latestList(client: QueryClient, scope: WorkspaceScope) {
    return client
        .getQueryCache()
        .findAll({ queryKey: workspaceKey(scope, ...leadKeys.lists) })
        .map(({ state }) => state)
        .filter(({ data, isInvalidated }) => !isInvalidated && data !== undefined && 'pages' in (data as object))
        .sort((a, b) => b.dataUpdatedAt - a.dataUpdatedAt)
        .map(({ data, dataUpdatedAt }) => ({ pages: (data as InfiniteData<LeadList>).pages, dataUpdatedAt }))[0];
}

/** Whether leads can be added. A list that was just read has said so already. */
export function accessQuery(api: ApiClient, scope: WorkspaceScope, client: QueryClient) {
    const known = latestList(client, scope);
    return queryOptions({
        ...workspaceQuery(api, scope, [...leadKeys.all, 'access'], { path: '/pipeline', schema: leadList }),
        ...(known && { initialData: known.pages.at(-1), initialDataUpdatedAt: known.dataUpdatedAt }),
        select: ({ canWrite }: LeadList) => canWrite,
        // Laravel checks the role at every save.
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
    });
}

/**
 * The pages of one list that are loaded so far, under one key. Loading it again starts from the first page and takes
 * each cursor from the page just read.
 */
export const leadListQuery = (api: ApiClient, scope: WorkspaceScope, search: LeadSearch) =>
    infiniteQueryOptions({
        queryKey: workspaceKey(scope, ...leadKeys.list(search)),
        queryFn: ({ pageParam, signal, client }) =>
            betweenMoves(client, scope, () =>
                api.read(scope, {
                    path: '/pipeline',
                    query: { ...search, cursor: pageParam },
                    schema: leadList,
                    signal,
                }),
            ),
        initialPageParam: null as string | null,
        structuralSharing: (before, now) => received(before as LeadPages | undefined, now as LeadPages),
        getNextPageParam: ({ nextCursor }) => nextCursor,
    });
