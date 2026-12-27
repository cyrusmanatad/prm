import { ApiError } from '../../../lib/errors/api-error';
import { count } from '../../../lib/format';

export interface Failure {
    title: string;
    text?: string;
}

/** Says what went wrong with a request that belongs to no field. */
export function failureOf(error: unknown): Failure {
    if (!(error instanceof ApiError)) return { title: 'Something went wrong. Please try again.' };
    if (error.code === 'rate_limited' && error.retryAfter) {
        const { retryAfter } = error;
        const wait = retryAfter < 60 ? count(retryAfter, 'second') : count(Math.ceil(retryAfter / 60), 'minute');
        return { title: 'Too many attempts', text: `Wait ${wait} and try again.` };
    }
    if (error.status !== null && error.status >= 500)
        return { title: error.message, text: `Reference: ${error.requestId}` };
    return { title: error.message };
}
