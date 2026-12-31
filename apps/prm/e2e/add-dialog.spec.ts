import type { Page } from '@playwright/test';
import { recorded, WORKSPACE } from '../test/support/recorded';
import { Account } from './support/account';
import { expect, test } from './support/api';
import {
    addButton,
    addDialog,
    expectAccessible,
    goInApp,
    held,
    LEAD_PAGE,
    LEADS_PAGE,
    LONG,
    openAdd,
    serveLead,
    unfold,
} from './support/lead';
import { heading } from './support/page';

const CREATE = 'POST /pipeline';
const LAST_TIME = 'This is what you typed last time. It is not added yet.';
const name = (page: Page) => addDialog(page).getByLabel('Brand name');
const inList = (page: Page) => page.getByRole('main').getByRole('link', { name: 'Add a lead' });

test.beforeEach(({ api }) => {
    api.on('GET /pipeline', 'get-pipeline/success');
    api.on(CREATE, 'post-pipeline/success');
    serveLead(api);
});

/** Every way to the dialog: where it begins, how it is opened, and what gets the focus back. */
const WAYS: [string, string, (page: Page) => Promise<void>, (page: Page) => ReturnType<Page['locator']>][] = [
    ['the list', `${LEADS_PAGE}?stage=pitched`, (page) => inList(page).click(), inList],
    [
        'the create menu over a lead',
        LEAD_PAGE,
        async (page) => {
            await page.getByRole('button', { name: 'New' }).click();
            await page.getByRole('menuitem', { name: 'Add a lead' }).click();
        },
        (page) => page.getByRole('button', { name: 'New' }),
    ],
    [
        'the command menu over a lead',
        LEAD_PAGE,
        async (page) => {
            await page.getByRole('button', { name: 'Go to or create' }).click();
            await page.getByRole('combobox').fill('add');
            await page.keyboard.press('Enter');
        },
        (page) => page.getByRole('button', { name: 'Go to or create' }),
    ],
];
for (const [way, address, open, opener] of WAYS) {
    test(`opens over the page from ${way}, and gives the focus back`, async ({ page, api }) => {
        await page.goto(address);
        await expect(page.getByRole('main').getByText('Aster Coffee').first()).toBeVisible();
        const before = api.requests.length;
        await open(page);
        await expect(name(page)).toBeFocused();
        await expect(page).toHaveURL(address);
        // The page behind is the same one and reads nothing again.
        await expect(page.locator('#main h1')).toHaveText(address === LEAD_PAGE ? 'Aster Coffee' : 'Leads');
        expect(api.requests.slice(before).filter((request) => request.url().includes('stage='))).toEqual([]);
        await expectAccessible(page);
        for (const close of [
            () => page.keyboard.press('Escape'),
            () => addDialog(page).getByRole('button', { name: 'Close' }).click(),
            () => addDialog(page).getByRole('button', { name: 'Cancel' }).click(),
            () => page.mouse.click(3, 3),
        ]) {
            if ((await addDialog(page).count()) === 0) await open(page);
            await expect(name(page)).toBeFocused();
            // A press outside counts once it cannot be the second one of a double click.
            await page.waitForTimeout(600);
            await close();
            await expect(page.getByRole('dialog')).toHaveCount(0);
            await expect(opener(page)).toBeFocused();
            await expect(page).toHaveURL(address);
        }
    });
}

test('opens from the empty list, and with a shortcut from nowhere', async ({ page, api }) => {
    api.on('GET /pipeline', 'get-pipeline/empty');
    await page.goto(LEADS_PAGE);
    await page.getByRole('link', { name: 'Add your first lead' }).click();
    await expect(name(page)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('link', { name: 'Add your first lead' })).toBeFocused();

    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
    await page.keyboard.press('ControlOrMeta+k');
    await page.keyboard.type('add');
    await page.keyboard.press('Enter');
    await expect(name(page)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(heading(page, 'Leads')).toBeFocused();
});

test('the page behind keeps its place', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 600 });
    await page.goto(LEAD_PAGE);
    await expect(heading(page, 'Aster Coffee')).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 200));
    const top = await page.evaluate(() => window.scrollY);
    expect(top).toBeGreaterThan(50);
    for (const target of [page.getByRole('button', { name: 'New' }), page.getByRole('menuitem')]) {
        // The mouse itself: `click` would scroll first.
        await expect(target).toBeVisible();
        const box = (await target.boundingBox())!;
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    }
    await expect(name(page)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(top);
});

test('an old link opens the list with the dialog, and stays out of the history', async ({ page }) => {
    await page.goto(LEAD_PAGE);
    await expect(heading(page, 'Aster Coffee')).toBeVisible();
    await goInApp(page, `${LEADS_PAGE}/new`);
    await expect(name(page)).toBeFocused();
    await expect(page).toHaveURL(LEADS_PAGE);
    await expect(page).toHaveTitle('Leads · Sample Studio · WeavDash');
    await page.keyboard.press('Escape');
    await expect(heading(page, 'Leads')).toBeFocused();
    await page.keyboard.press('ControlOrMeta+k');
    await expect(page.getByRole('group', { name: 'Recent' }).getByRole('option')).toHaveText([/Aster Coffee/]);
    await page.keyboard.press('Escape');
    await page.goBack();
    await expect(heading(page, 'Aster Coffee')).toBeVisible();
    await page.goForward();
    await expect(heading(page, 'Leads')).toBeVisible();
    await expect(addDialog(page)).toHaveCount(0);
    await page.reload();
    await expect(heading(page, 'Leads')).toBeVisible();
    await expect(addDialog(page)).toHaveCount(0);
});

test('a link to the form can still be opened in another tab', async ({ page }) => {
    await page.goto(LEADS_PAGE);
    await expect(inList(page)).toHaveAttribute('href', `${LEADS_PAGE}/new`);
    await inList(page).evaluate((link) => {
        // What the browser would do with it, without doing it.
        document.addEventListener('click', (event) => {
            document.body.dataset.browser = String(!event.defaultPrevented);
            event.preventDefault();
        });
        link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }));
    });
    await expect(page.locator('body')).toHaveAttribute('data-browser', 'true');
    await expect(addDialog(page)).toHaveCount(0);
});

test('everything but the name is folded away, until it is wanted or has an error', async ({ page, api }) => {
    await openAdd(page);
    const more = addDialog(page).getByRole('button', { name: 'Value, next action, contact and notes' });
    const email = addDialog(page).getByLabel('Email');
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    await expect(email).toBeHidden();
    await more.click();
    await email.fill('dune');
    await more.click();
    await expect(email).toBeHidden();
    await name(page).fill('Dune Studio');
    await name(page).press('Enter');
    await expect(more).toHaveAttribute('aria-expanded', 'true');
    await expect(email).toBeFocused();
    await expect(email).toHaveAccessibleDescription(/Enter a full address/);
    await email.fill('');
    await more.click();

    // A refusal of Laravel opens it too.
    const { body, ...answer } = recorded('post-pipeline/validation-failed');
    api.on(CREATE, () => ({
        ...answer,
        body: { ...(body as object), errors: { contact_email: ['The contact email field must be valid.'] } },
    }));
    await name(page).press('Enter');
    await expect(email).toBeFocused();
    await expect(email).toHaveAccessibleDescription('The contact email field must be valid.');
    expect(api.sent(CREATE)).toHaveLength(1);
});

test('what was typed waits for the next time, and Cancel throws it away', async ({ page, api }) => {
    await page.goto(LEADS_PAGE);
    await inList(page).click();
    await expect(addDialog(page)).not.toContainText(LAST_TIME);
    await name(page).fill('Nettle');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(addDialog(page)).toHaveCount(0);
    // From another page of the workspace too.
    await page.getByRole('main').getByRole('link', { name: 'Aster Coffee' }).first().click();
    await expect(heading(page, 'Aster Coffee')).toBeVisible();
    await page.getByRole('button', { name: 'New' }).click();
    await page.getByRole('menuitem', { name: 'Add a lead' }).click();
    await expect(name(page)).toHaveValue('Nettle');
    await expect(addDialog(page)).toContainText(LAST_TIME);
    await unfold(page);
    await addDialog(page).getByLabel('Private notes').fill('Long thoughts');
    // Another page closes it, without a question.
    await page.goBack();
    await expect(heading(page, 'Leads')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await inList(page).click();
    // Its details are open, because there is something in them.
    await expect(addDialog(page).getByLabel('Private notes')).toHaveValue('Long thoughts');
    await expect(addDialog(page).getByLabel('Private notes')).toBeVisible();

    await addDialog(page).getByRole('button', { name: 'Cancel' }).click();
    await expect(addDialog(page)).toHaveCount(0);
    await inList(page).click();
    await expect(name(page)).toHaveValue('');
    await expect(addDialog(page).getByLabel('Private notes')).toBeHidden();
    await expect(addDialog(page)).not.toContainText(LAST_TIME);
    expect(api.sent(CREATE)).toEqual([]);
    expect(await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]))).not.toMatch(
        /Nettle|thoughts/,
    );
});

test('the currency is that of the latest lead with a value', async ({ page, api }) => {
    const { body, ...answer } = recorded('get-pipeline/success');
    const list = body as { entries: object[] };
    const worth = [
        { value_minor: '0', currency: 'EUR' },
        { value_minor: '500', currency: 'USD' },
        { value_minor: '500', currency: 'PHP' },
    ];
    const entries = list.entries.map((entry, index) => ({ ...entry, ...worth[index] }));
    api.on('GET /pipeline', () => ({ ...answer, body: { ...list, entries } }));
    await page.goto(LEADS_PAGE);
    await inList(page).click();
    await unfold(page);
    await expect(addDialog(page).getByRole('combobox', { name: 'Currency' })).toHaveText('USD');
});

test('over a lead that was opened directly, the currency comes with the answer about who may add', async ({
    page,
    api,
}) => {
    const { body, ...answer } = recorded('get-pipeline/success');
    const list = body as { entries: object[] };
    const euro = {
        ...answer,
        body: { ...list, entries: list.entries.map((entry) => ({ ...entry, value_minor: '500', currency: 'EUR' })) },
    };
    const currency = addDialog(page).getByRole('combobox', { name: 'Currency' });
    const open = async () => {
        await page.goto(LEAD_PAGE);
        await expect(heading(page, 'Aster Coffee')).toBeVisible();
        const late = held(euro);
        api.on('GET /pipeline', late.answer);
        await page.getByRole('button', { name: 'New' }).click();
        await page.getByRole('menuitem', { name: 'Add a lead' }).click();
        await unfold(page);
        await expect(currency).toHaveText('PHP');
        return late;
    };
    let late = await open();
    await name(page).fill('Dune');
    late.release();
    await expect(currency).toHaveText('EUR');
    await expect(name(page)).toHaveValue('Dune');

    // Not beside an amount.
    late = await open();
    await addDialog(page).getByLabel('Value').fill('5');
    late.release();
    await expect(addButton(page)).not.toHaveAttribute('aria-busy');
    await page.waitForTimeout(200);
    await expect(currency).toHaveText('PHP');

    // Nor over a choice, also if it is the same one again.
    late = await open();
    for (const code of ['USD', 'PHP']) {
        await currency.click();
        await page.getByRole('option', { name: code }).click();
        await expect(page.getByRole('listbox')).toHaveCount(0);
    }
    late.release();
    await expect(addButton(page)).not.toHaveAttribute('aria-busy');
    await page.waitForTimeout(200);
    await expect(currency).toHaveText('PHP');
});

test('the currency is known right after a lead was added', async ({ page, api }) => {
    const { body, ...answer } = recorded('get-pipeline/success');
    const list = body as { entries: object[] };
    const entries = list.entries.map((entry) => ({ ...entry, value_minor: '500', currency: 'EUR' }));
    api.on('GET /pipeline', () => ({ ...answer, body: { ...list, entries } }));
    serveLead(api, { id: '00000000-0000-4000-8000-000000000002', brand_name: 'Dune Studio' });
    await page.goto(LEADS_PAGE);
    await inList(page).click();
    await name(page).fill('Dune Studio');
    // From now on no list answers any more, so only what was read before can tell.
    api.on('GET /pipeline', held(recorded('get-pipeline/success')).answer);
    await addButton(page).click();
    await expect(heading(page, 'Dune Studio')).toBeVisible();
    await page.getByRole('button', { name: 'New' }).click();
    await page.getByRole('menuitem', { name: 'Add a lead' }).click();
    await unfold(page);
    await expect(addDialog(page).getByRole('combobox', { name: 'Currency' })).toHaveText('EUR');
});

test('a double click opens it, and does not close it again', async ({ page }) => {
    await page.goto(LEADS_PAGE);
    for (const pause of [60, 130, 200]) {
        const box = (await inList(page).boundingBox())!;
        const at = [box.x + box.width / 2, box.y + box.height / 2] as const;
        await page.mouse.click(...at);
        await page.waitForTimeout(pause);
        await page.mouse.click(...at);
        await page.waitForTimeout(400);
        await expect(addDialog(page), `${pause} ms`).toBeVisible();
        await expect(name(page)).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(addDialog(page)).toHaveCount(0);
    }
});

test('chosen again while it is open, it stays with what was typed', async ({ page, api }) => {
    await openAdd(page);
    await name(page).fill('Nettle');
    await name(page).evaluate((input) => (input.dataset.same = 'yes'));
    await page.keyboard.press('ControlOrMeta+k');
    await page.keyboard.type('add a');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('combobox', { name: 'Go to or create' })).toHaveCount(0);
    await expect(name(page)).toBeFocused();
    await expect(name(page)).toHaveValue('Nettle');
    await expect(name(page)).toHaveAttribute('data-same', 'yes');
    await expect(addDialog(page)).not.toContainText(LAST_TIME);
    expect(api.sent(CREATE)).toEqual([]);
});

test('typed text is only asked about where it would be lost', async ({ page, api }) => {
    new Account(api);
    await openAdd(page);
    const holds = () => page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
    expect(await holds()).toBe(false);
    await name(page).fill('Nettle');
    await expect.poll(holds).toBe(true);
    // Out of the workspace, through the command menu that opens over the dialog.
    await page.keyboard.press('ControlOrMeta+k');
    await page.keyboard.type('Second');
    await page.keyboard.press('Enter');
    const question = page.getByRole('alertdialog');
    await expect(question).toContainText('Discard this lead?');
    await expect(question).toContainText('The lead has not been added.');
    await expectAccessible(page);
    await question.getByRole('button', { name: 'Cancel' }).click();
    await expect(name(page)).toHaveValue('Nettle');

    // An ended session asks nothing, and the next person finds nothing.
    api.on(CREATE, 'post-pipeline/signed-out');
    api.on('GET /session/context', 'get-session-context/signed-out');
    await addButton(page).click();
    await expect(page).toHaveURL(/\/\?ended=session_ended/);
    const next = new Account(api, 'sign_in');
    next.user = { id: 2, name: 'Nia Next', email: 'nia@example.test' };
    await page.getByLabel('Email address').fill('nia@example.test');
    await page.getByLabel('Password').fill('a long password');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await inList(page).click();
    await expect(name(page)).toBeFocused();
    await expect(name(page)).toHaveValue('');
    await expect(addDialog(page)).not.toContainText(LAST_TIME);
});

test('over the form of a lead with changes, adding asks before those are lost', async ({ page, api }) => {
    await page.goto(LEAD_PAGE);
    await page.getByRole('button', { name: 'Edit' }).click();
    const notes = page.getByRole('dialog', { name: 'Edit lead' }).getByLabel('Private notes');
    await notes.fill('Long thoughts');
    await page.keyboard.press('ControlOrMeta+k');
    await page.keyboard.type('add a');
    await page.keyboard.press('Enter');
    await expect(name(page)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(addDialog(page)).toHaveCount(0);
    await expect(notes).toBeFocused();
    await page.keyboard.press('ControlOrMeta+k');
    await page.keyboard.type('add a');
    await page.keyboard.press('Enter');
    await name(page).fill('Dune Studio');
    await addButton(page).click();
    const question = page.getByRole('alertdialog');
    await expect(question).toContainText('Your unsaved changes to Aster Coffee will be lost.');
    await question.getByRole('button', { name: 'Cancel' }).click();
    await expect(addDialog(page)).toHaveCount(0);
    await expect(notes).toHaveValue('Long thoughts');
    await expect(page).toHaveURL(LEAD_PAGE);
    expect(api.sent(CREATE)).toHaveLength(1);
});

test('the form that cannot be loaded says so, and comes after a reload', async ({ page, api }) => {
    api.expectedErrors = /./;
    await page.route('**/assets/add-lead*.js', (route) => route.abort());
    await page.goto(LEADS_PAGE);
    await inList(page).click();
    await expect(addDialog(page).getByText('The form could not be opened')).toBeVisible();
    await expect(heading(page, 'Leads')).toHaveCount(0); // Behind a dialog nothing is announced.
    await expect(page.locator('#main h1')).toHaveText('Leads');
    await expectAccessible(page);
    await page.unroute('**/assets/add-lead*.js');
    await addDialog(page).getByRole('button', { name: 'Reload page' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await inList(page).click();
    await expect(name(page)).toBeFocused();
});

test('a form that is still loading is announced, and nothing is lost if it is closed', async ({ page }) => {
    let open = () => {};
    const waiting = new Promise<void>((resolve) => (open = resolve));
    await page.route('**/assets/add-lead*.js', async (route) => {
        await waiting;
        await route.continue();
    });
    await page.goto(LEADS_PAGE);
    await inList(page).click();
    await expect(addDialog(page).getByText('Opening the form')).toBeAttached();
    await page.keyboard.press('Escape');
    await expect(addDialog(page)).toHaveCount(0);
    await expect(inList(page)).toBeFocused();
    await inList(page).click();
    open();
    await expect(name(page)).toBeFocused();
});

test('until Laravel has said who may add, nothing is sent, and a failure says so', async ({ page, api }) => {
    await page.goto(LEAD_PAGE);
    await expect(heading(page, 'Aster Coffee')).toBeVisible();
    const late = held(recorded('post-login/rate-limited'));
    api.on('GET /pipeline', late.answer);
    await page.getByRole('button', { name: 'New' }).click();
    await page.getByRole('menuitem', { name: 'Add a lead' }).click();
    await name(page).fill('Dune Studio');
    await name(page).press('Enter');
    await expect(addButton(page)).toHaveAttribute('aria-busy', 'true');
    late.release();
    await expect(addDialog(page).getByText('We could not check what you may do now')).toBeVisible();
    await expect(addDialog(page)).not.toContainText('Your role changed');
    expect(api.sent(CREATE)).toEqual([]);
    api.on('GET /pipeline', 'get-pipeline/success');
    await addDialog(page).getByRole('button', { name: 'Check again' }).click();
    await expect(addButton(page)).toBeEnabled();
    await expect(name(page)).toHaveValue('Dune Studio');
});

test('offline, the dialog says why nothing can be added, and goes on by itself', async ({ page, api, context }) => {
    await page.goto(LEAD_PAGE);
    await expect(heading(page, 'Aster Coffee')).toBeVisible();
    api.on('GET /pipeline', 'post-login/rate-limited');
    const open = async () => {
        await page.getByRole('button', { name: 'New' }).click();
        await page.getByRole('menuitem', { name: 'Add a lead' }).click();
        await expect(name(page)).toBeFocused();
    };
    await open();
    await expect(addDialog(page).getByText('We could not check what you may do now')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(addDialog(page)).toHaveCount(0);
    api.on('GET /pipeline', 'get-pipeline/success');
    await context.setOffline(true);
    await open();
    await name(page).fill('Dune Studio');
    await expect(addDialog(page).getByText('You are offline')).toBeVisible();
    await expect(addButton(page)).toBeDisabled();
    await context.setOffline(false);
    await expect(addButton(page)).toBeEnabled();
    await expect(name(page)).toHaveValue('Dune Studio');
    await expect(addDialog(page).getByText('You are offline')).toHaveCount(0);
});

test('the parts of the form fit on every screen, and the buttons can be reached', async ({ page }) => {
    const width = page.viewportSize()!.width;
    await openAdd(page);
    await unfold(page);
    await addDialog(page).getByLabel('Private notes').fill(LONG.text);
    await name(page).fill(LONG.word);
    // A small phone, a page at 200%, and a phone whose keyboard takes half of the screen.
    for (const size of [
        { width, height: 844 },
        { width: 320, height: 640 },
        { width: 720, height: 450 },
        { width: 390, height: 380 },
        { width: 320, height: 256 },
    ]) {
        await page.setViewportSize(size);
        const what = `${size.width}x${size.height}`;
        await expect
            .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth), what)
            .toBeLessThanOrEqual(0);
        for (const part of [
            name(page),
            addDialog(page).getByLabel('Email'),
            addDialog(page).getByLabel('Private notes'),
            addButton(page),
        ]) {
            await part.focus();
            await part.scrollIntoViewIfNeeded();
            // Playwright's own check is wrong after WebKit's phone has got another size.
            await expect
                .poll(
                    () =>
                        part.evaluate((element) => {
                            const box = element.getBoundingClientRect();
                            return Math.min(box.bottom, innerHeight) - Math.max(box.top, 0) >= box.height * 0.3;
                        }),
                    what,
                )
                .toBe(true);
        }
        await addButton(page).click({ trial: true });
        const inside = await addDialog(page).evaluate((box) => box.scrollWidth - box.clientWidth);
        expect(inside, what).toBeLessThanOrEqual(0);
    }
    await expect(page).toHaveURL(`/w/${WORKSPACE}/leads`);
});
