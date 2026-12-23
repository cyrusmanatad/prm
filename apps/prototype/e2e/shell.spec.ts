import AxeBuilder from '@axe-core/playwright';
import { expect, test as base, type Page } from '@playwright/test';
import { doubleText, expectFits } from './fits';

/** Every test also proves that the page is quiet: no console problem, and no request that leaves the app. */
const test = base.extend<{ quiet: void }>({
    quiet: [
        async ({ page, baseURL }, use) => {
            const problems: string[] = [];
            page.on('console', (message) => {
                if (['error', 'warning'].includes(message.type())) problems.push(message.text());
            });
            page.on('pageerror', (error) => problems.push(error.message));
            page.on('request', (request) => {
                const files = ['document', 'script', 'stylesheet', 'font'];
                const local = request.url().startsWith(`${baseURL}/`) && files.includes(request.resourceType());
                if (!local && !request.url().startsWith('data:')) problems.push(request.url());
            });
            await page.emulateMedia({ reducedMotion: 'reduce' });
            await use();
            expect(problems).toEqual([]);
        },
        { auto: true },
    ],
});

async function open(page: Page, address: string) {
    await page.goto(address);
    await expect(page.locator('#main h1')).toBeAttached();
}

async function expectNoViolations(page: Page, except: string[] = []) {
    await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
    const { violations } = await new AxeBuilder({ page }).disableRules(except).analyze();
    expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ html }) => html).join(' | ')}`)).toEqual([]);
}

const heading = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name });

const main = (page: Page) => page.getByRole('navigation', { name: 'Main' });

for (const experience of ['partner', 'brand', 'professional']) {
    for (const home of ['queue', 'balanced']) {
        test(`${experience}, ${home}: Home has no axe violation and fits the screen`, async ({ page }) => {
            await open(page, `/${experience}/home?data=busy&home=${home}`);
            await expect(page.getByRole('heading', { name: /by stage$/ })).toBeVisible();
            await expectNoViolations(page);
            await expectFits(page);
        });
    }
}

for (const [name, query, text] of [
    ['empty', 'data=empty', /^Start with one/],
    ['error', 'state=error', 'Home did not load'],
    ['ended', 'state=paused&nav=rail&accent=burgundy', /^This workspace is suspended$|waiting$/],
] as const) {
    test(`${name}: every experience says so, without axe violations`, async ({ page }) => {
        for (const experience of ['partner', 'brand', 'professional']) {
            await open(page, `/${experience}/home?${query}`);
            await expect(heading(page, text)).toBeVisible();
            await expectNoViolations(page);
            await expectFits(page);
        }
        if (name === 'ended') {
            await expect(page.getByRole('note')).toContainText('Your subscription has ended.');
            await expect(page.getByRole('button', { name: 'New' })).toHaveCount(0);
        }
    });
}

test('a suspended workspace shows none of its pages, and a role that cannot decide is told so', async ({ page }) => {
    for (const address of ['/partner/leads', '/brand/rewards/w1', '/partner/home?role=viewer&home=balanced']) {
        await open(page, `${address}${address.includes('?') ? '&' : '?'}state=paused`);
        await expect(heading(page, 'This workspace is suspended')).toBeVisible();
        await expect(page.getByRole('note')).toHaveCount(0);
    }
    for (const role of ['manager', 'member', 'viewer']) {
        for (const home of ['queue', 'balanced']) {
            await open(page, `/brand/home?role=${role}&home=${home}`);
            await expect(page.getByRole('note')).toContainText('An owner or admin decides');
        }
    }
    await open(page, '/brand/home');
    await expect(page.getByRole('note')).toHaveCount(0);
    await open(page, '/partner/leads/new?role=viewer');
    await expect(heading(page, 'You cannot add to Leads')).toBeVisible();
});

test('loading is announced, and an error leads back to the content', async ({ page }) => {
    await open(page, '/partner/home?state=loading');
    await expect(page.getByRole('status').filter({ hasText: 'Loading Home' })).toBeAttached();
    await expectNoViolations(page);
    await open(page, '/partner/home?state=error');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(heading(page, 'Seven things need you')).toBeFocused();
    await expect(page).toHaveURL('/partner/home');
});

test('tablet widths have no sideways scrolling, and names under the icons', async ({ page }, { project }) => {
    test.slow();
    for (const width of [768, 1024]) {
        await page.setViewportSize({ width, height: 900 });
        for (const experience of ['partner', 'brand', 'professional']) {
            for (const view of ['home=queue', 'home=balanced', 'nav=rail']) {
                await open(page, `/${experience}/home?data=busy&${view}`);
                await expectFits(page);
            }
        }
        if (project.name === 'desktop') {
            await open(page, '/partner/home');
            const name = main(page).getByText('Follow-ups', { exact: true });
            await expect(name).toBeVisible();
            await expectNoViolations(page);
        }
    }
});

for (const nav of ['sidebar', 'rail']) {
    test(`${nav}: the keyboard reaches a page, and its heading gets the focus`, async ({ page }, { project }) => {
        await open(page, `/partner/home?nav=${nav}`);
        await page.keyboard.press('Tab');
        const skip = page.getByRole('link', { name: 'Skip to content' });
        await expect(skip).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(page.locator('#main')).toBeFocused();

        const link = main(page).getByRole('link', { name: 'Leads' });
        await link.focus();
        await page.keyboard.press('Enter');
        await expect(heading(page, 'Leads')).toBeFocused();
        await expect(page).toHaveTitle('Leads · Mara Linde Studio · WeavDash prototype');
        await expect(link).toHaveAttribute('aria-current', 'page');
        await expect(page).toHaveURL(nav === 'rail' ? '/partner/leads?nav=rail' : '/partner/leads');
        await expectNoViolations(page);

        if (project.name === 'desktop') {
            for (const [name, shows] of [
                ['Contacts', 'Contacts'],
                ['Follow-ups', 'Follow-ups'],
                ['Onboarding', 'Onboarding'],
                ['Brands', 'Brands'],
                ['Media kit', 'Media kit'],
                ['Money', 'Invoices'],
                ['Payments', 'Payments'],
            ] as const) {
                // In the wide sidebar Money only folds its lists open; in the rail it leads to the first one.
                if (name === 'Money' && nav === 'sidebar') {
                    await main(page).getByRole('button', { name: 'Money' }).click();
                    await main(page).getByRole('link', { name: 'Invoices' }).click();
                } else await main(page).getByRole('link', { name, exact: true }).click();
                await expect(heading(page, shows)).toBeVisible();
            }
            await expect(main(page).getByRole('link', { name: 'Payments' })).toHaveAttribute('aria-current', 'page');
            await expect(main(page).getByRole('link', { name: 'Invoices' })).not.toHaveAttribute('aria-current');
            await main(page).getByRole('link', { name: 'Settings' }).click();
            await expect(heading(page, 'Settings')).toBeVisible();
        }
        await page.goBack();
        await expect(heading(page, project.name === 'desktop' ? 'Payments' : 'Seven things need you')).toBeVisible();
    });

    test(`${nav}: the workspace switcher opens another workspace`, async ({ page }) => {
        await open(page, `/partner/home?nav=${nav}`);
        await page.getByRole('button', { name: 'Workspace: Mara Linde Studio Partner' }).focus();
        await page.keyboard.press('Enter');
        const choice = (name: string) => page.getByRole('menuitemradio', { name });
        await expect(choice('Mara Linde Studio')).toBeChecked();
        await expectNoViolations(page, ['region']);
        await choice('Brindlecote Ceramics').click();
        await expect(heading(page, 'Four decisions are waiting')).toBeFocused();
        await page.getByRole('button', { name: 'Workspace: Brindlecote Ceramics Brand' }).click();
        await choice('Slow Table Letters').click();
        await expect(page).toHaveURL(/\/partner\/home\?.*workspace=slow-table/);
        await expect(page.getByRole('button', { name: 'Workspace: Slow Table Letters Partner' })).toBeVisible();
    });
}

test('the sidebar becomes narrow and keeps its names', async ({ page }, { project }) => {
    await open(page, '/partner/home');
    const narrow = page.getByRole('button', { name: 'Make the sidebar narrow' });
    if (project.name === 'phone') {
        await expect(narrow).toHaveCount(0);
        return;
    }
    const name = main(page).getByText('Follow-ups', { exact: true });
    const sidebar = async () => (await main(page).boundingBox())?.width ?? 0;
    expect(await sidebar()).toBeGreaterThan(200);
    await narrow.click();
    await expect(page.getByRole('button', { name: 'Make the sidebar wide' })).toBeFocused();
    expect(await sidebar()).toBeLessThan(100);
    await expect(name).toBeVisible();
    await page.getByRole('button', { name: 'Workspace: Mara Linde Studio Partner' }).focus();
    await expectNoViolations(page, ['region']);
});

test('a menu that leads to the current page gives the focus back', async ({ page }, { project }) => {
    await open(page, '/partner/home');
    const opener = page.getByRole('button', { name: 'Go to or create' });
    await opener.click();
    await page.getByRole('option', { name: 'Home' }).click();
    await expect(opener).toBeFocused();

    await open(page, '/partner/settings');
    const create = page.getByRole('button', { name: 'New' });
    await create.click();
    await page.getByRole('menuitem', { name: 'Add a lead' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add a lead' });
    await expect(dialog, 'adding a lead stays on the page that is open').toBeVisible();
    await expect(page).toHaveURL('/partner/settings');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(create).toBeFocused();

    await open(page, '/partner/leads/new');
    await expect(page.getByRole('dialog', { name: 'Add a lead' }), 'an old link opens the dialog').toBeVisible();
    await expect(page).toHaveURL('/partner/leads');

    await open(page, '/partner/settings');
    const workspace = page.getByRole('button', { name: 'Workspace: Mara Linde Studio Partner' });
    await workspace.click();
    await page.getByRole('menuitem', { name: 'Manage workspaces' }).click();
    await expect(workspace).toBeFocused();
    const last = page.getByRole('button', { name: project.name === 'phone' ? 'More' : 'Account: Mara Linde' });
    await last.click();
    const settings = { name: 'Settings' };
    await (
        project.name === 'phone'
            ? page.getByRole('dialog').getByRole('link', settings)
            : page.getByRole('menuitem', settings)
    ).click();
    await expect(last).toBeFocused();
});

test('the command menu finds, runs and gives the focus back', async ({ page }) => {
    await open(page, '/partner/home');
    const opener = page.getByRole('button', { name: 'Go to or create' });
    await opener.click();
    const field = page.getByRole('combobox', { name: 'Go to or create' });
    const active = page.getByRole('option', { selected: true });
    await expect(field).toBeFocused();
    await expect(active).toHaveText('Home');
    await expect(field).toHaveAttribute('aria-activedescendant', (await active.getAttribute('id')) ?? '');
    await expectNoViolations(page);

    await page.keyboard.press('ArrowUp');
    await expect(active).toContainText('Brindlecote Ceramics');
    await page.keyboard.press('Escape');
    await expect(opener).toBeFocused();

    await page.keyboard.press('Control+k');
    await field.fill('zebra');
    await expect(page.getByRole('option')).toHaveCount(0);
    await expect(page.getByRole('status').filter({ hasText: 'No page, action or lead matches “zebra”' })).toBeVisible();
    await expectNoViolations(page);
    await field.fill('onboard');
    await expect(page.getByRole('option')).toHaveText(['Onboarding', 'Start onboarding']);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: 'Start onboarding' })).toBeVisible();
    await expect(page, 'starting onboarding stays on the page that is open').not.toHaveURL(/onboarding/);
});

test('on a phone the sheet holds what the bar does not', async ({ page }, { project }) => {
    await open(page, '/partner/home');
    const more = page.getByRole('button', { name: 'More' });
    if (project.name === 'desktop') {
        await expect(more).toHaveCount(0);
        return;
    }
    await expect(main(page).getByRole('link')).toHaveText(['Home', 'Leads', 'Contacts', 'Follow-ups']);
    await more.tap();
    const sheet = page.getByRole('dialog', { name: 'More' });
    await expect(sheet.getByRole('link')).toHaveText(['Onboarding', 'Brands', 'Media kit', 'Settings', 'Sign out']);
    await expect(sheet.getByRole('button', { name: 'Money' })).toHaveAttribute('aria-expanded', 'false');
    await expectNoViolations(page);
    await page.keyboard.press('Escape');
    await expect(more).toBeFocused();
    await more.tap();
    await sheet.getByRole('button', { name: 'Money' }).tap();
    await sheet.getByRole('link', { name: 'Invoices' }).tap();
    await expect(sheet).toBeHidden();
    await expect(heading(page, 'Invoices')).toBeFocused();
    await more.tap();
    await sheet.getByRole('link', { name: 'Payments' }).tap();
    await expect(heading(page, 'Payments')).toBeFocused();
    await expectFits(page);
});

test('the row of Money folds its lists open and closed, and they open by themselves where they are shown', async ({
    page,
}, { project }) => {
    // The phone has them in the sheet.
    if (project.name === 'phone') return;
    await open(page, '/partner/leads');
    const payments = main(page).getByRole('link', { name: 'Payments' });
    const fold = main(page).getByRole('button', { name: 'Money' });
    await expect(payments).toHaveCount(0);
    await expect(fold).toHaveAttribute('aria-expanded', 'false');
    await fold.click();
    await expect(fold).toHaveAttribute('aria-expanded', 'true');
    await expect(page, 'the row leads nowhere itself').toHaveURL('/partner/leads');
    await expect(fold).toBeFocused();
    await payments.click();
    await expect(heading(page, 'Payments')).toBeVisible();
    await expect(payments).toHaveAttribute('aria-current', 'page');
    await fold.click();
    await expect(payments).toHaveCount(0);
    await expect(fold).toHaveAttribute('aria-expanded', 'false');
    await page.locator('#main').getByRole('link', { name: /^€/ }).first().click();
    await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toContainText('Payments');
    await main(page).getByRole('link', { name: 'Leads' }).click();
    await expect(fold, 'closed outside Money').toHaveAttribute('aria-expanded', 'false');
    await fold.press('Enter');
    await main(page).getByRole('link', { name: 'Invoices' }).click();
    await expect(heading(page, 'Invoices')).toBeVisible();
    await expect(fold, 'open inside Money').toHaveAttribute('aria-expanded', 'true');
    await expectNoViolations(page);
});

test('the command menu offers the pages visited lately first, and forgets them once something is typed', async ({
    page,
}, { project }) => {
    // The same menu, reached the same way.
    if (project.name === 'phone') return;
    await open(page, '/partner/leads');
    await page.locator('#main').getByRole('link', { name: 'Fernhollow' }).first().click();
    await expect(heading(page, 'Fernhollow')).toBeVisible();
    await main(page).getByRole('button', { name: 'Money' }).click();
    await main(page).getByRole('link', { name: 'Payments' }).click();
    await expect(heading(page, 'Payments')).toBeVisible();
    await main(page).getByRole('link', { name: 'Contacts' }).click();
    await page.keyboard.press('Control+k');
    const recent = page.getByRole('group', { name: 'Recent' }).getByRole('option');
    await expect(recent, 'newest first, without the page that is open').toHaveText([
        'Payments — Money',
        'Fernhollow — Leads',
        'Leads',
    ]);
    await expect(page.getByRole('option', { selected: true })).toHaveText('Payments — Money');
    await page.getByRole('combobox', { name: 'Go to or create' }).fill('fern');
    await expect(page.getByRole('group', { name: 'Recent' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Esc: close' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('finishing a reminder moves the focus on, and can be undone', async ({ page }) => {
    await open(page, '/partner/home');
    await page.getByRole('button', { name: 'Mark done: Ask for the studio address' }).click();
    await expect(heading(page, 'Six things need you')).toBeVisible();
    const next = page.getByRole('link', { name: 'Renew the equipment insurance', exact: true });
    await expect(next).toBeFocused();
    const dismiss = page.getByRole('button', { name: 'Dismiss' });
    const place = () => page.evaluate(() => window.scrollY);
    const before = await place();
    await dismiss.click();
    await expect(dismiss).toHaveCount(0);
    await expect(next).toBeFocused();
    expect(await place(), 'the page does not jump').toBe(before);

    await page.getByRole('button', { name: 'Mark done: Renew the equipment insurance' }).click();
    const undo = page.getByRole('button', { name: 'Undo' });
    expect(
        await undo.evaluate((button) => {
            const row = document.querySelector('[data-queue-item]')!;
            return Boolean(button.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING);
        }),
        'the message comes before the queue',
    ).toBe(true);
    await undo.click();
    await expect(heading(page, 'Six things need you')).toBeVisible();
    await expect(next).toBeFocused();
});

test('moving one thing of a lead leaves the other, and both say what they move', async ({ page }) => {
    await open(page, '/partner/home');
    const rows = page.getByRole('link', { name: 'Fernhollow', exact: true }).and(page.locator('[data-queue-item] a'));
    await expect(rows).toHaveCount(2);
    await page.getByRole('button', { name: 'Move to a later day: “Send the revised rate card”' }).click();
    await page.getByRole('menuitem', { name: 'In three days' }).click();
    await expect(
        page.getByRole('status').filter({ hasText: '“Send the revised rate card” moved to Sun 20 Dec.' }),
    ).toBeAttached();
    await expect(rows).toHaveCount(1);
    await expect(heading(page, 'Six things need you')).toBeVisible();
    await expect(page.locator('[data-queue-item="marrowby-tea"] a').first()).toBeFocused();
    await expectNoViolations(page);
});

test('showing more goes to the first new row, and record links are large enough for a finger', async ({ page }) => {
    await open(page, '/partner/home?data=busy&home=balanced');
    const rows = page.locator('[data-queue-item]');
    await expect(rows).toHaveCount(6);
    await page.getByRole('button', { name: /^Show \d+ more$/ }).click();
    await expect(rows.nth(6).locator('a').first()).toBeFocused();

    await open(page, '/partner/home');
    const links = page.getByRole('region', { name: 'Leads, last change first' }).getByRole('listitem');
    for (const row of await links.all()) {
        const box = (await row.boundingBox())!;
        expect(box.height).toBeGreaterThanOrEqual(44);
    }
    await links.last().click({ position: { x: 5, y: 5 } });
    await expect(page).toHaveURL('/partner/leads/marrowby-tea');
});

test('the control panel changes the view and keeps it in the address', async ({ page }) => {
    await open(page, '/partner/money');
    const panel = page.getByRole('complementary', { name: 'Prototype controls' });
    const choose = (name: string) => panel.getByText(name, { exact: true }).click();
    await panel.getByRole('button', { name: 'Change view' }).click();
    await choose('Viewer');
    await expect(heading(page, 'Only the owner opens Money')).toBeVisible();
    await choose('Burgundy');
    await expect(page.locator('html')).toHaveAttribute('data-appearance', 'burgundy');
    await choose('Professional');
    await expect(page).toHaveURL('/professional/home?role=viewer&accent=burgundy');
    await expect(page.getByRole('note')).toContainText('You are a viewer here.');
    await expectNoViolations(page);
    await expectFits(page);
    await page.reload();
    await expect(page.getByRole('note')).toBeVisible();
});

test('the start page offers both directions, and an unknown address says so', async ({ page }) => {
    await page.goto('/');
    await expectNoViolations(page);
    await expectFits(page);
    await doubleText(page);
    await expectFits(page);
    await page.getByRole('link', { name: 'Brand: Balanced' }).click();
    await expect(page).toHaveURL('/brand/home?home=balanced');
    await expect(page.getByRole('heading', { name: 'Partners, last active first' })).toBeVisible();
    for (const address of ['/nobody/home', '/brand/money']) {
        await page.goto(address);
        await expect(heading(page, 'Page not found')).toBeVisible();
    }
});
