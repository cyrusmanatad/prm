import { count, daysAgo, dayName, fullDate, moneyList } from '../../../lib/format';
import { ApiError } from '../../../lib/errors/api-error';
import type { Lead, LeadList, LeadStage } from '../api/schemas';
import { isFiltered, type LeadSearch } from '../lib/search';
import type { Words } from '../lib/words';

type Counts = LeadList['counts'];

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
 * The first lead that was not shown before. New ones below the last known lead come first, because a reload can also
 * bring one at the top, and the person was at the end.
 */
export function firstNewLead(shown: string[], leads: Pick<Lead, 'id'>[]): string | null {
    const known = new Set(shown);
    const isNew = ({ id }: Pick<Lead, 'id'>) => !known.has(id);
    const end = leads.map(isNew).lastIndexOf(false);
    return (leads.slice(end + 1).find(isNew) ?? leads.find(isNew))?.id ?? null;
}

export const totalOf = (counts: Counts) => counts.reduce((sum, { count }) => sum + count, 0);
export const countOf = (counts: Counts, stage: LeadStage) => counts.find((entry) => entry.stage === stage)?.count ?? 0;

/** The list in one sentence. Lost leads are counted apart, because Laravel leaves their value out of the totals. */
export function summaryOf(
    { counts, totals }: Pick<LeadList, 'counts' | 'totals'>,
    search: LeadSearch,
    words: Words,
): string {
    const total = totalOf(counts);
    const lost = countOf(counts, 'lost');
    const open = total - lost;
    const amounts = totals.filter(({ amount_minor }) => amount_minor !== '0');
    const worth = amounts.length ? ` worth ${moneyList(amounts)}` : '';
    if (!isFiltered(search)) {
        return `${count(open, `open ${words.one}`)}${worth}.${lost ? ` ${lost.toLocaleString('en')} lost.` : ''}`;
    }
    if (!total) return nothingFound(search, words);
    const found = `${count(total, words.one)} ${total === 1 ? 'matches' : 'match'}`;
    if (!open) return `${found}. The value of lost ${words.many} is not counted.`;
    if (lost) {
        return `${found}. ${open.toLocaleString('en')} of them ${open === 1 ? 'is' : 'are'} open${worth && `,${worth}`}.`;
    }
    return `${found}${worth && `,${worth}`}.`;
}

/** Without a full stop it is the title of the empty list. */
export const nothingFoundTitle = ({ q, due }: LeadSearch, words: Words) =>
    q || due ? `No ${words.one} matches` : `No ${words.one} is in this stage`;
const nothingFound = (search: LeadSearch, words: Words) => `${nothingFoundTitle(search, words)}.`;

/** The day of the last activity: "Today", "Fri 9 Jan", or with its year if that is another one. */
export function activityDay(at: Date, now: Date): string {
    const isNear = Math.abs(daysAgo(at, now)) <= 1 || at.getFullYear() === now.getFullYear();
    return isNear ? dayName(at, now) : fullDate(at);
}

/** Laravel refuses a cursor when its lead was removed or left the filters, or when it does not know the text. */
export const isRefusedCursor = (error: unknown): boolean =>
    error instanceof ApiError && (error.code === 'not_found' || 'cursor' in error.fieldErrors);

/** Why the list did not load, and what helps. */
export function failureText(error: unknown): string {
    if (!(error instanceof ApiError)) return 'Something went wrong. Please try again.';
    if (isRefusedCursor(error)) return 'The list changed in the meantime. Try again.';
    if (error.code !== 'rate_limited' || !error.retryAfter) return error.message;
    return `WeavDash was asked too often. Try again in ${count(error.retryAfter, 'second')}.`;
}
