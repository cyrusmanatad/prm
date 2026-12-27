import type { InfiniteData } from '@tanstack/react-query';
import type { Lead, LeadList, LeadStage } from './schemas.ts';

/** What `leadListQuery` keeps. */
export type LeadPages = InfiniteData<LeadList> & {
    /** Leads that changed since the last read, as they are counted now, by their id. A read leaves it out. */
    known?: Record<string, Lead>;
    /** The ones that came into the list since then. Their place is only a guess. */
    guessed?: string[];
};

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
