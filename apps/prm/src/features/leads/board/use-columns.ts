import { useMemo } from 'react';
import { newestOf } from '../api/known-lead';
import type { LeadStage } from '../api/schemas.ts';
import type { LeadQuery } from '../lib/search';
import { useLeadRead, useShownList, type LeadListState } from '../list/use-lead-list';

/** The way of a relationship, one column each. The two ways it can end stand apart, as they hold no work. */
export const COLUMNS = ['lead', 'pitched', 'negotiating', 'onboarded', 'active'] as const;
export const ENDS = ['repeat-client', 'lost'] as const satisfies LeadStage[];
export type Columns = Record<(typeof COLUMNS)[number], LeadListState>;

/**
 * One list for each column, so that count and value are those of the whole stage. They are read one by one: when one of
 * them is newer, a lead that moved is taken out of the others.
 */
export function useColumns(filters: LeadQuery, isWanted: boolean, isHeld: boolean): Columns {
    const [first, second, third, fourth, fifth] = useMemo(
        () =>
            COLUMNS.map((stage) => ({ ...filters, stage })) as [LeadQuery, LeadQuery, LeadQuery, LeadQuery, LeadQuery],
        [filters],
    );
    const lead = useLeadRead(first, isWanted);
    const pitched = useLeadRead(second, isWanted);
    const negotiating = useLeadRead(third, isWanted);
    const onboarded = useLeadRead(fourth, isWanted);
    const active = useLeadRead(fifth, isWanted);

    const [one, two, three, four, five] = [lead, pitched, negotiating, onboarded, active].map(
        ({ query }) => query.data,
    );
    const newest = useMemo(() => newestOf([one, two, three, four, five]), [one, two, three, four, five]);
    return {
        lead: useShownList(lead, isHeld, newest),
        pitched: useShownList(pitched, isHeld, newest),
        negotiating: useShownList(negotiating, isHeld, newest),
        onboarded: useShownList(onboarded, isHeld, newest),
        active: useShownList(active, isHeld, newest),
    };
}
