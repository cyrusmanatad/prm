import { infiniteQueryOptions } from '@tanstack/react-query';
import type { ApiClient } from '../../../lib/http/client';
import { workspaceKey, workspaceQuery } from '../../../lib/http/queries';
import type { WorkspaceScope } from '../../../lib/http/scope';
import type { LeadSearch } from '../lib/search';
import { received, type LeadPages } from './known-lead';
import { betweenMoves } from './moves';
import { leadList, leadRecord } from './schemas.ts';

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
