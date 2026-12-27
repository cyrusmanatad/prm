import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useServices, useWorkspace } from '../../../lib/session/context';
import { uniqueLeads, withLead } from '../api/known-lead';
import { moved, useMoves } from '../api/moves';
import { leadListQuery } from '../api/queries';
import type { LeadList } from '../api/schemas';
import type { LeadSearch } from '../lib/search';
import { firstNewLead, isRefusedCursor } from './model';

/** What "Show more" brought. */
export interface Arrival {
    /** The first lead that was not shown before. Null if there is none. */
    firstNew: string | null;
    /** There is no further page. */
    isEnd: boolean;
}

const hasNext = (data: { pages: Pick<LeadList, 'nextCursor'>[] } | undefined) =>
    Boolean(data?.pages.at(-1)?.nextCursor);

/** The list for the filters and the order in the address. */
export function useLeadList(search: LeadSearch) {
    const { api } = useServices();
    const { scope } = useWorkspace();
    const query = useInfiniteQuery({
        ...leadListQuery(api, scope, search),
        // Only to keep the frame of the page in place. Rows of other filters are never shown as the answer.
        placeholderData: keepPreviousData,
    });
    const { data: read, isPlaceholderData, isRefetching, fetchStatus } = query;
    const moves = useMoves();
    const data = useMemo(() => read && moves.reduce((list, move) => withLead(list, moved(move)), read), [read, moves]);
    const leads = useMemo(() => uniqueLeads(data?.pages ?? []), [data]);

    // Rows that stay for a moment keep their own time: the query of the new list has none yet.
    const [readAt, setReadAt] = useState(query.dataUpdatedAt);
    if (!isPlaceholderData && query.dataUpdatedAt !== readAt) setReadAt(query.dataUpdatedAt);

    /** The list for which more is being loaded. */
    const [adding, setAdding] = useState<LeadSearch | null>(null);
    const current = useRef<LeadSearch | null>(null);
    useEffect(() => {
        current.current = search;
        return () => {
            current.current = null;
        };
    }, [search]);

    /** Loads the next page. Null if it failed or if the person went on to another list. */
    async function showMore(): Promise<Arrival | null> {
        const isLeft = () => current.current !== search;
        const shown = leads.map(({ id }) => id);
        const loaded = read?.pages.length ?? 0;
        setAdding(search);
        try {
            // Its cursors are newer. Loading the next page now would stop it.
            let result = isRefetching ? await query.refetch({ cancelRefetch: false }) : null;
            if (isLeft()) return null;
            if (!result || result.isError || hasNext(result.data)) {
                result = await query.fetchNextPage();
                if (!isLeft() && isRefusedCursor(result.error)) {
                    // The same pages again from the first one, which gives a cursor that is valid now.
                    result = await query.refetch();
                    if (!isLeft() && !result.isError && hasNext(result.data)) result = await query.fetchNextPage();
                }
            }
            // A move that ended meanwhile started the list anew, without the page that was asked for.
            while (!isLeft() && !result.isError && hasNext(result.data) && result.data!.pages.length <= loaded) {
                result = await query.fetchNextPage();
            }
            if (isLeft() || result.isError || !result.data) return null;
            return { firstNew: firstNewLead(shown, uniqueLeads(result.data.pages)), isEnd: !hasNext(result.data) };
        } finally {
            setAdding((list) => (list === search ? null : list));
        }
    }

    const isAdding = adding === search;
    return {
        /** What Laravel says about the whole list, from the page read last. It can belong to the filters before. */
        latest: data?.pages.at(-1) ?? null,
        leads,
        /** A lead is on its way to another stage. */
        isSaving: moves.length > 0,
        /** When the shown rows were read. */
        readAt,
        /** There are no rows for these filters yet. */
        isLoading: query.isPending || isPlaceholderData,
        isRefreshing: isRefetching && !isPlaceholderData && !isAdding,
        isOffline: fetchStatus === 'paused',
        /** Null while rows are shown that only did not refresh. */
        failure: data ? null : query.error,
        // While it runs, the error can still be that of a next page.
        refreshFailure: !isAdding && !isRefetching && query.isRefetchError ? query.error : null,
        moreFailure: !isAdding && query.isFetchNextPageError ? query.error : null,
        hasMore: query.hasNextPage && !isPlaceholderData,
        isAdding,
        showMore,
        retry: () => query.refetch(),
    };
}

export type LeadListState = ReturnType<typeof useLeadList>;
