import { WORKSPACE } from '../test/support/recorded';
import { expect, test } from './support/api';

const OTHER = '00000000-0000-4000-8000-000000000999';

for (const [address, heading] of [
    ['leads', 'Leads'],
    ['leads/new', 'Add a lead'],
    [`leads/${OTHER}`, 'Aster Coffee'],
] as const) {
    test(`the address of a workspace opens /${address}`, async ({ page, api }) => {
        api.on('GET /pipeline', 'get-pipeline/success');
        api.on('GET /pipeline/*', 'get-pipeline-entry/success');
        await page.goto(`/w/${WORKSPACE}/${address}`);
        await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
        expect(api.sent('GET /session/context')[0]?.headers()['x-workspace-id']).toBe(WORKSPACE);
    });
}

test('a workspace that Laravel does not open shows no screen', async ({ page, api }) => {
    api.on('GET /session/context', 'get-session-context/membership-revoked');
    await page.goto(`/w/${OTHER}/leads`);
    await expect(page.getByRole('heading', { name: 'This workspace is not open' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Leads' })).toHaveCount(0);
});
