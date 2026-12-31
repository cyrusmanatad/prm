import type { Page } from '@playwright/test';
import { recorded, WORKSPACE } from '../test/support/recorded';
import { Account, OTHER } from './support/account';
import { expect, held, test } from './support/api';
import { serveLead } from './support/lead';
import { expectArrival, expectSound, heading } from './support/page';

const LEADS = `/w/${WORKSPACE}/leads`;
const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 768;
const main = (page: Page) => page.getByRole('navigation', { name: 'Main' });

async function open(page: Page, address = LEADS, name = 'Leads') {
    await page.goto(address);
    await expect(heading(page, name)).toBeVisible();
}

async function askToSignOut(page: Page) {
    if (isPhone(page)) {
        await main(page).getByRole('button', { name: 'More' }).click();
        await page.getByRole('button', { name: 'Sign out' }).click();
    } else {
        await page.getByRole('button', { name: 'Account: Olive Owner' }).click();
        await page.getByRole('menuitem', { name: 'Sign out' }).click();
    }
}

test('the shell is sound at every width, with its menus open and closed', async ({ page, api }) => {
    test.slow();
    new Account(api);
    await open(page);
    await expect(page).toHaveTitle('Leads · Sample Studio · WeavDash');
    // Only pages that exist here.
    await expect(main(page).getByRole('link')).toHaveText(['Leads']);
    for (const width of isPhone(page) ? [320, 390] : [768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 844 });
        await expectSound(page);
    }
    await page.getByRole('button', { name: /^Workspace:/ }).click();
    await expect(page.getByRole('menuitemradio', { name: /Sample Studio/ })).toBeChecked();
    await expectSound(page, { menu: true });
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);
    await page.getByRole('button', { name: 'Go to or create' }).click();
    await expectSound(page);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Go to or create' })).toBeFocused();
    if (isPhone(page)) await main(page).getByRole('button', { name: 'More' }).click();
    else await page.getByRole('button', { name: 'Account: Olive Owner' }).click();
    await expect(page.getByText('@example.test')).toBeVisible();
    await expectSound(page, { menu: true });
});

test('the keyboard skips to the content and reaches a page', async ({ page, api }) => {
    new Account(api);
    serveLead(api);
    await open(page);
    // Safari leaves links out of the Tab order unless asked, so the link gets the focus directly.
    const skip = page.getByRole('link', { name: 'Skip to content' });
    await skip.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('main')).toBeFocused();

    await page.getByRole('button', { name: 'New' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menuitem', { name: 'Add a lead' })).toBeFocused();
    await page.keyboard.press('Enter');
    const add = page.getByRole('dialog', { name: 'Add a lead' });
    await expect(add.getByLabel('Brand name')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'New' })).toBeFocused();
    await page.getByRole('main').getByRole('link', { name: 'Aster Coffee' }).first().focus();
    await page.keyboard.press('Enter');
    await expectArrival(page, 'Aster Coffee');
    await expect(main(page).getByRole('link', { name: 'Leads' })).toHaveAttribute('aria-current', 'true');
    await main(page).getByRole('link', { name: 'Leads' }).focus();
    await page.keyboard.press('Enter');
    await expectArrival(page, 'Leads');
    await expect(main(page).getByRole('link', { name: 'Leads' })).toHaveAttribute('aria-current', 'page');
});

test('the command menu finds pages, actions and workspaces', async ({ page, api }) => {
    new Account(api);
    serveLead(api);
    await open(page, `${LEADS}?stage=pitched`);
    const field = page.getByRole('combobox', { name: 'Go to or create' });
    await page.keyboard.press('ControlOrMeta+k');
    await expect(field).toBeFocused();
    await page.keyboard.type('add');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: 'Add a lead' }).getByLabel('Brand name')).toBeFocused();
    await expect(page).toHaveURL(`${LEADS}?stage=pitched`);
    await page.keyboard.press('Escape');
    await page.getByRole('main').getByRole('link', { name: 'Aster Coffee' }).first().click();
    await expectArrival(page, 'Aster Coffee');

    // The list is offered again as it was left.
    await page.keyboard.press('ControlOrMeta+k');
    await expect(page.getByRole('option').first()).toHaveText('Leads');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(`${LEADS}?stage=pitched`);

    await page.keyboard.press('ControlOrMeta+k');
    await page.keyboard.type('nothing like it');
    await expect(page.getByRole('dialog').getByRole('status')).toContainText('No page or action matches');
    await field.fill('second');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(`/w/${OTHER}/leads`);
});

test('a switch opens the other workspace, and Back and forward go between them', async ({ page, api }) => {
    const account = new Account(api);
    await open(page);
    const wait = held(() => recorded('post-workspace-enter/success'));
    api.on('POST /workspace/enter', async (request) => {
        await wait.answer();
        return account.enter(request);
    });
    const switcher = page.getByRole('button', { name: /^Workspace:/ });
    await switcher.click();
    await page.getByRole('menuitemradio', { name: /Second Studio/ }).click();
    // Until Laravel has opened it, nothing of the old workspace is shown.
    await expect(page).toHaveURL(`/w/${OTHER}`);
    await expect(switcher).toContainText('Second Studio');
    await expect(page.getByRole('status').filter({ hasText: 'Opening Second Studio' })).toBeAttached();
    await expect(heading(page, 'Leads')).toHaveCount(0);
    await expect(page).toHaveTitle('Second Studio · WeavDash');
    wait.release();
    await expectArrival(page, 'Leads');
    await expect(page).toHaveTitle('Leads · Second Studio · WeavDash');

    await page.goBack();
    await expect(page).toHaveURL(LEADS);
    await expect(page).toHaveTitle('Leads · Sample Studio · WeavDash');
    await page.goForward();
    await expect(page).toHaveTitle('Leads · Second Studio · WeavDash');
    expect(api.sent('POST /workspace/enter').map((request) => request.postDataJSON() as unknown)).toEqual([
        { workspace_id: OTHER },
        { workspace_id: WORKSPACE },
        { workspace_id: OTHER },
    ]);
    await page.reload();
    await expect(page).toHaveTitle('Leads · Second Studio · WeavDash');
});

test('signing out ends the session, keeps no page and shows nothing on Back', async ({ page, api }) => {
    new Account(api);
    await open(page);
    await askToSignOut(page);
    await expect(heading(page, 'Sign in to WeavDash')).toBeVisible();
    await expect(page.getByText('You are signed out.')).toBeVisible();
    await expect(page).toHaveURL('/?ended=signed_out');
    expect(api.sent('POST /logout')).toHaveLength(1);
    await page.goBack();
    await expect(heading(page, 'Sign in to WeavDash')).toBeVisible();
    await expect(page.getByText('Olive Owner')).toHaveCount(0);
    expect(api.sent('POST /logout')).toHaveLength(1);
});

test('a sign-out that fails says that the person is still signed in', async ({ page, api }) => {
    new Account(api);
    await open(page);
    await page.route('**/api/app/logout', (route) => route.abort());
    await askToSignOut(page);
    await expect(page.getByRole('alert')).toContainText('You are still signed in');
    await expect(page.getByRole('alert')).toContainText('Check your connection');
    await expectSound(page);
    await page.unroute('**/api/app/logout');
    // Going back and forth does not sign out by itself.
    await page.goBack();
    await expect(heading(page, 'Leads')).toBeVisible();
    await page.goForward();
    await expect(heading(page, 'Choose a workspace')).toBeVisible();
    expect(api.sent('POST /logout')).toEqual([]);
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByText('You are signed out.')).toBeVisible();
});

for (const next of ['invitation', 'google_link', 'brand_request', 'authenticator_check'] as const) {
    test(`a sign-out that fails is told above the step ${next}`, async ({ page, api }) => {
        const account = new Account(api);
        await open(page);
        account.next = next;
        // The session is asked again on the way out, so the step is what the start page draws.
        api.on('POST /logout', 'post-logout/csrf-expired');
        await askToSignOut(page);
        const alert = page.getByRole('main').getByRole('alert');
        await expect(alert).toContainText('You are still signed in');
        await expect(heading(page, 'Choose a workspace')).toHaveCount(0);
        await expectSound(page);
        // A second attempt has its own answer, and not two of them.
        await page.getByRole('button', { name: 'Sign out' }).click();
        await expect.poll(() => api.sent('POST /logout').length).toBe(2);
        await expect(alert).toHaveCount(1);
    });
}

test('Escape closes every menu and returns the focus to its button', async ({ page, api }) => {
    new Account(api);
    await open(page);
    const names = [/^Workspace:/, 'New', 'Go to or create', isPhone(page) ? 'More' : /^Account:/];
    for (const name of names) {
        const button = page.getByRole('button', { name });
        await button.click();
        await expect(page.locator('[role=menu], [role=dialog]')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.locator('[role=menu], [role=dialog]')).toHaveCount(0);
        await expect(button).toBeFocused();
    }
});

test('a session that ends by itself leads back after signing in', async ({ page, api }) => {
    const account = new Account(api);
    await open(page, `${LEADS}/nothing`, 'We could not find this lead');
    account.next = 'sign_in';
    api.on('POST /workspace/enter', 'post-workspace-enter/signed-out');
    await page.getByRole('button', { name: /^Workspace:/ }).click();
    await page.getByRole('menuitemradio', { name: /Second Studio/ }).click();
    await expect(page.getByText('Your session ended. Sign in again to continue.')).toBeVisible();
    expect(new URL(page.url()).searchParams.get('return')).toBe(`/w/${OTHER}`);
});

test('words, actions and accent follow the workspace and the person', async ({ page, api }) => {
    const account = new Account(api);
    account.user = { appearance: 'burgundy' };
    const [first, second] = account.workspaces;
    account.workspaces = [
        { ...first!, experience: 'professional' },
        { ...second!, role: 'viewer' },
        { ...second!, id: OTHER.replace('999', '998'), name: 'Habi Home', kind: 'brand' },
    ];
    await open(page, LEADS, 'Clients');
    await expect(page.locator('html')).toHaveAttribute('data-appearance', 'burgundy');
    await expect(main(page).getByRole('link')).toHaveText(['Clients']);
    await page.getByRole('button', { name: 'New' }).click();
    await expect(page.getByRole('menuitem')).toHaveText(['Add a client']);
    await expectSound(page, { menu: true });

    await open(page, `/w/${OTHER}/leads`);
    await expect(page.getByRole('button', { name: 'New' })).toHaveCount(0);
});

test('a Brand workspace leads to its pages in the Vue application', async ({ page, api }) => {
    const account = new Account(api);
    account.workspaces = account.workspaces.map((workspace) => ({ ...workspace, kind: 'brand' }));
    await page.route('**/brand/home', (route) => route.fulfill({ contentType: 'text/html', body: '<h1>Vue</h1>' }));
    await open(page, `/w/${WORKSPACE}`, 'Brand pages are not here yet');
    await expect(main(page).getByRole('link')).toHaveCount(0);
    await expectSound(page);
    api.on('POST /workspace/select', 'post-workspace-select/csrf-expired');
    await page.getByRole('button', { name: 'Open the current WeavDash' }).click();
    await expect(page.getByRole('main').getByRole('alert')).toContainText('Please try again.');
    api.on('POST /workspace/select', 'post-workspace-select/success');
    await page.getByRole('button', { name: 'Open the current WeavDash' }).click();
    await expect(page).toHaveURL('/brand/home');
    expect(api.sent('POST /workspace/select').at(-1)?.postDataJSON()).toEqual({ org_id: WORKSPACE });
});

test('the width of the sidebar is remembered', async ({ page, api }) => {
    await page.setViewportSize({ width: 1440, height: 900 }); // a phone has no sidebar
    new Account(api);
    await open(page);
    await page.getByRole('button', { name: 'Make the sidebar narrow' }).click();
    await expectSound(page);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Make the sidebar wide' })).toBeVisible();
    // Nothing else is kept in the browser, apart from scroll positions.
    const kept = await page.evaluate(() => [Object.entries(localStorage), Object.keys(sessionStorage)]);
    expect(kept[0]).toEqual([['weavdash.sidebar', 'narrow']]);
    expect(kept[1]?.filter((key) => !String(key).startsWith('tsr-scroll-restoration'))).toEqual([]);
});

test('being offline is said, and goes away', async ({ page, context, api }) => {
    new Account(api);
    await open(page);
    await expect(page.locator('[data-row]').first()).toBeVisible();
    await context.setOffline(true);
    const notice = page.getByText('You are offline', { exact: true });
    await expect(notice).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'You are offline' })).toBeAttached();
    await expectSound(page);
    await page.addStyleTag({ content: '#main { min-height: 300vh }' });
    await page.evaluate(() => window.scrollTo(0, 900));
    await expect(notice).toBeInViewport({ ratio: 1 });
    await context.setOffline(false);
    await expect(notice).toHaveCount(0);
    await expect(page.getByRole('status').filter({ hasText: 'You are connected again' })).toBeAttached();
});

test('an unknown page inside a workspace leaves the shell in place', async ({ page, api }) => {
    new Account(api);
    await open(page, `/w/${WORKSPACE}/no/such/page`, 'Page not found');
    await expect(main(page)).toBeVisible();
    await expectSound(page);
    await page.getByRole('link', { name: 'Go to the start page' }).click();
    await expect(heading(page, 'Choose a workspace')).toBeFocused();
});
