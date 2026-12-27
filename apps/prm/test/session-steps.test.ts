import { expect, test } from 'vitest';
import { blocksWorkspaces } from '../src/features/session';
import { failureOf } from '../src/features/session/lib/failure';
import { VUE_STEPS } from '../src/features/session/lib/steps';
import { nextStep } from '../src/lib/contracts/session.ts';
import { ApiError } from '../src/lib/errors/api-error';

const [routes] = Object.values(
    import.meta.glob<string>('../../../src/routes/web.php', { query: '?raw', import: 'default', eager: true }),
);
const [steps] = Object.values(
    import.meta.glob<string>('../../../src/app/Enums/NextStep.php', { query: '?raw', import: 'default', eager: true }),
);

test('every step leads somewhere, and the pages of the Vue application exist', () => {
    const here = ['sign_in', 'authenticator_check', 'choose_workspace', 'app'];
    expect([...here, ...Object.keys(VUE_STEPS)].sort()).toEqual([...nextStep.options].sort());
    for (const href of [...Object.values(VUE_STEPS).map((step) => step.href), '/login', '/workspaces'])
        expect(routes).toContain(`Route::get('${href}'`);
    expect(routes).toContain("Route::get('/{experience}/home'");
});

test('the same steps close the workspaces as in Laravel', () => {
    const list = /blocksWorkspaces.*?in_array\(\$this, \[(.*?)\]/s.exec(steps ?? '')?.[1] ?? '';
    const names = [...list.matchAll(/self::(\w+)/g)].map(([, name]) => name);
    const values = names.map((name) => new RegExp(`case ${name} = '(\\w+)'`).exec(steps ?? '')?.[1]);
    expect(values.length).toBeGreaterThan(3);
    expect(nextStep.options.filter(blocksWorkspaces).sort()).toEqual(values.sort());
});

test('a failure says how long to wait, and gives a reference only when we have to look it up', () => {
    const error = (code: 'rate_limited' | 'server_error' | 'network', status: number | null, retryAfter?: number) =>
        new ApiError({
            code,
            status,
            retryAfter: retryAfter ?? null,
            requestId: 'id-1',
            method: 'POST',
            route: '/login',
        });
    expect(failureOf(error('rate_limited', 429, 45)).text).toBe('Wait 45 seconds and try again.');
    expect(failureOf(error('rate_limited', 429, 1)).text).toBe('Wait 1 second and try again.');
    expect(failureOf(error('rate_limited', 429, 61)).text).toBe('Wait 2 minutes and try again.');
    expect(failureOf(error('rate_limited', 429)).title).toContain('Wait a moment');
    expect(failureOf(error('server_error', 500)).text).toBe('Reference: id-1');
    expect(failureOf(error('network', null)).text).toBeUndefined();
    expect(failureOf(new Error('internal detail')).title).not.toContain('internal');
});
