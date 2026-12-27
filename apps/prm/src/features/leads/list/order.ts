/** The order of the rows as they were drawn last. */
export interface Order<Search> {
    /** The list that it belongs to. */
    search: Search;
    /** See `LeadPages`. */
    turn: number;
    /** Also leads that are gone: one that was moved away and comes back finds its place. */
    ids: string[];
    pages: Page[];
}

type WithId = { id: string };
type Page = { entries: WithId[] };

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

/** The order for what is drawn next. The data say whether the rows stay, so it does not matter what was never drawn. */
export function orderAfter<Search>(
    before: Order<Search> | null,
    now: { search: Search; turn: number; pages: Page[] },
    /** Without those that have only a guessed place. The read that brings the real one may move them. */
    leads: WithId[],
): Order<Search> {
    if (before?.search !== now.search || before.turn !== now.turn) return { ...now, ids: leads.map(({ id }) => id) };
    if (before.pages === now.pages) return before;
    // A lead that left the screen, or changed, can come with a new page. Then that page knows its place.
    const added = new Set(now.pages.slice(before.pages.length).flatMap(({ entries }) => entries.map(({ id }) => id)));
    const kept = before.ids.filter((id) => !added.has(id));
    return { ...now, ids: remember(kept, leads) };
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
