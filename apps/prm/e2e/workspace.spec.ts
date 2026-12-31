import { recorded, WORKSPACE } from '../test/support/recorded';
import { Account, OTHER } from './support/account';
import { expect, held, test } from './support/api';
import { expectSound, heading, refocus } from './support/page';

const UNKNOWN = '00000000-0000-4000-8000-000000000777';

for (const [address, name] of [
    ['leads', 'Leads'],
    ['leads/new', 'Leads'],
    [`leads/${OTHER}`, 'Aster Coffee'],
] as const) {
    test(`the address of a workspace opens /${address}`, async ({ page, api }) => {
        api.on('GET /pipeline', 'get-pipeline/success');
        api.on('GET /pipeline/*', 'get-pipeline-entry/success');
        await page.goto(`/w/${WORKSPACE}/${address}`);
        await expect(page.locator('#main h1')).toHaveText(name);
        await expect(page.getByRole('dialog', { name: 'Add a lead' })).toHaveCount(address === 'leads/new' ? 1 : 0);
        expect(api.sent('GET /session/context')[0]?.headers()['x-workspace-id']).toBe(WORKSPACE);
    });
}

test('a workspace of others stays closed, and one of the own can be opened instead', async ({ page, api }) => {
    new Account(api);
    await page.goto(`/w/${UNKNOWN}/leads`);
    await expect(heading(page, 'You cannot open this workspace')).toBeVisible();
    await expect(heading(page, 'Leads')).toHaveCount(0);
    await expectSound(page);
    // It was refused once. Only the person asks again.
    expect(api.sent('POST /workspace/enter')).toEqual([]);
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect.poll(() => api.sent('POST /workspace/enter').length).toBe(1);
    await expect(heading(page, 'You cannot open this workspace')).toBeVisible();

    await page.getByRole('link', { name: /Second Studio/ }).click();
    await expect(heading(page, 'Leads')).toBeVisible();
    // Back to the closed one says the same again, also after another was open.
    await page.goBack();
    await expect(heading(page, 'You cannot open this workspace')).toBeVisible();
});

test('an address that names no workspace is not sent', async ({ page, api }) => {
    new Account(api);
    await page.goto('/w/not-a-workspace/leads');
    await expect(heading(page, 'You cannot open this workspace')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
    expect(api.requests.map((request) => request.headers()['x-workspace-id'])).toEqual([undefined]);
});

test('a suspended workspace opens again when it is released', async ({ page, api }) => {
    const account = new Account(api);
    account.problems = { [WORKSPACE]: 'workspace_suspended' };
    await page.goto(`/w/${WORKSPACE}/leads`);
    await expect(heading(page, 'This workspace is suspended')).toBeVisible();
    account.problems = {};
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(heading(page, 'Leads')).toBeFocused();
});

test('a workspace that is lost while it is open closes at once', async ({ page, api }) => {
    const account = new Account(api);
    await page.goto(`/w/${WORKSPACE}/leads/new`);
    await expect(page.getByRole('dialog', { name: 'Add a lead' })).toBeVisible();
    account.problems = { [WORKSPACE]: 'membership_revoked' };
    account.workspaces = account.workspaces.slice(1);
    await refocus(page);
    await expect(heading(page, 'You cannot open this workspace')).toBeFocused();
    await expect(page.getByText('Sample Studio')).toHaveCount(0);
    expect(api.sent('POST /workspace/enter')).toEqual([]);
});

test('another role is noticed when the page is looked at again', async ({ page, api }) => {
    const account = new Account(api);
    await page.goto(`/w/${WORKSPACE}/leads`);
    await expect(page.getByRole('button', { name: 'New' })).toBeVisible();
    account.workspaces = account.workspaces.map((workspace) => ({ ...workspace, role: 'viewer' }));
    await refocus(page);
    await expect(page.getByRole('button', { name: 'New' })).toHaveCount(0);
    await expect(heading(page, 'Leads')).toBeVisible();
});

test('a workspace that cannot be opened now can be tried again', async ({ page, api }) => {
    new Account(api);
    await page.goto(`/w/${WORKSPACE}/leads`);
    api.on('POST /workspace/enter', 'post-workspace-enter/rate-limited');
    await page.getByRole('button', { name: /^Workspace:/ }).click();
    await page.getByRole('menuitemradio', { name: /Second Studio/ }).click();
    await expect(heading(page, 'This workspace could not be opened')).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('Wait 1 minute');
    await expect(page).toHaveTitle('This workspace could not be opened · Second Studio · WeavDash');
    // The one before is still open.
    await page.goBack();
    await expect(heading(page, 'Leads')).toBeVisible();
    expect(api.sent('POST /workspace/enter')).toHaveLength(1);
});

test('Back during a slow switch waits for its end and does not open the old workspace for a moment', async ({
    page,
    api,
}) => {
    const account = new Account(api);
    await page.goto(`/w/${WORKSPACE}/leads`);
    await expect(heading(page, 'Leads')).toBeVisible();
    const wait = held(() => recorded('post-workspace-enter/success'));
    api.on('POST /workspace/enter', async (request) => {
        await wait.answer();
        return account.enter(request);
    });
    await page.getByRole('button', { name: /^Workspace:/ }).click();
    await page.getByRole('menuitemradio', { name: /Second Studio/ }).click();
    await expect.poll(() => api.sent('POST /workspace/enter').length).toBe(1);
    await page.goBack();
    await expect(page).toHaveURL(`/w/${WORKSPACE}/leads`);
    await expect(page.getByRole('status').filter({ hasText: 'Opening Sample Studio' })).toBeAttached();
    await expect(heading(page, 'Leads')).toHaveCount(0);
    wait.release();
    await expect(heading(page, 'Leads')).toBeVisible();
    await expect(page).toHaveTitle('Leads · Sample Studio · WeavDash');
    expect(api.sent('POST /workspace/enter').map((request) => request.postDataJSON() as unknown)).toEqual([
        { workspace_id: OTHER },
        { workspace_id: WORKSPACE },
    ]);
});
