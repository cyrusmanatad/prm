import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const ACCENTS = ['purple', 'burgundy'] as const;

async function open(page: Page, accent: (typeof ACCENTS)[number] = 'purple') {
    await page.goto(`/components${accent === 'burgundy' ? '?accent=burgundy' : ''}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-appearance', accent);
}

/** Reaches the button with the tooltip by keyboard. Scrolling closes a tooltip, so it must have ended before Tab. */
async function tabToTooltip(page: Page) {
    await page.getByRole('button', { name: 'Remind me' }).scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: 'Open from below' }).focus();
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    await page.keyboard.press('Tab');
}

async function expectNoViolations(page: Page, except: readonly string[] = []) {
    // Colours are measured as they are, so running transitions must end first.
    await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
    const { violations } = await new AxeBuilder({ page }).disableRules([...except]).analyze();
    expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ html }) => html).join(' | ')}`)).toEqual([]);
}

test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'reduce' }));

test('the start page leads to the component page, without errors or requests to another place', async ({
    page,
    baseURL,
}) => {
    const problems: string[] = [];
    page.on('console', (message) => {
        if (['error', 'warning'].includes(message.type())) problems.push(message.text());
    });
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('request', (request) => {
        const files = ['document', 'script', 'stylesheet', 'font'];
        if (!request.url().startsWith(`${baseURL}/`) || !files.includes(request.resourceType())) {
            if (!request.url().startsWith('data:')) problems.push(request.url());
        }
    });

    await page.goto('/');
    await expectNoViolations(page);
    await page.getByRole('link', { name: 'See colours, type and controls' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Colours, type and controls' })).toBeVisible();
    await page.getByRole('button', { name: 'Burgundy' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-appearance', 'burgundy');
    expect(problems).toEqual([]);
});

test('both fonts come from the app', async ({ page }) => {
    await open(page);
    const loaded = await page.evaluate(async () => {
        await document.fonts.ready;
        return [...document.fonts].filter(({ status }) => status === 'loaded').map(({ family }) => family);
    });
    expect(loaded.join()).toContain('Bricolage Grotesque');
    expect(loaded.join()).toContain('Manrope');
});

/** What each layer is opened by, its role, and the rules of axe that do not fit it. */
const OPENED = [
    ['Read the agreement', 'dialog', []],
    ['Send pitch', 'dialog', []],
    ['Set a reminder', 'dialog', []],
    ['Open from below', 'dialog', []],
    ['End access for Jonas', 'alertdialog', []],
    // An open menu belongs to its button and is placed at the end of the page, outside every landmark.
    ['Lead actions', 'menu', ['region']],
    ['Sort: Next step due', 'menu', ['region']],
    ['Actions for Fern & Field', 'menu', ['region']],
    // So is the list of a select. Radix also hides the page behind it and holds the focus in it until it closes. Axe
    // accepts that only of a dialog, so it reports the hidden controls and the hidden main heading.
    ['How you met', 'listbox', ['region', 'aria-hidden-focus', 'page-has-heading-one']],
] as const;

for (const accent of ACCENTS) {
    test(`${accent}: axe finds nothing on the page`, async ({ page }) => {
        await open(page, accent);
        await expectNoViolations(page);
    });

    for (const [name, role, except] of OPENED) {
        test(`${accent}: axe finds nothing with the ${role} of "${name}" open`, async ({ page }) => {
            await open(page, accent);
            await page.getByRole(role === 'listbox' ? 'combobox' : 'button', { name }).click();
            await expect(page.getByRole(role)).toBeVisible();
            await expectNoViolations(page, except);
        });
    }
}

test('the accent changes the main action and leaves the rest', async ({ page }) => {
    await open(page);
    const colours = () =>
        page.evaluate(() =>
            ['.bg-primary', '.bg-danger', '.bg-progress', '.bg-background'].map(
                (selector) => getComputedStyle(document.querySelector(`main ${selector}`)!).backgroundColor,
            ),
        );
    // The button fades to its colour, so the colours are read until they have settled.
    await expect.poll(async () => (await colours())[0]).toBe('rgb(100, 29, 115)');
    const purple = await colours();
    await open(page, 'burgundy');
    await expect.poll(colours).toEqual(['rgb(142, 22, 80)', ...purple.slice(1)]);
});

test('nothing is wider than the screen', async ({ page }) => {
    await open(page);
    const widths = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    expect(widths[0]).toBe(widths[1]);
});

test('controls are 44 pixels high on touch and 36 with a mouse', async ({ page }, { project }) => {
    await open(page);
    const height = project.name === 'phone' ? 44 : 36;
    const controls = page.locator('button:visible, input:visible, nav a:visible');
    expect(await controls.count()).toBeGreaterThan(30);
    for (const control of await controls.all()) {
        const box = await control.boundingBox();
        expect(box?.height, await control.innerText()).toBeGreaterThanOrEqual(height);
        expect(box?.width).toBeGreaterThanOrEqual(height);
    }
    expect((await page.getByRole('button', { name: 'Reply: Fern & Field' }).boundingBox())?.height).toBe(height);
});

test('a menu works by keyboard and returns the focus', async ({ page }) => {
    await open(page);
    const trigger = page.getByRole('button', { name: 'Lead actions' });
    await trigger.focus();
    await page.keyboard.press('Enter');
    const item = (name: string) => page.getByRole('menuitem', { name });
    await expect(item('Edit')).toBeFocused();
    await expect(item('Edit')).toHaveCSS('outline-style', 'solid');
    await page.keyboard.press('ArrowDown');
    await expect(item('Copy link')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(item('Set a reminder')).toBeFocused();
    // The disabled action is passed over.
    await page.keyboard.press('ArrowDown');
    await expect(item('Send pitch')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toBeHidden();
    await expect(trigger).toBeFocused();
});

test('a choice in a menu is kept and announced as checked', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: 'Sort: Next step due' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menuitemradio', { name: 'Next step due' })).toBeChecked();
    await page.keyboard.press('End');
    await expect(page.getByRole('menuitemradio', { name: 'Name' })).toBeFocused();
    await page.keyboard.press('Enter');
    const trigger = page.getByRole('button', { name: 'Sort: Name' });
    await expect(trigger).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menuitemradio', { name: 'Name' })).toBeChecked();
});

test('a dialog starts at Cancel, keeps the focus inside and returns it', async ({ page }) => {
    await open(page);
    const trigger = page.getByRole('button', { name: 'Send pitch' });
    await trigger.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Send the pitch to Fern & Field?' });
    await expect(dialog).toHaveAccessibleDescription(/moves to Pitched/);
    const order = ['Cancel', 'Send pitch', 'Close', 'Cancel'];
    for (const [index, name] of order.entries()) {
        if (index) await page.keyboard.press('Tab');
        await expect(dialog.getByRole('button', { name })).toBeFocused();
    }
    await page.keyboard.press('Shift+Tab');
    await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
});

test('a sheet starts at its first field, keeps the focus inside and returns it', async ({ page }) => {
    await open(page);
    const trigger = page.getByRole('button', { name: 'Set a reminder' });
    await trigger.focus();
    await page.keyboard.press('Enter');
    const sheet = page.getByRole('dialog', { name: 'Set a reminder' });
    const first = sheet.getByRole('textbox', { name: 'What to do' });
    await expect(first).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(sheet.getByRole('button', { name: 'Close' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(first).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(trigger).toBeFocused();
});

test('a tooltip shows on keyboard focus and Escape hides it', async ({ page }) => {
    await open(page);
    await tabToTooltip(page);
    await expect(page.getByRole('button', { name: 'Remind me' })).toBeFocused();
    await expect(page.getByRole('tooltip', { name: 'Remind me' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('tooltip')).toBeHidden();
});

test('the keyboard focus is visible on a button and a field', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: 'Purple' }).focus();
    await page.keyboard.press('Tab');
    const ring = { 'outline-style': 'solid', 'outline-color': 'rgb(47, 127, 105)', 'outline-width': '2px' };
    for (const [name, value] of Object.entries(ring)) {
        await expect(page.getByRole('button', { name: 'Burgundy' })).toHaveCSS(name, value);
    }
    await page.locator('#field-default').focus();
    await expect(page.locator('#field-default')).toHaveCSS('border-color', 'rgb(100, 29, 115)');
});

test('a working button keeps the focus and ignores clicks', async ({ page }) => {
    await open(page);
    const working = page.locator('#buttons button[aria-busy="true"]').first();
    await working.focus();
    await expect(working).toBeFocused();
    expect(
        await working.evaluate((button) =>
            button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })),
        ),
    ).toBe(false);
});

test('motion is short, and gone when the system asks for less', async ({ page }) => {
    await open(page);
    const duration = () =>
        page
            .getByRole('button', { name: 'Lead actions' })
            .evaluate((button) => parseFloat(getComputedStyle(button).transitionDuration));
    expect(await duration()).toBeLessThan(0.001);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    expect(await duration()).toBeCloseTo(0.12);
});

for (const [layer, item] of [
    ['dialog', 'Send pitch'],
    ['sheet', 'Set a reminder'],
] as const) {
    for (const motion of ['reduce', 'no-preference'] as const) {
        test(`a ${layer} opened from a menu returns the focus to the button of the menu (${motion})`, async ({
            page,
        }) => {
            await page.emulateMedia({ reducedMotion: motion });
            await open(page);
            const trigger = page.getByRole('button', { name: 'Lead actions' });
            const opened = page.getByRole('dialog');
            const byKeyboard = async () => {
                await trigger.focus();
                await page.keyboard.press('Enter');
                await expect(page.getByRole('menuitem', { name: 'Edit' })).toBeFocused();
                for (let presses = 0; presses < 9; presses++) {
                    if (
                        await page
                            .getByRole('menuitem', { name: item })
                            .evaluate((node) => node === document.activeElement)
                    ) {
                        break;
                    }
                    await page.keyboard.press('ArrowDown');
                }
                await page.keyboard.press('Enter');
            };
            const byPointer = async () => {
                await trigger.click();
                await page.getByRole('menuitem', { name: item }).click();
            };
            for (const start of [byKeyboard, byPointer]) {
                for (const close of [
                    () => opened.getByRole('button', { name: 'Cancel' }).click(),
                    () => page.keyboard.press('Escape'),
                ]) {
                    await start();
                    await expect(page.getByRole('menu')).toBeHidden();
                    await expect(opened.locator(':focus')).toBeVisible();
                    await close();
                    await expect(opened).toBeHidden();
                    await expect(trigger).toBeFocused();
                }
            }
        });
    }
}

test('a layer and its scrim move out before they are removed', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await open(page);
    const started = await page.evaluateHandle(() => {
        const names: string[] = [];
        document.addEventListener('animationstart', ({ animationName }) => {
            // The working buttons on the page turn all the time.
            if (animationName !== 'spin') names.push(animationName);
        });
        return names;
    });
    for (const [button, names] of [
        ['Set a reminder', ['fade-in', 'fade-out', 'slide-in', 'slide-out']],
        ['Send pitch', ['fade-in', 'fade-out', 'fade-out', 'rise-in']],
    ] as const) {
        await page.getByRole('button', { name: button }).click();
        await expect.poll(() => started.evaluate((list) => list.length)).toBe(2);
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toBeHidden();
        expect((await started.evaluate((list) => list.splice(0))).sort()).toEqual(names);
    }
});

test('a long label wraps inside its space, also with text at 200%', async ({ page }) => {
    await open(page);
    const button = page.getByRole('button', { name: /^Ask Ines/ });
    for (const size of ['100%', '200%']) {
        await page.evaluate((value) => void (document.documentElement.style.fontSize = value), size);
        const [width, space, inside] = await button.evaluate((node) => [
            node.getBoundingClientRect().width,
            node.parentElement!.getBoundingClientRect().width,
            node.scrollWidth <= node.clientWidth,
        ]);
        expect(width).toBeLessThanOrEqual(space);
        expect(inside).toBe(true);
    }
});

test('a working icon button shows the spinner instead of its icon', async ({ page }) => {
    await open(page);
    const button = page.getByRole('button', { name: 'Snooze, working' });
    await expect(button.locator('> *')).toHaveCount(1);
    const box = await button.boundingBox();
    expect(box?.width).toBe(box?.height);
});

test('a tooltip keeps an edge in forced colours', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
    await open(page);
    await tabToTooltip(page);
    const tooltip = page.locator('[data-radix-popper-content-wrapper] > *');
    await expect(tooltip).toHaveCSS('border-top-width', '1px');
    await expect(tooltip).not.toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0)');
});

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
/** What a screen reader has been told by the status regions, which come a moment after the change. */
const said = (page: Page, text: string) => expect(page.getByRole('status').filter({ hasText: text })).toHaveCount(1);

test('a field links its label, hint and error to the control', async ({ page }) => {
    await open(page);
    const email = page.getByRole('textbox', { name: 'Contact email', exact: true });
    await expect(email).toHaveAccessibleDescription(
        'The address has no ending. Add one, such as .com. Where the pitch is sent.',
    );
    await expect(email).toHaveAttribute('aria-invalid', 'true');
    await expect(email).toHaveAttribute('aria-required', 'true');
    const currency = page.getByRole('combobox', { name: 'Currency', exact: true });
    await expect(currency).toHaveAccessibleDescription('Choose the currency of the agreement.');
    await expect(currency).toHaveAttribute('aria-required', 'true');
    const named = page.getByRole('checkbox', { name: 'The brand has agreed to be named', exact: true });
    await expect(named).toHaveAccessibleDescription('Confirm this before you publish the kit.');
});

test('a form reports its errors, keeps the input in a conflict and says when it has saved', async ({ page }) => {
    await open(page);
    const form = page.getByRole('form', { name: 'Edit lead' });
    const brand = form.getByRole('textbox', { name: 'Brand' });
    const stage = form.getByRole('combobox', { name: 'Stage' });
    // The region for the error is there before the error.
    await expect(form.locator('#lead-brand-error')).toHaveAttribute('aria-live', 'polite');
    await button(page, 'Save lead').click();
    await expect(brand).toBeFocused();
    await expect(form.locator('#lead-brand-error')).toHaveText('Enter the name of the brand.');
    await brand.fill('Fern & Field');
    await page.keyboard.press('Enter');
    await expect(stage).toBeFocused();
    await page.keyboard.press('Enter');
    await page.keyboard.type('pit');
    await expect(page.getByRole('option', { name: 'Pitched' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(stage).toHaveText('Pitched');
    await expect(stage).toBeFocused();

    const save = button(page, 'Save lead');
    await save.focus();
    await page.keyboard.press('Enter');
    await expect(save).toHaveAttribute('aria-busy', 'true');
    await expect(save).toBeFocused();
    await said(page, 'Saving the lead…');
    await expect(form.getByRole('alert')).toContainText('Jonas changed this lead');
    await expect(brand).toHaveValue('Fern & Field');
    await expect(stage).toHaveText('Pitched');
    await button(page, 'Review the latest version').click();
    await expect(brand).toBeFocused();
    await save.click();
    await said(page, 'Lead saved');
});

test('a select works by keyboard, and Escape keeps the choice', async ({ page }) => {
    await open(page);
    const select = page.locator('#choices').getByRole('combobox', { name: 'Stage' });
    await select.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('option', { name: 'Negotiating' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('option', { name: 'Onboarded' })).toBeFocused();
    // Nothing behind the open list can be reached.
    await page.keyboard.press('Tab');
    await expect(page.getByRole('option', { name: 'Onboarded' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(select).toBeFocused();
    await expect(select).toHaveText('Negotiating');
    await page.keyboard.press('Enter');
    await page.keyboard.press('End');
    await expect(page.getByRole('option', { name: 'Lost' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(select).toHaveText('Lost');
});

test('a checkbox reacts to its label, to Space and to the area around its box', async ({ page }) => {
    await open(page);
    const checkbox = page.getByRole('checkbox', { name: 'Remind me if there is no answer' });
    await expect(checkbox).toBeChecked();
    await page.getByText('Remind me if there is no answer').click();
    await expect(checkbox).not.toBeChecked();
    await checkbox.focus();
    await page.keyboard.press('Space');
    await expect(checkbox).toBeChecked();
    await checkbox.click({ position: { x: 2, y: 2 } });
    await expect(checkbox).not.toBeChecked();
    await expect(page.getByRole('checkbox', { name: 'All documents' })).toHaveAttribute('aria-checked', 'mixed');
});

test('tabs change with the arrow keys and stay in view', async ({ page }) => {
    await open(page);
    const tab = (name: string | RegExp) => page.getByRole('tab', { name });
    await tab('Overview').focus();
    await page.keyboard.press('End');
    await expect(tab('Setup')).toBeFocused();
    await expect(tab('Setup')).toHaveAttribute('aria-selected', 'true');
    await expect(tab('Setup')).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('tabpanel', { name: 'Setup' })).toContainText('Payout details are missing');
    await page.keyboard.press('ArrowRight');
    await expect(tab('Overview')).toBeFocused();
});

const table = (page: Page) => page.getByRole('table', { name: 'Open leads' });
const names = (page: Page) => table(page).getByRole('rowheader').locator('> span:nth-child(2)').allInnerTexts();

test('the table sorts, and says so', async ({ page }, { project }) => {
    await open(page);
    expect((await names(page))[0]).toBe('Northlight Cameras');
    if (project.name === 'phone') {
        await page.getByRole('button', { name: 'Order: Due, soonest first' }).click();
        await page.getByRole('menuitemradio', { name: 'Value, highest first' }).click();
        await expect(page.getByRole('button', { name: 'Order: Value, highest first' })).toBeFocused();
    } else {
        const value = table(page).getByRole('columnheader', { name: 'Value' });
        await expect(value).not.toHaveAttribute('aria-sort');
        await value.getByRole('button').focus();
        await page.keyboard.press('Enter');
        await expect(value).toHaveAttribute('aria-sort', 'descending');
        await expect(table(page).getByRole('columnheader', { name: 'Due' })).not.toHaveAttribute('aria-sort');
    }
    expect((await names(page))[0]).toBe('Landbäckerei Oberschwarzenbachtal');
    await said(page, 'Sorted by Value, highest first');
    if (project.name === 'desktop') {
        await page.keyboard.press('Enter');
        expect((await names(page))[0]).toBe('Northlight Cameras');
        // In the order of the stages, not of the alphabet.
        await table(page).getByRole('button', { name: 'Stage' }).click();
        expect(await names(page)).toEqual([
            'Salt & Tide Swimwear',
            'Northlight Cameras',
            'Fern & Field',
            'Harbour Lane Coffee',
            'Landbäckerei Oberschwarzenbachtal',
        ]);
    }
});

test('rows are selected and archived, and the focus is not lost', async ({ page }, { project }) => {
    await open(page);
    const all = page.getByRole('checkbox', { name: project.name === 'phone' ? 'Select all' : 'Select all leads' });
    const row = (name: string) => page.getByRole('checkbox', { name: `Select ${name}` });
    const title = page.getByRole('heading', { name: 'Open leads' });
    await row('Fern & Field').focus();
    const before = await row('Fern & Field').boundingBox();
    await page.keyboard.press('Space');
    await said(page, '1 of 5 leads selected');
    await expect(all).toHaveAttribute('aria-checked', 'mixed');
    expect(await row('Fern & Field').boundingBox()).toEqual(before);
    await all.click();
    await expect(row('Harbour Lane Coffee')).toBeChecked();
    await all.click();
    await expect(row('Harbour Lane Coffee')).not.toBeChecked();

    await row('Fern & Field').click();
    await row('Harbour Lane Coffee').click();
    const actions = page.getByRole('group', { name: 'Selected leads' });
    await actions.getByRole('button', { name: 'Archive' }).click();
    await expect(title).toBeFocused();
    await said(page, '2 leads archived');
    await expect(row('Fern & Field')).toHaveCount(0);
    await page.locator('#tables').getByRole('button', { name: 'Undo' }).click();
    await expect(title).toBeFocused();
    await said(page, '2 leads restored');
    await expect(row('Fern & Field')).not.toBeChecked();
    await row('Northlight Cameras').click();
    await actions.getByRole('button', { name: 'Clear' }).click();
    await expect(title).toBeFocused();
});

test('a lead is deleted from its row after a confirmation, and the focus goes to the title', async ({ page }) => {
    await open(page);
    const menu = page.getByRole('button', { name: 'Actions for Northlight Cameras' });
    const dialog = page.getByRole('alertdialog', { name: 'Delete Northlight Cameras?' });
    const ask = async () => {
        await menu.click();
        await page.getByRole('menuitem', { name: 'Delete this lead' }).click();
        await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
    };
    await ask();
    await page.keyboard.press('Enter');
    await expect(dialog).toBeHidden();
    await expect(menu).toBeFocused();
    await ask();
    await dialog.getByRole('button', { name: 'Delete lead' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Open leads' })).toBeFocused();
    await expect(menu).toHaveCount(0);
    await said(page, 'Northlight Cameras deleted');
});

test('the table shows when it loads, is empty or has failed', async ({ page }) => {
    await open(page);
    const show = async (name: string) => {
        await page.getByRole('combobox', { name: 'Show the table' }).click();
        await page.getByRole('option', { name }).click();
    };
    await show('Still loading');
    await expect(table(page)).toBeHidden();
    await expect(page.locator('#tables').getByRole('status').filter({ hasText: 'Loading leads' })).toHaveCount(1);
    await show('Nothing yet');
    await expect(page.getByRole('heading', { name: 'No open leads' })).toBeVisible();
    const title = page.getByRole('heading', { name: 'Open leads' });
    await button(page, 'Add a lead').click();
    await expect(title).toBeFocused();
    await show('Failed to load');
    await expect(page.locator('#tables').getByRole('alert')).toContainText('The leads could not be loaded');
    await button(page, 'Load them again').click();
    await expect(table(page)).toBeVisible();
    await expect(title).toBeFocused();
    await said(page, '5 leads shown');

    // Selected rows that cannot be seen are out of reach.
    const row = page.getByRole('checkbox', { name: 'Select Fern & Field' });
    const actions = page.getByRole('group', { name: 'Selected leads' });
    await row.click();
    await expect(actions).toBeVisible();
    for (const name of ['Still loading', 'Failed to load']) {
        await show(name);
        await expect(actions).toHaveCount(0);
    }
    await button(page, 'Load them again').click();
    await expect(row).toBeChecked();
});

test('an action in a row shows its result', async ({ page }) => {
    await open(page);
    const menu = page.getByRole('button', { name: 'Actions for Fern & Field' });
    await menu.click();
    await page.getByRole('menuitem', { name: 'Remind me tomorrow' }).click();
    const result = 'Reminder for Fern & Field set for tomorrow';
    await expect(page.locator('#tables p', { hasText: result })).toBeVisible();
    await said(page, result);
    await expect(menu).toBeFocused();
});

test('each cell has the name of its column, in a stacked row too', async ({ page }, { project }) => {
    await open(page);
    const cells = async (name: string) => {
        const row = table(page).getByRole('row').filter({ hasText: name });
        return (await row.locator('[role="rowheader"], [role="cell"]').allInnerTexts())
            .map((text) => text.replace(/\s+/g, ' ').trim())
            .filter(Boolean);
    };
    if (project.name === 'phone') {
        expect(await cells('Harbour Lane')).toEqual([
            'Brand: Harbour Lane Coffee Check two documents',
            'Stage: Onboarded',
            'Due 4 Mar',
            'Value: €3,200.00',
        ]);
        expect((await cells('Northlight'))[2]).toBe('Due: Late, 26 Feb');
        await expect(
            table(page).getByRole('cell', { name: 'Due 4 Mar' }).getByText('Due', { exact: true }),
        ).toBeVisible();
    } else {
        expect(await cells('Harbour Lane')).toEqual([
            'Harbour Lane Coffee Check two documents',
            'Onboarded',
            '4 Mar',
            '€3,200.00',
        ]);
    }
});

test('a confirmation starts at Cancel, contains the focus and closes only on purpose', async ({ page }) => {
    await open(page);
    const trigger = button(page, 'End access for Jonas');
    await trigger.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('alertdialog', { name: 'End access for Jonas Weber?' });
    await expect(dialog).toHaveAccessibleDescription(/loses access to Studio Mara/);
    const cancel = dialog.getByRole('button', { name: 'Cancel' });
    const reason = dialog.getByRole('textbox', { name: 'Why' });
    await expect(cancel).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button', { name: 'End access' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(reason).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(dialog.getByRole('button', { name: 'End access' })).toBeFocused();

    // It does not go on without the reason.
    await page.keyboard.press('Enter');
    await expect(reason).toBeFocused();
    await expect(reason).toHaveAccessibleDescription(/^Enter a reason\./);
    await page.keyboard.type('Left the team');
    await expect(reason).not.toHaveAttribute('aria-invalid');

    // A click beside it keeps what was typed.
    await page.mouse.click(3, 3);
    await expect(reason).toHaveValue('Left the team');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();

    // Nothing is left from the last time.
    await page.keyboard.press('Enter');
    await expect(reason).toHaveValue('');
    await reason.fill('Left the team');
    await dialog.getByRole('button', { name: 'End access' }).click();
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    await said(page, 'Access for Jonas Weber has ended');
});

test('a confirmation is sent once, stays open while it runs and keeps a refusal', async ({ page }) => {
    // The page stands in for the server with a timer of 1200 ms, so each timer is one request.
    await page.addInitScript(() => {
        const original = window.setTimeout.bind(window);
        const counted = window as unknown as { requests: number };
        counted.requests = 0;
        window.setTimeout = ((run: TimerHandler, time?: number, ...rest: unknown[]) => {
            if (time === 1200) counted.requests++;
            return original(run, time, ...rest);
        }) as typeof window.setTimeout;
    });
    const requests = () => page.evaluate(() => (window as unknown as { requests: number }).requests);
    await open(page);
    await button(page, 'Delete invoice 2027-014').click();
    const dialog = page.getByRole('alertdialog');
    const confirm = dialog.getByRole('button', { name: 'Delete invoice' });
    await confirm.focus();
    // Both before the page can draw the button as working.
    await confirm.evaluate((node: HTMLButtonElement) => {
        node.click();
        node.click();
    });
    await page.keyboard.press('Enter');
    await page.keyboard.press('Escape');
    await expect(confirm).toHaveAttribute('aria-busy', 'true');
    await expect(confirm).toBeFocused();
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await said(page, 'Working: Delete invoice');
    await expect(dialog.getByRole('alert')).toHaveText(
        'The invoice has a payment of €1,600.00. Remove the payment first.',
    );
    expect(await requests()).toBe(1);
    await expect(confirm).toBeFocused();
    // The message goes when the action is tried again.
    await confirm.click();
    await expect(dialog.getByRole('alert')).toBeHidden();
    await expect(dialog.getByRole('alert')).toBeVisible();
    expect(await requests()).toBe(2);
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(button(page, 'Delete invoice 2027-014')).toBeFocused();
});

test('a confirmation without an answer does not offer a second try', async ({ page }) => {
    await open(page);
    await button(page, 'Take the kit offline').click();
    const dialog = page.getByRole('alertdialog');
    await dialog.getByRole('button', { name: 'Take offline' }).click();
    await expect(dialog.getByRole('alert')).toContainText('We do not know whether this worked');
    await expect(dialog.getByRole('button')).toHaveText(['Close']);
    await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog).toBeHidden();
});

test('a confirmation shows a final refusal in the words of the server, without a second try', async ({ page }) => {
    await open(page);
    await button(page, 'Withdraw the offer').click();
    const dialog = page.getByRole('alertdialog');
    await dialog.getByRole('button', { name: 'Withdraw offer' }).click();
    await expect(dialog.getByRole('alert')).toHaveText(
        'Harbour Lane Coffee accepted the offer a minute ago. Close this and read the latest version.',
    );
    await expect(dialog.getByRole('button')).toHaveText(['Close']);
    await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
});

test('an error of the reason is in view on a low screen, also when the server finds it', async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await open(page);
    await button(page, 'End access for Jonas').click();
    const dialog = page.getByRole('alertdialog');
    const confirm = dialog.getByRole('button', { name: 'End access' });
    const reason = dialog.getByRole('textbox', { name: 'Why' });
    await confirm.click();
    await expect(dialog.getByText('Enter a reason.')).toBeInViewport({ ratio: 1 });
    await expect(reason).toBeFocused();
    await reason.fill('Left');
    await confirm.click();
    const refused = dialog.getByText('Write at least 10 characters.');
    await expect(refused).toBeInViewport({ ratio: 1 });
    await expect(reason).toBeFocused();
    await expect(reason).toHaveValue('Left');
    await expect(reason).toHaveAccessibleDescription(/^Write at least 10 characters\./);
    await reason.fill('Left the team');
    await expect(refused).toBeHidden();
});

test('a confirmation can be read and used at 400% zoom', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 256 });
    await open(page);
    for (const [opener, action] of [
        ['End access for Jonas', 'End access'],
        ['Delete invoice 2027-014', 'Delete invoice'],
    ] as const) {
        await button(page, opener).click();
        const dialog = page.getByRole('alertdialog');
        const title = dialog.getByRole('heading');
        await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
        await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeInViewport({ ratio: 0.99 });
        // The arrow keys bring the title back, without moving the focus.
        await expect(async () => {
            await page.keyboard.press('ArrowUp');
            await expect(title).toBeInViewport({ ratio: 0.99, timeout: 100 });
        }).toPass();
        await page.keyboard.press('Tab');
        await expect(dialog.getByRole('button', { name: action })).toBeInViewport({ ratio: 0.99 });
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
    }
});

const LAYERS = [
    { opener: 'Read the agreement', title: 'Agreement with Harbour Lane Coffee', action: 'Accept the draft' },
    { opener: 'Set a reminder', title: 'Set a reminder', action: 'Save reminder' },
] as const;

test('a low screen keeps the title, Close and the actions of a layer in view', async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await open(page);
    for (const { opener, title, action } of LAYERS) {
        await button(page, opener).click();
        const layer = page.getByRole('dialog');
        const fixed = [
            layer.getByRole('heading', { name: title }),
            layer.getByRole('button', { name: 'Close' }),
            layer.getByRole('button', { name: action }),
        ];
        const last = layer.locator('dd, input').last();
        await last.scrollIntoViewIfNeeded();
        for (const part of [...fixed, last]) await expect(part).toBeInViewport({ ratio: 1 });
        await page.keyboard.press('Escape');
        await expect(layer).toBeHidden();
    }
});

test('the text of a long dialog has the focus and scrolls with the arrow keys', async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await open(page);
    await button(page, 'Read the agreement').click();
    const text = page.getByRole('region', { name: 'Text of the agreement' });
    await expect(text).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect.poll(() => text.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
});

test('every part of a layer can be reached at 400% zoom', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 256 });
    await open(page);
    for (const { opener, title, action } of LAYERS) {
        await button(page, opener).click();
        const layer = page.getByRole('dialog');
        for (const part of [
            layer.getByRole('button', { name: action }),
            layer.locator('dd, input').last(),
            layer.getByRole('button', { name: 'Close' }),
            layer.getByRole('heading', { name: title }),
        ]) {
            await part.scrollIntoViewIfNeeded();
            await expect(part).toBeInViewport({ ratio: 0.99 });
        }
        await page.keyboard.press('Escape');
        await expect(layer).toBeHidden();
    }
});

test('with text at 200% no new part is wider than its place', async ({ page }, { project }) => {
    await open(page);
    await page.evaluate(() => void (document.documentElement.style.fontSize = '200%'));
    if (project.name === 'phone') {
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    }
    for (const id of ['fields', 'choices', 'form', 'tables', 'confirmation', 'states']) {
        const section = page.locator(`#${id}`);
        expect(await section.evaluate((node) => node.scrollWidth - node.clientWidth), id).toBeLessThanOrEqual(0);
    }
    // The table cuts off what is too wide for it, so its cells are measured as well.
    const cut = await table(page).evaluate((node) => {
        const edge = node.parentElement!.getBoundingClientRect().right;
        return [...node.querySelectorAll('td *, th *')].filter((part) => part.getBoundingClientRect().right > edge)
            .length;
    });
    expect(cut).toBe(0);
    // A name breaks between its words, not inside one.
    const broken = await table(page)
        .getByRole('rowheader')
        .filter({ hasText: 'Harbour Lane Coffee' })
        .locator('> span:nth-child(2)')
        .evaluate((node) => {
            const text = node.firstChild!;
            return [...text.textContent!.matchAll(/\S+/g)]
                .filter(({ 0: word, index }) => {
                    const range = document.createRange();
                    range.setStart(text, index);
                    range.setEnd(text, index + word.length);
                    return range.getClientRects().length > 1;
                })
                .map(([word]) => word);
        });
    expect(broken).toEqual([]);
    await button(page, 'End access for Jonas').click();
    const dialog = page.getByRole('alertdialog');
    expect(await dialog.evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(0);
});

test('in forced colours the current tab and a checked box are still marked', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
    await open(page);
    await expect(page.getByRole('tab', { name: 'Overview' })).toHaveCSS('border-bottom-width', '2px');
    await expect(page.getByRole('tab', { name: 'Setup' })).toHaveCSS('border-bottom-width', '0px');
    await expect(
        page.getByRole('checkbox', { name: 'Remind me if there is no answer' }).locator('svg').first(),
    ).toBeVisible();
});
