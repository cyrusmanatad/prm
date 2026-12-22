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

const column = (page: Page, stage: string) => page.getByRole('region', { name: new RegExp(`^${stage}, \\d+$`) });
const card = (page: Page, id: string) => page.locator(`#main [data-lead="${id}"]`);
const said = (page: Page, text: string | RegExp) => page.getByRole('status').filter({ hasText: text });
const alert = (page: Page, text: string | RegExp) => page.getByRole('alert').filter({ hasText: text });

async function moveByMenu(page: Page, name: string, stage: string) {
    await page.getByRole('button', { name: `Move ${name}` }).click();
    await page.getByRole('menuitemradio', { name: stage }).click();
}

for (const [name, address] of [
    ['board', '/partner/leads?data=busy'],
    ['table', '/professional/clients?data=busy&view=table'],
    ['registered leads', '/brand/leads?data=busy'],
    ['registered leads on a board', '/brand/leads?view=board'],
    ['record', '/partner/leads/pellwick-paper'],
    ['registered lead', '/brand/leads/reg-1'],
    ['form', '/professional/clients/new?plan=full'],
    ['empty list', '/partner/leads?data=empty'],
    ['failed list', '/partner/leads?state=error'],
    ['no result', '/partner/leads?q=zebra'],
] as const) {
    test(`${name}: no axe violation, and it fits at every width`, async ({ page }, { project }) => {
        await open(page, address);
        await expectNoViolations(page);
        await expectFits(page);
        if (project.name === 'phone') {
            await doubleText(page);
            await expectFits(page);
            return;
        }
        for (const width of [390, 768, 1024]) {
            await page.setViewportSize({ width, height: 900 });
            await expectFits(page);
        }
    });
}

test('the board shows all five columns, or one stage at a time', async ({ page }) => {
    await open(page, '/partner/leads');
    for (const width of [1024, 1180, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        const last = column(page, 'Active');
        await expect(last).toBeVisible();
        const box = (await last.boundingBox())!;
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        await expectFits(page);
    }
    await page.setViewportSize({ width: 900, height: 900 });
    await expect(column(page, 'Active')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Next stage: Pitched' })).toBeVisible();
});

for (const trouble of ['fails', 'conflict'] as const) {
    test(`the focus stays with a lead on the board when its move ${trouble === 'fails' ? 'fails' : 'meets another one'}`, async ({
        page,
    }) => {
        await page.setViewportSize({ width: 1440, height: 900 });
        await open(page, `/partner/leads?save=${trouble}`);
        const menu = page.getByRole('button', { name: 'Move Fernhollow' });
        await moveByMenu(page, 'Fernhollow', 'Active');
        const [title, place, again] =
            trouble === 'fails'
                ? ['Fernhollow is still in Pitched', 'Pitched', 'Try again']
                : ['Fernhollow is now in Negotiating', 'Negotiating', 'Move to Active'];
        await expect(alert(page, title)).toBeVisible();
        await expect(column(page, place).getByRole('button', { name: 'Move Fernhollow' })).toBeFocused();
        await page.getByRole('button', { name: again }).click();
        await expect(said(page, 'Fernhollow moved to Active.')).toBeAttached();
        await expect(column(page, 'Active').locator(menu)).toBeFocused();
        await page.getByRole('button', { name: 'Move back' }).click();
        await expect(said(page, `Fernhollow moved to ${place}.`)).toBeAttached();
        await expect(column(page, place).locator(menu)).toBeFocused();
    });
}

test('a lead moves by its menu, keeps the focus, and moves back', async ({ page }, { project }) => {
    await open(page, '/partner/leads?stage=pitched');
    await moveByMenu(page, 'Fernhollow', 'Negotiating');
    await expect(said(page, 'Fernhollow moved to Negotiating.')).toBeAttached();
    await expect(card(page, 'hushwood-sound').getByRole('link'), 'the next row has the focus').toBeFocused();
    await expectNoViolations(page);
    await page.getByRole('button', { name: 'Move back' }).click();
    await expect(card(page, 'fernhollow')).toBeVisible();

    if (project.name === 'phone') return;
    await open(page, '/partner/leads');
    await moveByMenu(page, 'Fernhollow', 'Onboarded');
    await expect(column(page, 'Onboarded').getByRole('button', { name: 'Move Fernhollow' })).toBeFocused();
    await expect(said(page, 'This does not send the onboarding form.')).toBeAttached();
    await moveByMenu(page, 'Fernhollow', 'Lost');
    await expect(said(page, 'Its value no longer counts in your totals.')).toBeAttached();
    await expect(page.getByText('13 open leads worth €11,620 and US$2,300. 3 lost.')).toBeVisible();
});

test('a lead moves with the keyboard, and each step is announced', async ({ page }, { project }) => {
    await open(page, '/partner/leads');
    if (project.name === 'phone') {
        // One stage at a time: there is no column to drag to, so the keyboard uses the menu.
        await expect(page.getByRole('button', { name: /^Drag / })).toHaveCount(0);
        await page.getByRole('button', { name: 'Move Marrowby Tea' }).focus();
        await page.keyboard.press('Enter');
        await expect(page.getByRole('menuitemradio', { name: 'Lead', exact: true })).toBeFocused();
        await page.keyboard.press('ArrowDown');
        await expect(page.getByRole('menuitemradio', { name: 'Pitched' })).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(said(page, 'Marrowby Tea moved to Pitched.')).toBeAttached();
        return;
    }
    const grip = card(page, 'fernhollow').getByRole('button', { name: 'Drag Fernhollow' });
    await grip.focus();
    await page.keyboard.press('Space');
    await expect(said(page, 'Fernhollow is over Pitched.')).toBeAttached();
    await page.keyboard.press('ArrowRight');
    await expect(said(page, 'Fernhollow is over Negotiating.')).toBeAttached();
    await page.keyboard.press('Escape');
    await expect(grip).toBeFocused();
    await expect(column(page, 'Pitched').locator('[data-lead="fernhollow"]')).toBeVisible();

    await page.keyboard.press('Space');
    await expect(said(page, 'Fernhollow is over Pitched.')).toBeAttached();
    for (const stage of ['Negotiating', 'Onboarded', 'Active', 'Repeat Client', 'Lost']) {
        await page.keyboard.press('ArrowRight');
        await expect(said(page, `Fernhollow is over ${stage}.`)).toBeAttached();
    }
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect(said(page, 'Fernhollow is over Active.')).toBeAttached();
    await page.keyboard.press('Space');
    await expect(column(page, 'Active').locator('[data-lead="fernhollow"]')).toBeVisible();
    await expect(grip).toBeFocused();
    await expect(said(page, 'Fernhollow moved to Active.')).toBeAttached();
});

test('a lead moves with the mouse, also to a stage without a column', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, '/partner/leads');
    const drag = async (
        id: string,
        over: string,
        to: () => Promise<{ x: number; y: number; width: number; height: number } | null>,
    ) => {
        const from = (await card(page, id).boundingBox())!;
        await page.mouse.move(from.x + 20, from.y + 15);
        await page.mouse.down();
        await page.mouse.move(from.x + 60, from.y + 60, { steps: 4 });
        const target = (await to())!;
        await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 8 });
        await expect(said(page, over)).toBeAttached();
        await page.mouse.up();
    };
    await drag('fernhollow', 'Fernhollow is over Active.', () => column(page, 'Active').boundingBox());
    await expect(column(page, 'Active').locator('[data-lead="fernhollow"]')).toBeVisible();
    await expect(page, 'a drag is not a click').toHaveURL('/partner/leads');
    await drag('hushwood-sound', 'Hushwood Sound is over Lost.', async () => {
        const dock = page.locator('.fixed').getByText('Lost');
        await dock.waitFor();
        return dock.boundingBox();
    });
    await expect(said(page, 'Hushwood Sound moved to Lost.')).toBeAttached();
    await expect(page.getByRole('link', { name: /^Lost/ })).toContainText('3');
});

test('a lead moves by touch after a long press', async ({ page }) => {
    // A tablet: a phone has one stage at a time.
    await page.setViewportSize({ width: 1180, height: 900 });
    await open(page, '/partner/leads');
    const from = (await card(page, 'marrowby-tea').boundingBox())!;
    const to = (await column(page, 'Pitched').boundingBox())!;
    const session = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) =>
        session.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await touch('touchStart', from.x + 30, from.y + 20);
    await expect(said(page, 'Marrowby Tea is over Lead.')).toBeAttached();
    for (let step = 1; step <= 5; step += 1) {
        await touch('touchMove', from.x + 30 + ((to.x + 60 - from.x - 30) * step) / 5, from.y + 20 + step * 4);
    }
    await expect(said(page, 'Marrowby Tea is over Pitched.')).toBeAttached();
    await touch('touchEnd');
    await expect(column(page, 'Pitched').locator('[data-lead="marrowby-tea"]')).toBeVisible();
    await expect(said(page, 'Marrowby Tea moved to Pitched.')).toBeAttached();
});

test('a failed move brings the card back, and can be tried again', async ({ page }) => {
    await open(page, '/partner/leads?view=table&save=fails');
    await moveByMenu(page, 'Fernhollow', 'Active');
    await expect(alert(page, 'Fernhollow is still in Pitched')).toBeVisible();
    await expect(card(page, 'fernhollow')).toContainText('Pitched');
    await expect(page, 'the trouble is used up').toHaveURL('/partner/leads?view=table');
    await expectNoViolations(page);
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(said(page, 'Fernhollow moved to Active.')).toBeAttached();
    await expect(card(page, 'fernhollow')).toContainText('Active');
});

test('a move after someone else shows where the lead is now', async ({ page }) => {
    await open(page, '/partner/leads?view=table&save=conflict');
    await moveByMenu(page, 'Fernhollow', 'Active');
    await expect(alert(page, 'Fernhollow is now in Negotiating')).toContainText('Someone else moved it before you.');
    await expect(card(page, 'fernhollow')).toContainText('Negotiating');
    await page.getByRole('button', { name: 'Move to Active' }).click();
    await expect(card(page, 'fernhollow')).toContainText('Active');
});

test('filters stay in the address, and a record leads back to the same list and row', async ({ page }, { project }) => {
    await open(page, '/partner/leads?data=busy&view=table');
    await page.getByRole('searchbox', { name: 'Search leads by name' }).fill('a');
    await expect(page).toHaveURL('/partner/leads?data=busy&view=table&q=a');
    await page.getByRole('button', { name: 'Show 25 more' }).click();
    const row = page.locator('#main [data-lead]').nth(25);
    await expect(row.getByRole('link')).toBeFocused();
    const id = (await row.getAttribute('data-lead'))!;
    const place = await page.evaluate(() => window.scrollY);
    expect(place).toBeGreaterThan(500);
    await page.keyboard.press('Enter');
    await expect(page.locator('#main h1')).toBeFocused();
    await expect(page).toHaveURL(`/partner/leads/${id}?data=busy`);
    const back =
        project.name === 'phone'
            ? page.locator('#main').getByRole('link', { name: 'Leads' })
            : page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Leads' });
    await back.click();
    await expect(page).toHaveURL('/partner/leads?data=busy&view=table&q=a');
    await expect(card(page, id).getByRole('link')).toBeFocused();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(place);

    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    await expect(page).toHaveURL('/partner/leads?data=busy&view=table');
    await expect(heading(page, 'Leads')).toBeFocused();
    await page.getByRole('link', { name: 'Board', exact: true }).click();
    await expect(page).toHaveURL('/partner/leads?data=busy');
});

test('a phone steps through the stages of the board', async ({ page }, { project }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, '/partner/leads');
    await expect(page.locator('#main [data-lead]')).toHaveCount(4);
    await page.getByRole('button', { name: 'Next stage: Pitched' }).click();
    await expect(page).toHaveURL('/partner/leads?stage=pitched');
    await expect(page.locator('#main [data-lead]')).toHaveCount(3);
    await expectNoViolations(page);
    if (project.name === 'phone') {
        // The only onboarded lead moves on, which leaves its stage empty.
        await page.getByRole('button', { name: 'Next stage: Negotiating' }).click();
        await page.getByRole('button', { name: 'Next stage: Onboarded' }).click();
        await moveByMenu(page, 'Harbourlane Coffee', 'Active');
        await expect(page.getByText('No lead is in this stage.').first()).toBeVisible();
        await expect(page.locator('#main')).not.toContainText('matches');
        await expect(page.getByRole('button', { name: 'Next stage: Active' })).toBeVisible();
        await page.getByRole('button', { name: 'Next stage: Active' }).click();
    }
    if (project.name === 'desktop') return;
    for (const control of await page.locator('#main button, #main nav a').all()) {
        const box = await control.boundingBox();
        if (box) expect(box.height, await control.innerText()).toBeGreaterThanOrEqual(42);
    }
});

test('an activity is logged in the thread, and what was typed survives a failure and a detour', async ({ page }) => {
    await open(page, '/partner/leads/pellwick-paper?save=fails');
    await page.getByRole('button', { name: 'Log activity' }).click();
    const field = page.getByRole('textbox', { name: 'What do you want to remember?' });
    await expect(field).toBeFocused();
    await page.getByRole('button', { name: 'Log note' }).click();
    await expect(page.getByText('Write a few words first.')).toBeVisible();
    await page.getByText('Call', { exact: true }).first().click();
    await page.getByRole('textbox', { name: 'What did you talk about?' }).fill('Two dates in January are fine.');
    await expectNoViolations(page);
    await page.getByRole('button', { name: 'Log call' }).click();
    await expect(alert(page, 'Your text is still here')).toBeVisible();
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Leads' }).click();
    await expect(heading(page, 'Leads')).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('textbox', { name: 'What did you talk about?' })).toHaveValue(
        'Two dates in January are fine.',
    );
    await page.getByRole('button', { name: 'Log call' }).click();
    await expect(page.getByRole('button', { name: 'Log activity' })).toBeFocused();
    const first = page.getByRole('region', { name: 'What happened' }).getByRole('listitem').first();
    await expect(first).toContainText('Two dates in January are fine.');
});

test('a reply asks first, and then clears the next action', async ({ page }) => {
    await open(page, '/partner/leads/fernhollow');
    const next = page.getByRole('region', { name: 'What comes next' });
    await expect(next).toContainText('2 days late');
    await page.getByRole('button', { name: 'Log activity' }).click();
    await page.getByText('Reply received', { exact: true }).first().click();
    await page.getByRole('textbox', { name: 'What did they answer?' }).fill('One video is fine.');
    await page.getByRole('button', { name: 'Log reply' }).click();
    const question = page.getByRole('alertdialog', { name: 'Log a reply from Fernhollow?' });
    await expect(question.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await expectNoViolations(page);
    await question.getByRole('button', { name: 'Log reply' }).click();
    await expect(page.getByRole('button', { name: 'Log activity' })).toBeFocused();
    await expect(next).not.toContainText('2 days late');
    await expect(next.getByRole('button', { name: 'Set the next action' })).toBeVisible();
});

test('a reminder is set, finished and opened again', async ({ page }) => {
    await open(page, '/partner/leads/marrowby-tea');
    await page.getByRole('button', { name: 'Set a reminder' }).click();
    const dialog = page.getByRole('dialog', { name: 'Set a reminder' });
    await dialog.getByRole('button', { name: 'Set reminder' }).click();
    await expect(dialog.getByRole('textbox', { name: 'What to remember' })).toBeFocused();
    await page.keyboard.type('Send two samples');
    await dialog.getByRole('button', { name: /In three days/ }).click();
    await expectNoViolations(page);
    await dialog.getByRole('button', { name: 'Set reminder' }).click();
    await expect(dialog).toBeHidden();
    const next = page.getByRole('region', { name: 'What comes next' });
    await expect(next).toContainText('Send two samples');
    await page.getByRole('button', { name: 'Mark done: Send two samples' }).click();
    await expect(next).not.toContainText('Send two samples');
    await expect(next.getByRole('heading')).toBeFocused();
    await page.getByRole('button', { name: 'Open again: Send two samples' }).click();
    await expect(next).toContainText('Send two samples');
});

test('an edit that meets another one keeps what was typed and takes the rest', async ({ page }) => {
    await open(page, '/partner/leads/fernhollow?save=conflict');
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    const sheet = page.getByRole('dialog', { name: 'Edit lead' });
    await expectNoViolations(page);
    await sheet.getByLabel('Brand name').fill('');
    await sheet.getByRole('button', { name: 'Save changes' }).click();
    await expect(sheet.getByLabel('Brand name')).toBeFocused();
    await expect(sheet.getByText('Enter the name of the brand.')).toBeVisible();
    await sheet.getByLabel('Brand name').fill('Fernhollow Gardens');
    await sheet.getByRole('button', { name: 'Save changes' }).click();
    await expect(sheet.getByRole('alert')).toContainText('Someone else saved this first');
    await expect(sheet.getByLabel('Brand name')).toHaveValue('Fernhollow Gardens');
    await expect(sheet.getByLabel('Value')).toHaveValue('1060');
    await sheet.getByRole('button', { name: 'Save changes' }).click();
    await expect(sheet).toBeHidden();
    await expect(heading(page, 'Fernhollow Gardens')).toBeVisible();
    await expect(page.getByText('€1,060', { exact: true })).toBeVisible();
});

test('deleting asks first and returns to the list; onboarding history is kept', async ({ page }) => {
    await open(page, '/partner/leads?view=table');
    await card(page, 'fernhollow').getByRole('link').click();
    await page.getByRole('button', { name: 'More for Fernhollow' }).click();
    await page.getByRole('menuitem', { name: 'Delete lead' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete lead' }).click();
    await expect(page).toHaveURL('/partner/leads?view=table');
    await expect(said(page, 'Fernhollow is deleted.')).toBeAttached();
    await expect(card(page, 'fernhollow')).toHaveCount(0);
    await expect(heading(page, 'Leads')).toBeFocused();

    await card(page, 'harbourlane-coffee').getByRole('link').click();
    await page.getByRole('button', { name: 'More for Harbourlane Coffee' }).click();
    await page.getByRole('menuitem', { name: 'Delete lead' }).click();
    await expect(alert(page, 'Harbourlane Coffee cannot be deleted')).toBeVisible();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
});

test('a long history opens in parts and says that it has more than it can show', async ({ page }) => {
    await open(page, '/partner/leads/quillon-outdoor');
    const history = page.getByRole('region', { name: 'What happened' });
    await expect(history.getByRole('listitem')).toHaveCount(15);
    await history.getByRole('button', { name: 'Show 15 older' }).click();
    await expect(history.getByRole('listitem').nth(15)).toBeFocused();
    await history.getByRole('button', { name: 'Show 15 older' }).click();
    await history.getByRole('button', { name: 'Show 6 older' }).click();
    await expect(history).toContainText('These are the latest 50 entries.');
    await expect(history).toContainText('without an entry');
    await history.getByRole('button', { name: 'Changes' }).click();
    await expect(history, 'a part of the entries says nothing about a pause').not.toContainText('without an entry');
    await expect(history.getByRole('listitem').first()).not.toContainText('Call');
});

test('a lead is added with its name alone, and is then on the board and in the menu', async ({ page }) => {
    await open(page, '/partner/leads');
    const opener = page.locator('#main').getByRole('link', { name: 'Add a lead' });
    await opener.click();
    const dialog = page.getByRole('dialog', { name: 'Add a lead' });
    await expect(dialog, 'the form opens over the list, which stays where it is').toBeVisible();
    await expect(page).toHaveURL('/partner/leads');
    const name = dialog.getByRole('textbox', { name: 'Brand name' });
    await expect(name).toBeFocused();
    await name.fill('Nettle');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
    await opener.click();
    await expect(name, 'what was typed is still there after Escape').toHaveValue('Nettle');
    await expect(dialog).toContainText('This is what you typed last time.');
    await name.fill('');
    await page.getByRole('button', { name: 'Add lead' }).click();
    await expect(name).toBeFocused();
    await name.fill('fernhollow');
    await expect(page.getByRole('link', { name: 'Open Fernhollow' })).toBeVisible();
    await name.fill('Nettlebank Tiles');
    await expectNoViolations(page);
    await page.getByRole('button', { name: 'Add lead' }).click();
    await expect(heading(page, 'Nettlebank Tiles')).toBeFocused();
    await expect(said(page, 'Nettlebank Tiles is added.')).toBeAttached();
    await page.goBack();
    await expect(page, 'the form is not left in the history').toHaveURL('/partner/leads');
    await expect(page.locator('#main [data-lead]').first()).toContainText('Nettlebank Tiles');

    await page.keyboard.press('Control+k');
    await page.getByRole('combobox').fill('nettle');
    await expect(page.getByRole('option')).toHaveText(/Nettlebank Tiles/);
    await page.keyboard.press('Enter');
    await expect(heading(page, 'Nettlebank Tiles')).toBeFocused();
});

test('a full plan explains itself, and a viewer reads without any control', async ({ page }) => {
    await open(page, '/professional/clients/new?plan=full');
    await expect(page.getByText('Your plan is full: 16 of 16 clients')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add client' })).toBeDisabled();

    for (const address of ['/partner/leads?role=viewer', '/professional/clients?state=paused']) {
        await open(page, address);
        await expect(page.getByRole('note')).toBeVisible();
        await expect(page.getByRole('button', { name: /^(Move|Drag) / })).toHaveCount(0);
        await expect(page.locator('#main').getByRole('link', { name: /^Add a/ })).toHaveCount(0);
        await page.locator('#main [data-lead] a').first().click();
        await expect(page.getByRole('region', { name: 'What happened' })).toBeVisible();
        await expect(
            page.getByRole('button', { name: /^(Edit|Log activity|Mark done.*|Set .*|Stage: .*)$/ }),
        ).toHaveCount(0);
        await expectNoViolations(page);
    }
});

test('Home opens the lead, and a change on its page shows on Home', async ({ page }) => {
    await open(page, '/partner/home');
    await page.getByRole('link', { name: 'Open lead: Marrowby Tea' }).click();
    await expect(heading(page, 'Marrowby Tea')).toBeFocused();
    await page.getByRole('button', { name: 'More: Next action of Marrowby Tea' }).click();
    await page.getByRole('menuitem', { name: 'In a week' }).click();
    await expect(said(page, 'Next action set for Thu 24 Dec, 09:00.')).toBeAttached();
    await page.goBack();
    await expect(heading(page, 'Six things need you')).toBeVisible();
});

test('a Brand filters and orders registered leads, and only reads them', async ({ page }, { project }) => {
    await open(page, '/brand/leads');
    if (project.name === 'desktop') {
        await page.getByRole('button', { name: 'Lead', exact: true }).click();
        await expect(page).toHaveURL('/brand/leads?sort=az');
        await expect(page.getByRole('columnheader', { name: 'Lead' })).toHaveAttribute('aria-sort', 'ascending');
    } else {
        await page.getByRole('combobox', { name: 'Order' }).click();
        await page.getByRole('option', { name: 'Name, A to Z' }).click();
    }
    await expect(page.locator('#main [data-lead] a').first()).toHaveText('Amberhythe Rooms');
    await page.getByRole('button', { name: 'Last 30 days' }).click();
    await expect(page.getByText('5 leads match.').first()).toBeVisible();
    await page.getByRole('link', { name: 'Oatmere Kitchen' }).click();
    await expect(page.getByText('Tomas Rell keeps this up to date.')).toBeVisible();
    await expect(page.locator('#main').getByRole('button')).toHaveCount(0);
});

test('a reminder that could not be finished on Home comes back', async ({ page }) => {
    await open(page, '/partner/home?save=fails');
    const done = page.getByRole('button', { name: 'Mark done: Ask for the studio address' });
    await done.click();
    await expect(alert(page, '“Ask for the studio address” is still open')).toBeVisible();
    await expect(done).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(done).toHaveCount(0);
    await expect(heading(page, 'Six things need you')).toBeVisible();
});

test('a reminder that someone else changed is saved at the second try', async ({ page }) => {
    await open(page, '/partner/leads/pellwick-paper?save=conflict');
    const more = page.getByRole('button', { name: 'More: “Ask for the studio address”' });
    await more.click();
    await page.getByRole('menuitem', { name: 'Edit the reminder' }).click();
    const dialog = page.getByRole('dialog', { name: 'Edit the reminder' });
    await dialog.getByRole('textbox', { name: 'What to remember' }).fill('Ask for the new address');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog.getByRole('alert')).toContainText('Someone else changed this first');
    await expectNoViolations(page);
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('button', { name: 'More: “Ask for the new address”' })).toBeFocused();
});

test('a next action that was not saved is reported once, and leaves nothing behind', async ({ page }) => {
    await open(page, '/partner/leads/harbourlane-coffee?save=fails');
    const set = page.getByRole('button', { name: 'Set the next action' });
    await set.click();
    const dialog = page.getByRole('dialog', { name: 'Set the next action' });
    await dialog.getByRole('button', { name: /In a week/ }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog.getByRole('alert')).toContainText('Not saved');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(set).toBeFocused();
    await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
    await set.click();
    await dialog.getByRole('button', { name: /In a week/ }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(said(page, 'Next action set for')).toBeAttached();
    await expect(page.getByRole('heading', { name: 'What comes next' })).toBeFocused();
});

test('leaving a question returns the focus to what asked it', async ({ page }) => {
    await open(page, '/partner/leads/pellwick-paper');
    const more = page.getByRole('button', { name: 'More: “Ask for the studio address”' });
    await more.click();
    await page.getByRole('menuitem', { name: 'Delete the reminder' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click();
    await expect(more).toBeFocused();
    await page.getByRole('button', { name: 'More for Pellwick Paper' }).click();
    await page.getByRole('menuitem', { name: 'Delete lead' }).click();
    const question = page.getByRole('alertdialog');
    await expect(question).toContainText('any follow-up drafts are deleted');
    await expect(question).toContainText('Brindlecote Ceramics can no longer see it.');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'More for Pellwick Paper' })).toBeFocused();
    await more.click();
    await page.getByRole('menuitem', { name: 'Delete the reminder' }).click();
    await question.getByRole('button', { name: 'Delete reminder' }).click();
    await expect(page.getByRole('heading', { name: 'What comes next' })).toBeFocused();
});

test('the same result twice is shown and read out twice', async ({ page }) => {
    await open(page, '/partner/leads/pellwick-paper');
    const region = said(page, 'Next action set for Thu 24 Dec, 09:00.');
    const weekLater = async () => {
        await page.getByRole('button', { name: 'More: Next action of Pellwick Paper' }).click();
        await page.getByRole('menuitem', { name: 'In a week' }).click();
    };
    await weekLater();
    await expect(region).toBeAttached();
    const first = await region.elementHandle();
    await weekLater();
    await expect.poll(() => first.evaluate((element) => element.isConnected)).toBe(false);
    await expect(region).toBeAttached();
});

test('sharing and onboarding open for the lead they were opened from', async ({ page }) => {
    await open(page, '/partner/leads/fernhollow');
    const start = page.getByRole('link', { name: 'Start onboarding' });
    await start.click();
    const dialog = page.getByRole('dialog', { name: 'Start onboarding' });
    await expect(dialog.getByRole('combobox', { name: 'Lead' })).toHaveText('Fernhollow');
    await expect(page).toHaveURL('/partner/leads/fernhollow');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(start).toBeFocused();
    await page.getByRole('link', { name: 'Share with a Brand' }).click();
    await expect(page).toHaveURL('/partner/brands?lead=fernhollow');
    await open(page, '/partner/leads/pellwick-paper?role=member');
    await expect(page.getByRole('link', { name: 'Start onboarding' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Manage sharing' })).toHaveCount(0);
});

test('notes and onboarding are one step away on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, '/partner/leads/quillon-outdoor');
    await page.getByRole('button', { name: 'Notes and onboarding' }).click();
    await expect(page.getByRole('heading', { name: 'Private notes' })).toBeFocused();
    await expect(page.getByRole('link', { name: 'Open onboarding' }).last()).toBeInViewport();
});

test('Undo on Home brings back a date that has passed, also at the second try', async ({ page }) => {
    await open(page, '/partner/home');
    const row = page.locator('[data-queue-item="fernhollow"]');
    await expect(row).toContainText('2 days late');
    await page.getByRole('button', { name: 'Move to a later day: Next action of Fernhollow' }).click();
    await page.getByRole('menuitem', { name: 'In a week' }).click();
    const undo = page.getByRole('button', { name: 'Undo' });
    await expect(undo).toBeVisible();
    await expect(row).toHaveCount(0);
    // The panel of the prototype makes the next save fail.
    await page.getByRole('button', { name: 'Change view' }).click();
    await page.getByText('Fails', { exact: true }).click();
    await page.keyboard.press('Escape');
    await undo.click();
    await expect(alert(page, 'Next action of Fernhollow was not moved back')).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(row).toContainText('2 days late');
    await expect(row.getByRole('link').first()).toBeFocused();
});
