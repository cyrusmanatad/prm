import { onlineManager } from '@tanstack/react-query';
import { afterEach, expect, test, vi } from 'vitest';
import { createQueryClient } from '../src/app/query-client';
import { ApiError, type ErrorCode } from '../src/lib/errors/api-error';

const failure = (code: ErrorCode, status: number | null) =>
    new ApiError({ code, status, method: 'GET', requestId: 'server-id', route: '/pipeline' });

async function countReads(error: unknown) {
    const queryFn = vi.fn(() => Promise.reject(error as Error));
    await expect(createQueryClient().fetchQuery({ queryKey: ['test'], queryFn, retryDelay: 0 })).rejects.toBe(error);
    return queryFn.mock.calls.length;
}

afterEach(() => onlineManager.setOnline(true));

test('reads are stale after 30 seconds, removed after 5 minutes and refreshed on focus and reconnect', () => {
    expect(createQueryClient().getDefaultOptions().queries).toMatchObject({
        staleTime: 30_000,
        gcTime: 300_000,
        refetchOnWindowFocus: true,
        refetchOnReconnect: true,
    });
});

test.each([
    ['a network failure', failure('network', null)],
    ['502', failure('unavailable', 502)],
    ['503', failure('unavailable', 503)],
    ['504', failure('unavailable', 504)],
])('reads retry twice after %s', async (_name, error) => {
    expect(await countReads(error)).toBe(3);
});

test.each([
    ['404', failure('not_found', 404)],
    ['409', failure('conflict', 409)],
    ['419', failure('csrf_expired', 419)],
    ['429', failure('rate_limited', 429)],
    ['500', failure('server_error', 500)],
    ['a timeout', failure('timeout', null)],
    ['an unexpected answer', failure('unexpected_answer', 200)],
    ['a late answer', failure('workspace_changed', null)],
    ['a programming error', new TypeError('x is not a function')],
    ['a thrown string', 'failed'],
])('reads do not retry after %s', async (_name, error) => {
    expect(await countReads(error)).toBe(1);
});

test('writes never retry', async () => {
    const client = createQueryClient();
    const error = failure('network', null);
    const mutationFn = vi.fn(() => Promise.reject(error));
    await expect(client.getMutationCache().build(client, { mutationFn }).execute(undefined)).rejects.toBe(error);
    expect(mutationFn).toHaveBeenCalledTimes(1);
});

test('an offline write is tried at once instead of being kept for later', async () => {
    onlineManager.setOnline(false);
    const client = createQueryClient();
    const error = failure('network', null);
    const mutationFn = vi.fn(() => Promise.reject(error));
    await expect(client.getMutationCache().build(client, { mutationFn }).execute(undefined)).rejects.toBe(error);
});
