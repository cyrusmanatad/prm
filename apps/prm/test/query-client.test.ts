import { expect, test, vi } from 'vitest';
import { createQueryClient } from '../src/app/query-client';

async function countReads(error: unknown) {
    const queryFn = vi.fn(() => Promise.reject(error as Error));
    await expect(createQueryClient().fetchQuery({ queryKey: ['test'], queryFn, retryDelay: 0 })).rejects.toBe(error);
    return queryFn.mock.calls.length;
}

test.only('reads are stale after 30 seconds and removed after 5 minutes', () => {
    expect(createQueryClient().getDefaultOptions().queries).toMatchObject({ staleTime: 30_000, gcTime: 300_000 });
});

test.each([
    ['a network failure', new TypeError('Failed to fetch')],
    ['502', { status: 502 }],
    ['503', { status: 503 }],
    ['504', { status: 504 }],
])('reads retry twice after %s', async (_name, error) => {
    expect(await countReads(error)).toBe(3);
});

test.each([
    ['404', { status: 404 }],
    ['409', { status: 409 }],
    ['500', { status: 500 }],
    ['an unknown error', new Error('unknown')],
    ['a thrown string', 'failed'],
])('reads do not retry after %s', async (_name, error) => {
    expect(await countReads(error)).toBe(1);
});

test('writes never retry', async () => {
    const client = createQueryClient();
    const error = new TypeError('Failed to fetch');
    const mutationFn = vi.fn(() => Promise.reject(error));
    await expect(client.getMutationCache().build(client, { mutationFn }).execute(undefined)).rejects.toBe(error);
    expect(mutationFn).toHaveBeenCalledTimes(1);
});
