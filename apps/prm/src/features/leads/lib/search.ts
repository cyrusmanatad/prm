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
