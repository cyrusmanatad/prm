import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
    approvedBrand,
    fixture,
    isMobile,
    login,
    migrationFixture,
    mutate,
    openBrandHub,
    portalNavigation,
    smallTouchTargets,
    settleAnimations,
} from './helpers';

const noOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

async function check(page: Page, mobile: boolean): Promise<void> {
    expect(await noOverflow(page)).toBe(true);
    if (mobile) expect(await smallTouchTargets(page)).toEqual([]);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
}

test('Partner Home is a separate destination with real tasks, figures and the shared navigation', async ({
    page,
}, info) => {
    test.setTimeout(120_000);
    const mobile = isMobile(info);
    const email = `m1-browser-home-partner-${info.project.name}-${Date.now()}@example.test`;
    const workspace = fixture('seed-workspaces', email);
    await login(page, email);
    expect(await mutate(page, '/workspace/select', 'POST', { org_id: workspace.own })).toBe(200);
    const overdue = new Date(Date.now() - 3_600_000).toISOString();
    expect(
        await mutate(page, '/pipeline', 'POST', {
            brand_name: 'Tidewater Coffee',
            currency: 'PHP',
            value_minor: '1250000',
            next_action_due: overdue,
        }),
    ).toBe(201);
    expect(await mutate(page, '/reminders', 'POST', { title: 'Call Tidewater', due_at: overdue })).toBe(201);

    // The existing entry still lands on My leads; Home is reached from the navigation.
    await page.goto('/partner');
    await expect(page).toHaveURL(/\/partner\/leads$/);
    // The page title matches the navigation label; the greeting now lives on Home (D47).
    await expect(page.getByRole('heading', { level: 1, name: 'My leads', exact: true })).toBeVisible();
    let nav = await portalNavigation(page, 'Partner');
    await expect(nav.getByRole('link', { name: 'My leads', exact: true })).toHaveAttribute('aria-current', 'page');
    await nav.getByRole('link', { name: 'Home', exact: true }).click();
    await expect(page).toHaveURL(/\/partner\/home$/);
    if (mobile) await expect(page.getByRole('dialog', { name: 'Partner menu' })).not.toBeVisible();
    await expect(page).toHaveTitle(/^Home/);
    await expect(page.getByRole('heading', { level: 1, name: /^Good (morning|afternoon|evening), / })).toBeVisible();
    nav = await portalNavigation(page, 'Partner');
    await expect(nav.locator('[aria-current="page"]')).toHaveText('Home');
    await expect(nav.getByText('Autopilot', { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');

    // Needs attention: grouped by lead and day, overdue stated in text, each row opening its record.
    const tasks = page.getByRole('region', { name: 'Needs attention' });
    await expect(tasks.getByText(/^\d+ due$/)).toBeVisible();
    await expect(tasks.getByRole('heading', { name: /days? overdue|Overdue today/ }).first()).toBeVisible();
    await expect(tasks.getByText('Reminder · not linked to a lead')).toBeVisible();
    const dueLead = tasks.getByRole('link', { name: 'Open Tidewater Coffee', exact: true });
    await expect(dueLead).toHaveAttribute('href', /^\/partner\/leads\?entry=/);
    await tasks.getByRole('button', { name: /^Reminders/ }).click();
    await expect(dueLead).toHaveCount(0);
    await tasks.getByRole('button', { name: /^All/ }).click();
    await expect(dueLead).toBeVisible();

    // Figures, stages and activity are on one page beside the work; there are no view tabs.
    await expect(page.getByText('PHP 12,500.00').first()).toBeVisible();
    await expect(page.getByRole('img', { name: /^Leads by stage: Lead 1,/ })).toBeVisible();
    await expect(page.locator('.wd-home-stage-list li')).toHaveCount(7);
    await expect(page.getByRole('tab')).toHaveCount(0);
    await expect(page.getByText('Feed', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Recent activity' })).toContainText('Lead captured');
    await check(page, mobile);
    if (!mobile)
        for (const width of [1024, 1440, 1920]) {
            await page.setViewportSize({ width, height: 900 });
            expect(await noOverflow(page)).toBe(true);
        }

    await page.getByRole('link', { name: 'Tidewater Coffee', exact: true }).first().click();
    await expect(page).toHaveURL(/\/partner\/leads\?entry=/);
    await expect(page.getByRole('dialog')).toBeVisible();

    // The attention row opens the same lead.
    await page.goto('/partner/home');
    await page
        .getByRole('region', { name: 'Needs attention' })
        .getByRole('link', { name: 'Open Tidewater Coffee', exact: true })
        .click();
    await expect(page).toHaveURL(/\/partner\/leads\?entry=/);
    await expect(page.getByRole('dialog', { name: 'Tidewater Coffee', exact: true })).toBeVisible();
});

test('Professional Home sits beside the Professional Hub and keeps the drawer accessible', async ({ page }, info) => {
    test.setTimeout(120_000);
    const mobile = isMobile(info);
    const email = `m1-browser-professional-home-${info.project.name}-${Date.now()}@example.test`;
    migrationFixture('professional-fixture.php', email);
    await page.goto('/professional/login');
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password', { exact: true }).fill('browser-password-123');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    // Sign-in lands on Home (D47).
    await expect(page).toHaveURL(/\/professional\/home$/);
    await page.goto('/partner/home');
    await expect(page).toHaveURL(/\/professional\/home$/);
    await expect(page).toHaveTitle(/^Home/);
    await expect(page.getByRole('heading', { level: 1, name: /^Good (morning|afternoon|evening), / })).toBeVisible();
    await expect(page.getByText('Brand partnerships')).toHaveCount(0);
    await expect(
        page.getByRole('region', { name: /Publish your profile|Share your client inquiry link/ }),
    ).toBeVisible();
    await check(page, mobile);

    if (mobile) {
        const menu = page.getByRole('button', { name: 'Menu', exact: true });
        await menu.focus();
        await page.keyboard.press('Enter');
        const drawer = page.getByRole('dialog', { name: 'Professional menu' });
        await expect(drawer).toBeVisible();
        await expect(drawer.getByRole('link', { name: 'Home', exact: true })).toHaveAttribute('aria-current', 'page');
        await expect(drawer.getByRole('link', { name: 'Professional Hub', exact: true })).not.toHaveAttribute(
            'aria-current',
            'page',
        );
        // Focus stays in the drawer and the page behind does not scroll.
        for (let i = 0; i < 20; i++) await page.keyboard.press('Tab');
        expect(await drawer.evaluate((element) => element.contains(document.activeElement))).toBe(true);
        await settleAnimations(page);
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
        await page.keyboard.press('Escape');
        await expect(drawer).not.toBeVisible();
        await expect(menu).toBeFocused();
    } else {
        for (const width of [1024, 1440]) {
            await page.setViewportSize({ width, height: 900 });
            expect(await noOverflow(page)).toBe(true);
        }
        const sidebar = page.getByRole('navigation', { name: 'Professional tools', exact: true });
        await sidebar.getByRole('link', { name: 'Professional Hub', exact: true }).click();
        await expect(page).toHaveURL(/\/professional$/);
        await expect(page.getByRole('heading', { level: 1, name: 'Professional Hub' })).toBeVisible();
        await expect(sidebar.locator('[aria-current="page"]')).toHaveText('Professional Hub');
    }
});

test('Brand Home shows relationships and registrations with Payouts still unavailable', async ({ page }, info) => {
    test.setTimeout(120_000);
    const mobile = isMobile(info);
    const email = `m1-browser-home-brand-${info.project.name}-${Date.now()}@example.test`;
    fixture('seed', email);
    approvedBrand(email, 'Habi Home');
    await login(page, email);
    await openBrandHub(page, 'Habi Home');
    await expect(page).toHaveURL(/\/brand$/);
    await page.goto('/brand/home');
    await expect(page).toHaveTitle(/^Home/);
    await expect(page.getByRole('heading', { level: 1, name: /^Good (morning|afternoon|evening), / })).toBeVisible();
    await expect(page.getByRole('banner')).toContainText('Habi Home');
    await expect(page.getByRole('heading', { name: 'Active partners' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Registered leads', exact: true })).toBeVisible();
    await expect(page.getByRole('img', { name: /Registered leads by stage/ })).toHaveCount(0);
    await expect(page.getByText('Leads your partners register with you will appear here.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Open Partner hub' })).toHaveAttribute('href', '/brand');
    const nav = await portalNavigation(page, 'Brand');
    await expect(nav.getByRole('link', { name: 'Campaigns', exact: true })).toHaveAttribute('href', '/brand/campaigns');
    await expect(nav.getByRole('link', { name: 'Incentives', exact: true })).toHaveAttribute(
        'href',
        '/brand/incentives',
    );
    await expect(nav.getByRole('link', { name: 'Enablement', exact: true })).toHaveAttribute(
        'href',
        '/brand/enablement',
    );
    await expect(nav.getByText('Payouts', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Payouts', exact: true })).toHaveCount(0);
    await expect(nav.locator('.wd-soon-pill')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await check(page, mobile);
    if (!mobile) {
        // A long workspace name stays on one line in the header without widening the page.
        await page.setViewportSize({ width: 1024, height: 900 });
        expect(await noOverflow(page)).toBe(true);
    }
});
