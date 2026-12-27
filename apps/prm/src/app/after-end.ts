import { safeReturnPath } from '../lib/session/address';
import type { EndReason } from '../lib/session/session';

/**
 * Where a session that ended leads to. Only a session that ended by itself remembers the page. After signing out, or
 * when another account took over, the next person may be another one.
 */
export function addressAfterEnd(
    reason: EndReason,
    { pathname, search }: Pick<Location, 'pathname' | 'search'>,
): string {
    const query = new URLSearchParams({ ended: reason });
    const page = reason === 'session_ended' ? safeReturnPath(pathname + search) : null;
    if (page) query.set('return', page);
    return `/?${query}`;
}
