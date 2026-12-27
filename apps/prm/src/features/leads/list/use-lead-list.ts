import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useServices, useWorkspace } from '../../../lib/session/context';
import { leadListQuery } from '../api/queries';
import type { LeadSearch } from '../lib/search';
import { firstNewLead, isRefusedCursor, uniqueLeads } from './model';

/** The list for the filters and the order in the address. */
export function useLeadList(search: LeadSearch) {
    const { api } = useServices();
    const { scope } = useWorkspace();
    const query = useInfiniteQuery({
        ...leadListQuery(api, scope, search),
        // Only to keep the frame of the page in place. Rows of other filters are never shown as the answer.
        placeholderData: keepPreviousData,
    });
    const { data, isPlaceholderData, isRefetching, fetchStatus } = query;

    /** The list for which more is being loaded. */
    const [adding, setAdding] = useState<LeadSearch | null>(null);
    const current = useRef<LeadSearch | null>(null);
    useEffect(() => {
        current.current = search;
        return () => {
            current.current = null;
        };
    }, [search]);

    /** Loads the next page and gives the first lead that is new, or null. */
    async function showMore(): Promise<string | null> {
        const isLeft = () => current.current !== search;
        setAdding(search);
        try {
            // Its cursors are newer. Loading the next page now would stop it.
            if (isRefetching) await query.refetch({ cancelRefetch: false });
            if (isLeft()) return null;
            let result = await query.fetchNextPage();
            if (!isLeft() && isRefusedCursor(result.error)) {
                // The same pages again from the first one, which gives a cursor that is valid now.
                const again = await query.refetch();
                if (isLeft() || again.isError || !again.data?.pages.at(-1)?.nextCursor) return null;
                result = await query.fetchNextPage();
            }
            return isLeft() || result.isError || !result.data ? null : firstNewLead(result.data.pages);
        } finally {
            setAdding((list) => (list === search ? null : list));
        }
    }

    const isAdding = adding === search;
    return {
        /** What Laravel says about the whole list, from the page read last. It can belong to the filters before. */
        latest: data?.pages.at(-1) ?? null,
        leads: useMemo(() => uniqueLeads(data?.pages ?? []), [data]),
        /** When the shown rows were read. */
        readAt: query.dataUpdatedAt,
        /** There are no rows for these filters yet. */
        isLoading: query.isPending || isPlaceholderData,
        isRefreshing: isRefetching && !isPlaceholderData && !isAdding,
        isOffline: fetchStatus === 'paused',
        /** Null while rows are shown that only did not refresh. */
        failure: data ? null : query.error,
        refreshFailure: !isAdding && query.isRefetchError ? query.error : null,
        moreFailure: !isAdding && query.isFetchNextPageError ? query.error : null,
        hasMore: query.hasNextPage && !isPlaceholderData,
        isAdding,
        showMore,
        retry: () => query.refetch(),
    };
}

export type LeadListState = ReturnType<typeof useLeadList>;
