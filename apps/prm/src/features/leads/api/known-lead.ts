import type { InfiniteData } from '@tanstack/react-query';
import type { Lead, LeadList, LeadStage } from './schemas.ts';

/** What `leadListQuery` keeps. */
export type LeadPages = InfiniteData<LeadList>;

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
 */
export function withLead(data: LeadPages, lead: Lead): LeadPages {
    const shown = uniqueLeads(data.pages).find(({ id }) => id === lead.id);
    if (!shown || shown.version > lead.version) return data;
    return {
        ...data,
        pages: data.pages.map((page) => {
            const fits = page.filters.stage === '' || page.filters.stage === lead.stage;
            const others = add(page, shown, -1);
            const { counts, totals } = fits ? add(others, lead, 1) : others;
            return {
                ...page,
                entries: page.entries.flatMap((entry) => (entry.id !== lead.id ? [entry] : fits ? [lead] : [])),
                counts,
                totals,
                // They cover every stage.
                stageCounts: addCount(addCount(page.stageCounts, shown.stage, -1), lead.stage, 1),
            };
        }),
    };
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
