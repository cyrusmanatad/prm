import { z } from 'zod';
import { safeReturnPath } from '../../../lib/session/address';

/** What the start page is told in its address. Anyone can write one, so wrong values are dropped. */
export const entrySearch = z.object({
    /** The page to go on with after signing in. */
    return: z
        .string()
        .transform(safeReturnPath)
        .transform((path) => path ?? undefined)
        .optional()
        .catch(undefined),
    /** Why the last session ended. */
    ended: z.enum(['signed_out', 'session_ended', 'account_suspended', 'user_changed']).optional().catch(undefined),
});
export type EntrySearch = z.infer<typeof entrySearch>;
