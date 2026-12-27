/** The order of the rows on the screen, and what decides whether it still counts after the next read. */
export interface Order<Search> {
    /** The list that it belongs to. */
    search: Search;
    /** How often the data of the list changed. */
    reads: number;
    /** How many pages it covers. */
    pages: number;
    /** A change made here is known, and the read that follows it is still to come. */
    follows: boolean;
    /** Also leads that are gone: one that was moved away and comes back finds its place. */
    ids: string[];
}

type WithId = { id: string };

/**
 * The leads in the order that is on the screen. One that was not there comes in at the place where Laravel has it, and
 * the others fill the rest, so that none is missing or comes twice.
 */
export function keepOrder<Lead extends WithId>(ids: string[], leads: Lead[]): Lead[] {
    const place = new Map(ids.map((id, index) => [id, index]));
    const known = leads
        .filter(({ id }) => place.has(id))
        .sort((a, b) => place.get(a.id)! - place.get(b.id)!)
        .values();
    return leads.map((lead) => (place.has(lead.id) ? known.next().value! : lead));
}

/**
 * The order after the list was read or changed. A read that follows a change made here, or that brings the next page,
 * moves no row. After any other read it is the order of Laravel.
 */
export function orderAfter<Search>(
    before: Order<Search> | null,
    /** `isStale`: a change made here asks for a new read. `last`: the leads of the last page. */
    now: { search: Search; reads: number; pages: number; isStale: boolean; last: string[] },
    leads: WithId[],
): Order<Search> {
    const { search, reads, pages, isStale, last } = now;
    const natural = leads.map(({ id }) => id);
    if (before?.search !== search) return { search, reads, pages, follows: isStale, ids: natural };
    if (reads === before.reads && (before.follows || !isStale)) return before;
    // The change itself. A lead that it brings has only a guessed place, which the read corrects.
    if (isStale) return { ...before, reads, follows: true };
    const hasMore = pages > before.pages;
    if (!before.follows && !hasMore) return { search, reads, pages, follows: false, ids: natural };
    // A lead that left the screen, or changed, can come with the new page. Then that page knows its place.
    const kept = hasMore ? before.ids.filter((id) => !last.includes(id)) : before.ids;
    return { search, reads, pages, follows: false, ids: remember(kept, leads) };
}

/** The new order, with each lead that is gone still behind the one that it followed. */
function remember(ids: string[], leads: WithId[]): string[] {
    const next = keepOrder(ids, leads).map(({ id }) => id);
    const there = new Set(next);
    ids.forEach((id, index) => {
        if (!there.has(id)) next.splice(index ? next.indexOf(ids[index - 1]!) + 1 : 0, 0, id);
    });
    return next;
}
