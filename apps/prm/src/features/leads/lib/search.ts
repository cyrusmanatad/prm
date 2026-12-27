import { z } from 'zod';
import { leadStage } from '../api/schemas.ts';

/**
 * Filters and order of the lead list, in its address. A value that Laravel would refuse is dropped, so an old or
 * edited link still opens the list. Values that equal the default are left out of the address.
 */
export const leadSearch = z.object({
    /** The router reads `?q=2026` as a number. */
    q: z
        .union([z.string(), z.number().transform(String)])
        .pipe(z.string().trim().min(1).max(160))
        .optional()
        .catch(undefined),
    stage: leadStage.optional().catch(undefined),
    due: z.literal(true).optional().catch(undefined),
    sort: z.enum(['activity', 'added', 'next_action', 'brand']).optional().catch(undefined),
    direction: z.enum(['asc', 'desc']).optional().catch(undefined),
});
export type LeadSearch = z.infer<typeof leadSearch>;

export type LeadSort = NonNullable<LeadSearch['sort']>;
export type Direction = NonNullable<LeadSearch['direction']>;
export interface LeadOrder {
    sort: LeadSort;
    direction: Direction;
}

/** App\Services\Pipeline::SORTS: the direction that Laravel uses unless another is asked for. */
const NATURAL: Record<LeadSort, Direction> = { activity: 'desc', added: 'desc', next_action: 'asc', brand: 'asc' };

export function orderOf({ sort = 'activity', direction }: LeadSearch): LeadOrder {
    return { sort, direction: direction ?? NATURAL[sort] };
}

/** The part of the address for an order. */
export const orderSearch = ({ sort, direction }: LeadOrder): Pick<LeadSearch, 'sort' | 'direction'> => ({
    sort: sort === 'activity' ? undefined : sort,
    direction: direction === NATURAL[sort] ? undefined : direction,
});

/** What a click on a column does: its usual order first, then the other way round. */
export const toggled = (current: LeadOrder, sort: LeadSort): LeadOrder => ({
    sort,
    direction: current.sort !== sort ? NATURAL[sort] : current.direction === 'asc' ? 'desc' : 'asc',
});

/** The order is not a filter: clearing the filters keeps it. */
export const NO_FILTERS = { q: undefined, stage: undefined, due: undefined } satisfies LeadSearch;
export const isFiltered = ({ q, stage, due }: LeadSearch) => Boolean(q || stage || due);
