import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
    approvedBrand,
    fixture,
    isMobile,
    login,
    mutate,
    openBrandHub,
    settleAnimations,
    smallTouchTargets,
} from './helpers';

const noOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const box = async (page: Page, selector: string) => (await page.locator(selector).first().boundingBox())!;
const searchButton = (page: Page) =>
    page.getByRole('banner').getByRole('button', { name: 'Search or go to', exact: true });
const commandDialog = (page: Page) =>
    page.getByRole('dialog', { name: 'Search, go to a page or start something new', exact: true });
const commandField = (page: Page) =>
    commandDialog(page).getByRole('combobox', { name: 'Search or go to', exact: true });
const command = (page: Page, group: string, name: string) =>
    commandDialog(page).getByRole('group', { name: group, exact: true }).getByRole('option', { name, exact: true });

/** Opens the command dialog from the header and checks it at the current width. */
async function openCommands(page: Page, mobile: boolean): Promise<void> {
    await searchButton(page).click();
    await expect(commandField(page)).toBeFocused();
    await settleAnimations(page);
    expect((await new AxeBuilder({ page }).include('[role=dialog]').analyze()).violations).toEqual([]);
    expect(await noOverflow(page)).toBe(true);
    if (!mobile) return;
    const dialog = commandDialog(page);
    for (const target of await dialog.getByRole('option').or(dialog.getByRole('button')).all())
        expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
}

test('Partner header: search button after the branding, workspace beside the avatar', async ({ page }, info) => {
    test.setTimeout(150_000);
    const mobile = isMobile(info);
    const email = `m1-browser-header-${info.project.name}-${Date.now()}@example.test`;
    const workspace = fixture('seed-workspaces', email);
    await login(page, email);
    expect(await mutate(page, '/workspace/select', 'POST', { org_id: workspace.own })).toBe(200);
    expect(
        await mutate(page, '/pipeline', 'POST', {
            brand_name: 'Tidewater Coffee',
            currency: 'PHP',
            value_minor: '1250000',
        }),
    ).toBe(201);
    await page.goto('/partner/home');

    const header = page.getByRole('banner');
    const search = searchButton(page);
    const account = header.getByRole('button', { name: /^Account menu: Role test workspace\s+BC$/ });
    await expect(search).toBeVisible();
    await expect(account).toBeVisible();
    await expect(account.locator('.wd-account-workspace')).toHaveText('Role test workspace');
    // The masthead keeps the experience; the workspace name is not repeated there.
    await expect(header.locator('.wd-portal-masthead')).not.toContainText('Role test workspace');
    await expect(search).toHaveAttribute('aria-haspopup', 'dialog');
    await expect(search).toHaveCSS('background-color', 'rgba(255, 255, 255, 0.14)');
    await expect(search).toHaveCSS('color', 'rgb(255, 255, 255)');

    const masthead = await box(page, '.wd-portal-masthead');
    const field = await box(page, '.wd-portal-search');
    const trigger = (await account.boundingBox())!;
    if (!mobile) {
        // One row: branding, then search growing into the middle (≤720px), then the account on the right.
        expect(field.x).toBeGreaterThan(masthead.x + masthead.width);
        expect(field.x - (masthead.x + masthead.width)).toBeLessThan(40);
        expect(field.width).toBeLessThanOrEqual(720);
        expect(field.width).toBeGreaterThan(400);
        expect(trigger.x).toBeGreaterThan(field.x + field.width);
        expect(Math.abs(field.y + field.height / 2 - (trigger.y + trigger.height / 2))).toBeLessThan(2);
    } else {
        // Phones: Menu and branding first; search and the account share the second row in desktop order.
        expect(field.y).toBeGreaterThanOrEqual(masthead.y + masthead.height);
        expect(Math.abs(field.y + field.height / 2 - (trigger.y + trigger.height / 2))).toBeLessThan(2);
        expect(trigger.x).toBeGreaterThan(field.x + field.width);
        expect(field.width).toBeGreaterThan(120);
        expect(await smallTouchTargets(page)).toEqual([]);
    }
    expect(field.height).toBeGreaterThanOrEqual(44);
    expect(await noOverflow(page)).toBe(true);
    expect((await new AxeBuilder({ page }).include('header').analyze()).violations).toEqual([]);

    // The account button opens the same account menu; it does not switch workspaces itself.
    await account.click();
    const menu = page.getByRole('menu');
    await expect(menu.getByRole('menuitem', { name: 'Workspace / Account security' })).toBeVisible();
    await expect(menu.getByRole('menuitem', { name: 'Appearance' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(account).toBeFocused();

    // No page matches a lead's name, so Enter searches My leads, whose own filter then holds the text.
    await search.click();
    await commandField(page).fill('Tidewater');
    await expect(command(page, 'Search', 'Search leads for “Tidewater”')).toHaveAttribute('aria-selected', 'true');
    await commandField(page).press('Enter');
    await expect(page).toHaveURL(/\/partner\/leads\?q=Tidewater$/);
    await expect(commandDialog(page)).toHaveCount(0);
    await expect(page.getByRole('searchbox', { name: 'Search brands', exact: true })).toHaveValue('Tidewater');

    // Switching workspace updates the label from the server, never a stale value.
    expect(await mutate(page, '/workspaces', 'POST', { name: 'Second header studio' })).toBe(201);
    await page.goto('/partner/home');
    await expect(
        page.getByRole('banner').getByRole('button', { name: /^Account menu: Second header studio\s+BC$/ }),
    ).toBeVisible();
    await expect(page.getByRole('banner')).not.toContainText('Role test workspace');

    // Long names truncate inside the button without overflowing the header.
    const longName = 'An exceptionally long creative studio workspace name for truncation';
    expect(await mutate(page, '/workspaces', 'POST', { name: longName })).toBe(201);
    for (const width of mobile ? [390, 320] : [1440, 1024, 768]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto('/partner/home');
        const label = page.getByRole('banner').locator('.wd-account-workspace');
        await expect(label).toHaveAttribute('title', longName);
        expect(await label.evaluate((node) => node.scrollWidth > node.clientWidth)).toBe(true);
        expect(await noOverflow(page)).toBe(true);
    }
});

test('Partner command dialog: opens by click and Ctrl+K, goes to pages and adds a lead', async ({ page }, info) => {
    test.setTimeout(120_000);
    const email = `m1-browser-commands-${info.project.name}-${Date.now()}@example.test`;
    const workspace = fixture('seed-workspaces', email);
    await login(page, email);
    expect(await mutate(page, '/workspace/select', 'POST', { org_id: workspace.own })).toBe(200);
    await page.goto('/partner/home');

    await openCommands(page, isMobile(info));
    await expect(commandDialog(page).getByRole('listbox', { name: 'Pages and actions', exact: true })).toBeVisible();
    await expect(command(page, 'Create', 'Add a lead')).toBeVisible();
    await expect(command(page, 'Workspace', 'Switch workspace')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(commandDialog(page)).toHaveCount(0);
    await expect(searchButton(page)).toBeFocused();

    await page.keyboard.press('Control+k');
    await expect(commandField(page)).toBeFocused();
    await commandDialog(page).getByRole('button', { name: 'Esc: close', exact: true }).click();
    await expect(commandDialog(page)).toHaveCount(0);

    await searchButton(page).click();
    await command(page, 'Go to', 'Campaigns').click();
    await expect(page).toHaveURL(/\/partner\/campaigns$/);

    // Add a lead opens the form from another page, and again when My leads is already open.
    const addLead = page.getByRole('dialog', { name: 'Add lead', exact: true });
    for (const start of ['/partner/home', '/partner/leads']) {
        await page.goto(start);
        for (let time = 0; time < 2; time += 1) {
            await searchButton(page).click();
            await command(page, 'Create', 'Add a lead').click();
            await expect(page).toHaveURL(/\/partner\/leads\?create=1$/);
            await expect(addLead).toBeVisible();
            await addLead.getByRole('button', { name: 'Close add lead', exact: true }).click();
            await expect(addLead).toBeHidden();
        }
    }
});

test('Brand keeps its white header, and has the workspace label and the search button', async ({ page }, info) => {
    test.setTimeout(120_000);
    const email = `m1-browser-header-brand-${info.project.name}-${Date.now()}@example.test`;
    fixture('seed', email);
    approvedBrand(email, 'Header Brand');
    await login(page, email);
    await openBrandHub(page, 'Header Brand');
    const header = page.getByRole('banner');
    await expect(header).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(searchButton(page)).toBeVisible();
    const account = header.getByRole('button', { name: /^Account menu: Header Brand\s+BC$/ });
    await expect(account).toBeVisible();
    await expect(account).toHaveCSS('color', 'rgb(34, 26, 38)');
    expect(await noOverflow(page)).toBe(true);
    expect((await new AxeBuilder({ page }).include('header').analyze()).violations).toEqual([]);

    // Search, Invite and the account fit beside each other on phones.
    const widths = isMobile(info) ? [390, 320] : [1440];
    for (const width of widths) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto('/brand');
        const invite = header.getByRole('button', { name: '+ Invite partners', exact: true });
        await expect(invite).toBeVisible();
        const field = (await searchButton(page).boundingBox())!;
        expect(field.width).toBeGreaterThanOrEqual(44);
        expect(field.x + field.width).toBeLessThanOrEqual((await invite.boundingBox())!.x);
        expect(await header.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
        expect(await noOverflow(page)).toBe(true);
    }

    await openCommands(page, isMobile(info));
    await expect(command(page, 'Go to', 'Partner hub')).toBeVisible();
    await expect(commandDialog(page).getByRole('group', { name: 'Create', exact: true })).toHaveCount(0);
    await commandField(page).fill('Tidewater');
    await expect(command(page, 'Search', 'Search lead registrations for “Tidewater”')).toBeVisible();
    await command(page, 'Search', 'Search partners for “Tidewater”').click();
    await expect(page).toHaveURL(/\/brand\?q=Tidewater$/);
    await expect(page.getByRole('searchbox', { name: 'Search partners by name', exact: true })).toHaveValue(
        'Tidewater',
    );
});
