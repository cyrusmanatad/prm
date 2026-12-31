import { replaceEqualDeep, type InfiniteData } from '@tanstack/react-query';
import type { Lead, LeadList, LeadStage } from './schemas.ts';

/** What `leadListQuery` keeps. */
export type LeadPages = InfiniteData<LeadList> & {
    /** Leads that changed since the last read, as they are counted now, by their id. A read leaves it out. */
    known?: Record<string, Lead>;
    /** The ones that came into the list since then. Their place is only a guess. */
    guessed?: string[];
    /** How often Laravel's order began to apply anew. While it stays the same, the rows on the screen stay in place. */
    turn?: number;
    /** A change made here is known, and the read that follows it is still to come. */
    follows?: boolean;
};

/** Marks a list for the read that follows a change made here. */
export const followed = (list: LeadPages): LeadPages => ({ ...list, follows: true });

/**
 * What the cache keeps when a list changes. It runs for each change, also for one that the screen never draws. A read
 * that follows a change made here, or that adds a page, moves no row. After any other one it is Laravel's turn.
 */
export function received(before: LeadPages | undefined, now: LeadPages): LeadPages {
    // Only what comes from Laravel has no turn yet.
    if (!before || now.turn !== undefined) return replaceEqualDeep(before, { turn: 0, ...now });
    const { turn = 0, follows = false } = before;
    const addsPage = now.pages.length > before.pages.length;
    return replaceEqualDeep(before, {
        ...now,
        turn: follows || addsPage ? turn : turn + 1,
        // The next page is not the read that was asked for after the change.
        follows: follows && addsPage,
    });
}

/** Each lead once. One that changed between two pages comes twice, and the page read last knows it better. */
export function uniqueLeads(pages: Pick<LeadList, 'entries'>[]): Lead[] {
    const leads = new Map<string, Lead>();
    for (const lead of pages.flatMap(({ entries }) => entries)) {
        leads.delete(lead.id);
        leads.set(lead.id, lead);
    }
    return [...leads.values()];
}

/**
 * The list with what is known about one of its leads, until Laravel is asked again. The lead keeps its place, or leaves
 * the list of another stage, and the numbers change with it. A list that already has a newer version stays as it is.
 *
 * A list that does not show the lead needs to know how it was `before`. It then counts it in the new stage, and shows it
 * at the start if it comes into the list.
 */
export function withLead(data: LeadPages, lead: Lead, before?: Lead): LeadPages {
    const shown = uniqueLeads(data.pages).find(({ id }) => id === lead.id);
    const old = shown ?? data.known?.[lead.id] ?? before;
    const filters = data.pages[0]?.filters;
    if (!old || !filters || old.version > lead.version || (!shown && !isFound(lead, filters))) return data;
    const fits = ({ stage }: Lead) => filters.stage === '' || filters.stage === stage;
    const comesIn = !shown && !fits(old) && fits(lead);
    return {
        ...data,
        known: { ...data.known, [lead.id]: lead },
        ...(comesIn && { guessed: [...(data.guessed ?? []), lead.id] }),
        pages: data.pages.map((page, index) => {
            const others = fits(old) ? add(page, old, -1) : page;
            const { counts, totals } = fits(lead) ? add(others, lead, 1) : others;
            const entries = page.entries.flatMap((entry) =>
                entry.id !== lead.id ? [entry] : fits(lead) ? [lead] : [],
            );
            return {
                ...page,
                entries: comesIn && index === 0 ? [lead, ...entries] : entries,
                counts,
                totals,
                // They cover every stage.
                stageCounts: addCount(addCount(page.stageCounts, old.stage, -1), lead.stage, 1),
            };
        }),
    };
}

/** As App\Services\Pipeline looks for them. The stage is no part of it. */
const isFound = ({ brand_name, next_action_due: next }: Lead, { q, due }: LeadList['filters']) =>
    brand_name.toLowerCase().includes(q.toLowerCase()) && (!due || (next !== null && new Date(next) <= new Date()));

/** The list without what is outdated: another list was read later and has a newer version of one of its leads. */
export const withNewer = (data: LeadPages, newest: Map<string, Lead>): LeadPages =>
    uniqueLeads(data.pages).reduce((list, { id, version }) => {
        const lead = newest.get(id);
        return lead && lead.version > version ? withLead(list, lead) : list;
    }, data);

/** The newest version of each lead in these lists. */
export function newestOf(lists: (LeadPages | undefined)[]): Map<string, Lead> {
    const newest = new Map<string, Lead>();
    for (const lead of lists.flatMap((list) => (list ? uniqueLeads(list.pages) : []))) {
        if (lead.version > (newest.get(lead.id)?.version ?? 0)) newest.set(lead.id, lead);
    }
    return newest;
}

type Numbers = Pick<LeadList, 'counts' | 'totals'>;

function add({ counts, totals }: Numbers, { stage, currency, value_minor }: Lead, by: 1 | -1): Numbers {
    const next = addCount(counts, stage, by);
    // As in App\Services\Pipeline: a lost lead has no part in the totals.
    if (stage === 'lost') return { counts: next, totals };
    const old = totals.find((total) => total.currency === currency) ?? { currency, amount_minor: '0', count: 0 };
    const total = {
        currency,
        amount_minor: String(BigInt(old.amount_minor) + BigInt(by) * BigInt(value_minor)),
        count: old.count + by,
    };
    const all = [...totals.filter((entry) => entry.currency !== currency), total];
    return {
        counts: next,
        totals: all.filter(({ count }) => count > 0).sort((a, b) => (a.currency < b.currency ? -1 : 1)),
    };
}

function addCount(counts: LeadList['counts'], stage: LeadStage, by: 1 | -1): LeadList['counts'] {
    const count = (counts.find((entry) => entry.stage === stage)?.count ?? 0) + by;
    return [...counts.filter((entry) => entry.stage !== stage), { stage, count }].filter(({ count }) => count > 0);
}
