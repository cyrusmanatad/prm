import type { FailedWrite } from '../api/writes';

export interface Problem {
    kind: 'error' | 'conflict';
    title: string;
    text: string;
}

const KEPT = 'What you typed is still here.';

/** Why a write was refused, in words. A conflict and an unclear result are told by the screen, which knows more. */
export function reasonOf({ error, offline }: Pick<FailedWrite, 'error' | 'offline'>): string {
    if (offline) return 'You are offline, so nothing was sent. Connect to the internet and try again.';
    if (error.code === 'not_found') return 'It is no longer here. Someone may have deleted it.';
    if (error.code === 'rate_limited' && error.retryAfter !== null) {
        return `Too many attempts. Try again in ${error.retryAfter} ${error.retryAfter === 1 ? 'second' : 'seconds'}.`;
    }
    return error.message;
}

/** The same above a form. */
export const refused = (title: string, failure: Pick<FailedWrite, 'error' | 'offline'>): Problem => ({
    kind: 'error',
    title,
    text: `${reasonOf(failure)} ${KEPT}`,
});

/** Whether the same can work a moment later. Nothing was changed, and nobody else is the reason. */
export const canRepeat = ({ error, offline }: Pick<FailedWrite, 'error' | 'offline'>) =>
    offline || ['rate_limited', 'server_error', 'unavailable', 'csrf_expired'].includes(error.code);

/** Whether the server may have saved it although it did not say so. */
export const isUnclear = ({ error, offline }: Pick<FailedWrite, 'error' | 'offline'>) =>
    error.isOutcomeUnknown && !offline;
