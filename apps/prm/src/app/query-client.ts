import { QueryClient } from '@tanstack/react-query';
import { ApiError } from '../lib/errors/api-error';

declare module '@tanstack/react-query' {
    interface Register {
        defaultError: unknown;
    }
}

const MAX_READ_RETRIES = 2;

export function createQueryClient(): QueryClient {
    return new QueryClient({
        defaultOptions: {
            queries: {
                staleTime: 30_000,
                gcTime: 5 * 60_000,
                refetchOnWindowFocus: true,
                refetchOnReconnect: true,
                retry: (failures, error) =>
                    failures < MAX_READ_RETRIES && error instanceof ApiError && error.isTemporary,
            },
            // `always` lets a write fail at once when offline. The default would keep it and send it later.
            mutations: { retry: false, networkMode: 'always' },
        },
    });
}
