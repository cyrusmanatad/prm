import { useState } from 'react';
import { useLate } from '../../../components/data-table/use-late';
import type { LeadList } from '../api/schemas';
import type { Words } from '../lib/words';

/** What screen readers hear of the list. A failure is announced where it is shown. */
export function useNews({
    isLoading,
    isOffline,
    answer,
    words,
    summary,
    isFiltered,
}: {
    isLoading: boolean;
    isOffline: boolean;
    answer: LeadList | null;
    words: Words;
    summary: string;
    isFiltered: boolean;
}): string {
    // As long as `Status` waits before it says that the list loads.
    const isAnnounced = useLate(isLoading);
    const [wasAnnounced, setWasAnnounced] = useState(false);
    /** The answer that ended an announced load. Later ones, from an update, are no news. */
    const [arrived, setArrived] = useState<LeadList | null>(null);
    if (isAnnounced && !wasAnnounced) setWasAnnounced(true);
    if (!isLoading && wasAnnounced) {
        setWasAnnounced(false);
        setArrived(answer);
    }

    if (isOffline) {
        return isLoading
            ? `You are offline. The ${words.many} load as soon as you are connected again.`
            : 'You are offline. This list may be out of date.';
    }
    if (isLoading) return `Loading ${words.many}`;
    return isFiltered || (answer !== null && answer === arrived) ? summary : '';
}
