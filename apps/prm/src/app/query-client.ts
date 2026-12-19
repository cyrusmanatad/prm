import { QueryClient } from '@tanstack/react-query';

declare module '@tanstack/react-query' {
    interface Register {
        defaultError: unknown;
    }
}

const MAX_READ_RETRIES = 2;

/** Network failures (`fetch` rejects with a TypeError) and errors that carry a 502, 503 or 504 `status`. */
function isTemporary(error: unknown): boolean {
    if (error instanceof TypeError) return true;
    if (typeof error !== 'object' || error === null || !('status' in error)) return false;
    return error.status === 502 || error.status === 503 || error.status === 504;
}

export function createQueryClient(): QueryClient {
    return new QueryClient({
        defaultOptions: {
            queries: {
                staleTime: 30_000,
                gcTime: 5 * 60_000,
                retry: (failureCount, error) => failureCount < MAX_READ_RETRIES && isTemporary(error),
            },
            mutations: { retry: false },
        },
    });
}
