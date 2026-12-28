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

type Entries = LeadList['entries'];
const accessKey = [...leadKeys.all, 'access'];

/** The lists of leads that were read for this role, the newest first, whatever their filters. */
const listsOf = (client: QueryClient, scope: WorkspaceScope) =>
    client
        .getQueryCache()
        .findAll({ queryKey: workspaceKey(scope, ...leadKeys.lists) })
        .map(({ state }) => state)
        .filter(({ data }) => data !== undefined && 'pages' in (data as object))
        .map(({ data, ...state }) => ({ ...state, pages: (data as InfiniteData<LeadList>).pages }))
        .sort((a, b) => b.dataUpdatedAt - a.dataUpdatedAt);

/** That of the lead with the latest activity among those that have a value. */
const currencyOf = (entries: Entries) =>
    entries
        .filter(({ value_minor }) => value_minor !== '0')
        .reduce<Entries[number] | undefined>(
            (latest, lead) =>
                latest && Date.parse(latest.last_activity_at) >= Date.parse(lead.last_activity_at) ? latest : lead,
            undefined,
        )?.currency;

/** The currency of the latest lead that was read. For a guess, a list that is marked as old is good enough. */
export function latestCurrency(client: QueryClient, scope: WorkspaceScope): string | undefined {
    const access = client.getQueryState<LeadList>(workspaceKey(scope, ...accessKey));
    return [
        ...listsOf(client, scope),
        ...(access?.data ? [{ dataUpdatedAt: access.dataUpdatedAt, pages: [access.data] }] : []),
    ]
        .sort((a, b) => b.dataUpdatedAt - a.dataUpdatedAt)
        .map(({ pages }) => currencyOf(pages.flatMap(({ entries }) => entries)))
        .find((currency) => currency !== undefined);
}

/** Whether leads can be added. A list that was just read has said so already. */
export function accessQuery(api: ApiClient, scope: WorkspaceScope, client: QueryClient) {
    const known = listsOf(client, scope).find(({ isInvalidated }) => !isInvalidated);
    return queryOptions({
        ...workspaceQuery(api, scope, accessKey, { path: '/pipeline', schema: leadList }),
        ...(known && { initialData: known.pages.at(-1), initialDataUpdatedAt: known.dataUpdatedAt }),
        select: ({ canWrite, entries }: LeadList) => ({ canWrite, currency: currencyOf(entries) }),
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
