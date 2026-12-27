import { clearMessage } from '../components/messages/messages';
import { clearVisits } from '../components/shell/recent';
import type { Session } from '../lib/session/session';

/**
 * Recent pages and the shown message can name records, and they are kept outside the screens. They go when the session
 * ends and when a workspace is closed or changed, together with the cached data.
 */
export function clearWithSession(session: Session): void {
    const visit = () => {
        const state = session.getState();
        return state.status === 'signed_in' ? (state.workspace?.scope.generation ?? null) : null;
    };
    let last = visit();
    session.subscribe(() => {
        const state = session.getState();
        // Being checked again. The answer shows whether it is still the same visit.
        if (state.status === 'loading' || state.status === 'failed') return;
        const now = visit();
        if (now === last && state.status === 'signed_in') return;
        last = now;
        clearVisits();
        clearMessage();
    });
}
