import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const ACCENTS = ['purple', 'burgundy'] as const;

async function open(page: Page, accent: (typeof ACCENTS)[number] = 'purple') {
    await page.goto(`/components${accent === 'burgundy' ? '?accent=burgundy' : ''}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-appearance', accent);
}

async function expectNoViolations(page: Page, except: string[] = []) {
    // Colours are measured as they are, so running transitions must end first.
    await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
    const { violations } = await new AxeBuilder({ page }).disableRules(except).analyze();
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

for (const accent of ACCENTS) {
    test(`${accent}: axe finds nothing on the page or in an open layer`, async ({ page }) => {
        await open(page, accent);
        await expectNoViolations(page);
        for (const [button, role] of [
            ['Lead actions', 'menu'],
            ['Sort: Next step due', 'menu'],
            ['Remove lead', 'dialog'],
            ['Set a reminder', 'dialog'],
            ['Open from below', 'dialog'],
        ] as const) {
            await page.getByRole('button', { name: button }).click();
            await expect(page.getByRole(role)).toBeVisible();
            // An open menu belongs to its button and is placed at the end of the page, outside every landmark.
            await expectNoViolations(page, role === 'menu' ? ['region'] : []);
            await page.keyboard.press('Escape');
            await expect(page.getByRole(role)).toBeHidden();
        }
    });
}

test('the accent changes the main action and leaves the rest', async ({ page }) => {
    await open(page);
    const colours = () =>
        page.evaluate(() =>
            ['.bg-primary', '.bg-danger', '.bg-progress', '.bg-background'].map(
                (selector) => getComputedStyle(document.querySelector(`main ${selector}`)!).backgroundColor,
            ),
        );
    const purple = await colours();
    expect(purple[0]).toBe('rgb(100, 29, 115)');
    await open(page, 'burgundy');
    expect(await colours()).toEqual(['rgb(142, 22, 80)', ...purple.slice(1)]);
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
    // The disabled action is passed over.
    await page.keyboard.press('ArrowDown');
    await expect(item('Remove lead')).toBeFocused();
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
    const trigger = page.getByRole('button', { name: 'Remove lead' });
    await trigger.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Remove Fern & Field?' });
    await expect(dialog).toHaveAccessibleDescription(/cannot be undone/);
    const order = ['Cancel', 'Remove lead', 'Close', 'Cancel'];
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
    // Scrolling closes a tooltip, so the button is brought into view first.
    await page.getByRole('button', { name: 'Remind me' }).scrollIntoViewIfNeeded();
    // Focus from the keyboard, not from a script: go to the control before it and press Tab.
    await page.getByRole('button', { name: 'Open from below' }).focus();
    await page.keyboard.press('Tab');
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
