import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useServices, useWorkspace } from '../../../lib/session/context';
import { followed, uniqueLeads, withNewer, type LeadPages } from '../api/known-lead';
import { useMoves, withMove } from '../api/moves';
import { leadListQuery } from '../api/queries';
import type { Lead, LeadList } from '../api/schemas';
import type { LeadQuery } from '../lib/search';
import { firstNewLead, isRefusedCursor } from './model';
import { useKept } from './use-kept';
import { keepOrder, orderAfter, type Order } from './order';

/** What "Show more" brought. */
export interface Arrival {
    /** The first lead that was not shown before. Null if there is none. */
    firstNew: string | null;
    /** There is no further page. */
    isEnd: boolean;
}

const hasNext = (data: { pages: Pick<LeadList, 'nextCursor'>[] } | undefined) =>
    Boolean(data?.pages.at(-1)?.nextCursor);

/** Has a key of its own, as no address asks for an empty search, and never an answer. */
const UNKNOWN: LeadQuery = { q: '' };

/**
 * What Laravel says about one list. It is asked only while the list is `isWanted`. Null stands for a list that is not
 * known yet: the rows of the one before stay as they do while a list loads.
 */
export function useLeadRead(wanted: LeadQuery | null, isWanted = wanted !== null) {
    const { api } = useServices();
    const { scope } = useWorkspace();
    const search = wanted ?? UNKNOWN;
    const options = leadListQuery(api, scope, search);
    const query = useInfiniteQuery({
        ...options,
        enabled: isWanted,
        // Only to keep the frame of the page in place. Rows of other filters are never shown as the answer.
        placeholderData: keepPreviousData,
    });
    return { search, options, query };
}

/** A list as it is shown: with the moves that are running, and in the order that is on the screen. */
export function useShownList(
    { search, options, query }: ReturnType<typeof useLeadRead>,
    /** A menu is open or a card is dragged. */
    isScreenHeld: boolean,
    /** Leads that another list on the same screen may know better. */
    newest?: Map<string, Lead>,
) {
    const { queryClient } = useServices();
    const { data: read, isPlaceholderData, isRefetching, fetchStatus } = query;
    const moves = useMoves();
    const data = useMemo(
        () => read && moves.reduce(withMove, newest ? withNewer(read, newest) : read),
        [read, newest, moves],
    );

    const [order, setOrder] = useState<Order<LeadQuery> | null>(null);
    if (read && !isPlaceholderData) {
        const { pages, guessed, turn = 0 }: LeadPages = read;
        const placed = uniqueLeads(pages).filter(({ id }) => !guessed?.includes(id));
        const next = orderAfter(order, { search, turn, pages }, placed);
        if (next !== order) setOrder(next);
    }
    const leads = useMemo(() => keepOrder(order?.ids ?? [], uniqueLeads(data?.pages ?? [])), [data, order]);

    // Rows that stay for a moment keep their own time: the query of the new list has none yet.
    const [readAt, setReadAt] = useState(query.dataUpdatedAt);
    if (!isPlaceholderData && query.dataUpdatedAt !== readAt) setReadAt(query.dataUpdatedAt);

    /** The list for which more is being loaded. */
    const [adding, setAdding] = useState<LeadQuery | null>(null);
    const current = useRef<LeadQuery | null>(null);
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
            const { fetchStatus: now, dataUpdatedAt: updatedAt } = queryClient.getQueryState(options.queryKey)!;
            let result = now === 'fetching' ? await query.refetch({ cancelRefetch: false }) : null;
            if (isLeft()) return null;
            if (!result || result.isError || hasNext(result.data)) {
                result = await query.fetchNextPage();
                if (!isLeft() && isRefusedCursor(result.error)) {
                    // The same pages again from the first one, which gives a cursor that is valid now. No row moves.
                    queryClient.setQueryData(options.queryKey, (list) => list && followed(list), { updatedAt });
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

    // Its first rows have nothing to move, so they come in also while a card of another column is dragged.
    const isLoading = query.isPending || isPlaceholderData;
    const [loaded, setLoaded] = useState<LeadQuery | null>(null);
    if (!isLoading && loaded !== search) setLoaded(search);
    const isHeld = isScreenHeld && loaded === search;

    const isAdding = adding === search;
    return {
        /** What Laravel says about the whole list, from the page read last. It can belong to the filters before. */
        latest: useKept(data?.pages.at(-1) ?? null, isHeld),
        leads: useKept(leads, isHeld),
        /** A lead is on its way to another stage. */
        isSaving: moves.length > 0,
        /** When the shown rows were read. */
        readAt: useKept(readAt, isHeld),
        /** There are no rows for these filters yet. */
        isLoading,
        isRefreshing: isRefetching && !isPlaceholderData && !isAdding,
        /** The person changed something since the list was read, for example added a lead. */
        isOutdated: useKept(queryClient.getQueryState(options.queryKey)?.isInvalidated ?? false, isHeld),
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

export type LeadListState = ReturnType<typeof useShownList>;
