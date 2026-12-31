import type { Page } from '@playwright/test';
import { recorded, WORKSPACE, type Recorded } from '../test/support/recorded';
import { Account, OTHER } from './support/account';
import { expect, test, type FakeApi } from './support/api';
import {
    addButton as add,
    addDialog,
    bodyOf,
    expectAccessible,
    expectFits,
    goInApp,
    held,
    LEAD,
    LEAD_PAGE,
    LEADS_PAGE,
    leadWith,
    LONG,
    NEW_PAGE,
    openAdd,
    serveLead,
    sessionAs,
    unfold,
} from './support/lead';

test.use({ timezoneId: 'Asia/Tokyo' });

const CREATE = 'POST /pipeline';
const UPDATE = `PATCH /pipeline/${LEAD}`;
const NEW_LEAD = '00000000-0000-4000-8000-000000000002';
const question = (page: Page) => page.getByRole('alertdialog');

/** Keeps the code of the list page back, as on a slow connection. The address then changes before the page does. */
async function holdListPage(page: Page) {
    let release = () => {};
    const open = new Promise<void>((resolve) => (release = resolve));
    await page.route(/\/lead-list-[^/]*\.js$/, async (route) => {
        await open;
        await route.continue();
    });
    return { release: () => release() };
}

/** The list, opened from a lead, so that Back is another page. */
async function fromLead(page: Page) {
    await page.goto(LEAD_PAGE);
    await expect(page.getByRole('heading', { level: 1, name: 'Aster Coffee' })).toBeVisible();
    await page.getByRole('main').getByRole('link', { name: 'Leads' }).click();
    await page.getByRole('link', { name: 'Add a lead' }).click();
    await expect(page.getByLabel('Brand name')).toBeFocused();
}

const inListAdd = (page: Page) => page.getByRole('main').getByRole('link', { name: 'Add a lead' }).click();

async function openFromMenu(page: Page) {
    await page.getByRole('button', { name: 'New' }).click();
    await page.getByRole('menuitem', { name: 'Add a lead' }).click();
    await expect(addDialog(page)).toBeVisible();
}

async function leaveDuringSave(page: Page, api: FakeApi) {
    serveLead(api);
    await fromLead(page);
    await page.getByLabel('Brand name').fill('Dune Studio');
    await add(page).click();
    await expect.poll(() => api.sent(CREATE).length).toBe(1);
    await page.evaluate(() => window.history.back());
    await question(page).getByRole('button', { name: 'Leave page' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Aster Coffee' })).toBeVisible();
    await expect(addDialog(page)).toHaveCount(0);
}

test.describe('adding a lead', () => {
    test.beforeEach(async ({ page, api }) => {
        api.on('GET /pipeline', 'get-pipeline/success');
        api.on(CREATE, 'post-pipeline/success');
        await openAdd(page);
    });

    test('sends what was typed and opens the new lead', async ({ page, api }) => {
        await unfold(page);
        serveLead(api, { id: NEW_LEAD, brand_name: 'Dune Studio' });
        await page.getByLabel('Brand name').fill(' Dune Studio ');
        await page.getByLabel('Value').fill('1,500.50');
        await page.getByLabel('Next action').fill('2026-12-28T09:30');
        await page.getByLabel('Contact').fill('Dee Dune');
        await page.getByLabel('Email').fill('dee@example.test');
        await page.getByLabel('Private notes').fill('Met at a fair.');
        await page.getByLabel('Currency').click();
        await page.getByRole('option', { name: 'EUR' }).click();
        await add(page).click();

        await expect(page.getByRole('heading', { level: 1, name: 'Dune Studio' })).toBeVisible();
        await expect(page).toHaveURL(new RegExp(`/leads/${NEW_LEAD}$`));
        await expect(page.locator('[data-message]').getByText('Dune Studio is added.').last()).toBeVisible();
        expect(bodyOf(api.sent(CREATE)[0])).toEqual({
            brand_name: 'Dune Studio',
            contact_name: 'Dee Dune',
            contact_email: 'dee@example.test',
            notes: 'Met at a fair.',
            value_minor: '150050',
            currency: 'EUR',
            next_action_due: '2026-12-28T00:30:00.000Z',
        });
        // Nothing is unsaved any more, and nothing waits for the next time.
        await page.getByRole('main').getByRole('link', { name: 'Leads' }).click();
        await page.getByRole('link', { name: 'Add a lead' }).click();
        await expect(addDialog(page).getByLabel('Brand name')).toHaveValue('');
        await expect(addDialog(page)).not.toContainText('last time');
    });

    test('a double click and Enter twice add one lead', async ({ page, api }) => {
        serveLead(api, { id: NEW_LEAD, brand_name: 'Dune Studio' });
        const late = held(recorded('post-pipeline/success'));
        api.on(CREATE, late.answer);
        const record = held(leadWith({ id: NEW_LEAD, brand_name: 'Dune Studio' }));
        api.on(`GET /pipeline/${NEW_LEAD}`, record.answer);
        await page.getByLabel('Brand name').fill('Dune Studio');
        await add(page).dblclick();
        await page.getByLabel('Brand name').press('Enter');
        await page.getByLabel('Brand name').press('Enter');
        // Two in the same moment, before anything is drawn.
        await page.evaluate(() => {
            const form = document.querySelector('form');
            form?.requestSubmit();
            form?.requestSubmit();
        });
        late.release();
        await expect(page).toHaveURL(new RegExp(NEW_LEAD));
        record.release();
        await expect(page.getByRole('heading', { level: 1, name: 'Dune Studio' })).toBeVisible();
        expect(api.sent(CREATE)).toHaveLength(1);
    });

    test('two submits in one moment add one lead', async ({ page, api }) => {
        serveLead(api, { id: NEW_LEAD, brand_name: 'Dune Studio' });
        await page.getByLabel('Brand name').fill('Dune Studio');
        await page.evaluate(() => {
            const form = document.querySelector('form');
            form?.requestSubmit();
            form?.requestSubmit();
        });
        await expect(page.getByRole('heading', { level: 1, name: 'Dune Studio' })).toBeVisible();
        expect(api.sent(CREATE)).toHaveLength(1);
    });

    test('stays locked while the new lead opens', async ({ page, api }) => {
        serveLead(api, { id: NEW_LEAD, brand_name: 'Dune Studio' });
        // The code of the next page comes late, so the form is still there after it was saved.
        let open = () => {};
        const waiting = new Promise<void>((resolve) => (open = resolve));
        await page.route('**/assets/lead-record*.js', async (route) => {
            await waiting;
            await route.continue();
        });
        await page.getByLabel('Brand name').fill('Dune Studio');
        const answered = page.waitForResponse((response) => response.request().method() === 'POST');
        await add(page).click();
        await answered;
        await page.evaluate(() => new Promise((next) => setTimeout(next, 200)));
        await page.evaluate(() => document.querySelector('form')?.requestSubmit());
        open();
        await expect(page.getByRole('heading', { level: 1, name: 'Dune Studio' })).toBeVisible();
        expect(api.sent(CREATE)).toHaveLength(1);
    });

    test('checks the shape before anything is sent', async ({ page, api }) => {
        await unfold(page);
        await page.getByLabel('Value').fill('12.345');
        await add(page).press('Enter');
        const name = page.getByLabel('Brand name');
        await expect(name).toBeFocused();
        await expect(name).toHaveAccessibleDescription('Enter the name of the brand.');
        await expect(page.getByLabel('Value')).toHaveAccessibleDescription('Enter an amount such as 1200 or 1200.50.');
        await expectAccessible(page);
        await expectFits(page);
        await name.fill('Dune Studio');
        await expect(name).toHaveAccessibleDescription('');
        expect(api.sent(CREATE)).toHaveLength(0);
    });

    test('puts every refusal of Laravel at its field', async ({ page, api }) => {
        api.on(CREATE, 'post-pipeline/validation-failed');
        await page.getByLabel('Brand name').fill('Dune Studio');
        await add(page).click();
        await expect(page.getByLabel('Brand name')).toBeFocused();
        for (const [label, text] of [
            ['Brand name', 'The brand name field is required.'],
            ['Value', 'The value minor field must be a string.'],
            ['Currency', 'The currency field format is invalid.'],
            ['Next action', 'The next action due field must be a valid date.'],
            ['Email', 'The contact email field must be a valid email address.'],
        ] as const) {
            await expect(page.getByLabel(label)).toHaveAccessibleDescription(new RegExp(text));
            await expect(page.getByLabel(label)).toHaveAttribute('aria-invalid', 'true');
        }
        await expect(page.getByLabel('Brand name')).toHaveValue('Dune Studio');
    });

    for (const [answer, text] of [
        ['post-pipeline/quota-exceeded', 'its record quota has been reached'],
        ['post-pipeline/plan-inactive', 'Workspace access is inactive'],
        ['post-pipeline/csrf-expired', 'Your session was refreshed. Please try again.'],
        ['post-pipeline/read-only', 'You do not have access to this.'],
        ['post-pipeline/registration-refused', 'Only workspace owners and admins'],
        ['post-login/rate-limited', 'Try again in 60 seconds.'],
    ] as const) {
        test(`says why it was not added: ${answer}`, async ({ page, api }) => {
            api.on(CREATE, answer);
            await page.getByLabel('Brand name').fill('Dune Studio');
            await add(page).click();
            const problem = page.getByRole('alert');
            await expect(problem).toContainText('Not added');
            await expect(problem).toContainText(text);
            await expect(page.locator(':focus')).toContainText('Not added');
            await expect(page.getByLabel('Brand name')).toHaveValue('Dune Studio');
            expect(api.sent(CREATE)).toHaveLength(1);
        });
    }

    test('offline, nothing is sent and nothing is lost', async ({ page, api, context }) => {
        await page.getByLabel('Brand name').fill('Dune Studio');
        await page.route('**/api/app/pipeline', (route) => route.abort('internetdisconnected'));
        await context.setOffline(true);
        await add(page).click();
        await expect(page.getByRole('alert')).toContainText('You are offline, so nothing was sent.');
        await expect(page.getByLabel('Brand name')).toHaveValue('Dune Studio');
        await context.setOffline(false);
        await page.evaluate(() => new Promise((next) => setTimeout(next, 300)));
        expect(api.sent(CREATE)).toHaveLength(0);
    });

    test('without an answer it helps to check, and adds nothing by itself', async ({ page, api }) => {
        api.on(CREATE, () => ({ status: 504, headers: { 'content-type': 'text/html' }, body: '' }));
        await page.getByLabel('Brand name').fill('aster coffee');
        await add(page).click();
        await expect(page.getByText('We do not know whether aster coffee was added')).toBeVisible();
        await expect(addDialog(page).getByRole('link', { name: 'Aster Coffee' })).toBeVisible();
        // What can be pressed or changes later stands beside the alert.
        await expect(page.getByRole('alert').locator('button, a, [role=status]')).toHaveCount(0);
        const search = new URL(api.sent('GET /pipeline').at(-1)?.url() ?? '').searchParams;
        expect(Object.fromEntries(search)).toEqual({ q: 'aster coffee', sort: 'added' });
        await expectAccessible(page);
        await expectFits(page);

        api.on('GET /pipeline', 'get-pipeline/empty');
        await page.getByRole('button', { name: 'Check again' }).click();
        await expect(page.getByText('No lead with this name is there now.')).toBeVisible();
        await expect(page.getByLabel('Brand name')).toHaveValue('aster coffee');
        expect(api.sent(CREATE)).toHaveLength(1);
    });

    test('the list during a save: no way out but another page, and the question ends with the save', async ({
        page,
        api,
    }) => {
        serveLead(api);
        const late = held(recorded('post-pipeline/success'));
        api.on(CREATE, late.answer);
        await fromLead(page);
        serveLead(api, { id: NEW_LEAD, brand_name: 'Dune Studio' });
        await page.getByLabel('Brand name').fill('Dune Studio');
        await add(page).click();
        await expect(addDialog(page).getByRole('button', { name: 'Cancel' })).toBeDisabled();
        const cross = addDialog(page).getByRole('button', { name: 'Close' });
        await expect(cross).toHaveAttribute('aria-disabled', 'true');
        await page.keyboard.press('Escape');
        await cross.click({ force: true });
        await page.mouse.click(2, 2);
        await expect(addDialog(page)).toBeVisible();
        await expect(question(page)).toHaveCount(0);

        await page.evaluate(() => window.history.back());
        await expect(question(page)).toContainText('Leave while it is being saved?');
        await expect(question(page)).toContainText('You will see a message about it.');
        await expect(question(page).getByRole('button', { name: 'Leave page' })).toBeVisible();
        await expect(question(page).getByRole('button', { name: 'Discard changes' })).toHaveCount(0);
        late.release();
        await expect(page.getByRole('heading', { level: 1, name: 'Dune Studio' })).toBeVisible();
        await expect(question(page)).toHaveCount(0);
        await expect(page).toHaveURL(new RegExp(`/leads/${NEW_LEAD}$`));
    });

    test('whoever leaves during a save is told how it ended, and is not brought back', async ({ page, api }) => {
        const late = held(recorded('post-pipeline/success'));
        api.on(CREATE, late.answer);
        await leaveDuringSave(page, api);
        late.release();
        await expect(page.locator('[data-message]').getByText('Dune Studio is added.').last()).toBeVisible();
        await expect(page).toHaveURL(new RegExp(LEAD));
        // It is there, so it does not wait for the next time.
        await openFromMenu(page);
        await expect(page.getByLabel('Brand name')).toHaveValue('');
    });

    test('whoever has left is not brought back while the next page still loads', async ({ page, api }) => {
        serveLead(api);
        const late = held(recorded('post-pipeline/success'));
        api.on(CREATE, late.answer);
        let open = () => {};
        const waiting = new Promise<void>((resolve) => (open = resolve));
        await page.route('**/assets/lead-record*.js', async (route) => {
            await waiting;
            await route.continue();
        });
        // The page of the lead comes before the list in the history, and its code never arrived.
        await page.goto(LEADS_PAGE);
        await expect(page.getByRole('heading', { level: 1, name: 'Leads' })).toBeVisible();
        await goInApp(page, LEAD_PAGE);
        await goInApp(page, LEADS_PAGE);
        await openFromMenu(page);
        await page.getByLabel('Brand name').fill('Dune Studio');
        await add(page).click();
        await page.evaluate(() => window.history.back());
        await question(page).getByRole('button', { name: 'Leave page' }).click();
        await expect(page).toHaveURL(new RegExp(LEAD));
        // The dialog goes at once, before the page does.
        await expect(addDialog(page)).toHaveCount(0);
        late.release();
        await expect(page.locator('[data-message]').getByText('Dune Studio is added.').last()).toBeVisible();
        await expect(page).toHaveURL(new RegExp(LEAD));
        open();
        await expect(page.getByRole('heading', { level: 1, name: 'Aster Coffee' })).toBeVisible();
        await expect(page).toHaveURL(new RegExp(LEAD));
    });

    for (const [answer, said, unclear] of [
        ['post-login/rate-limited', 'Dune Studio was not added', false],
        [null, 'We do not know whether Dune Studio was added', true],
    ] as const) {
        test(`after leaving, a save that did not work waits for the next time: ${said}`, async ({ page, api }) => {
            const late = held(
                answer ? recorded(answer) : { status: 504, headers: { 'content-type': 'text/html' }, body: '' },
            );
            api.on(CREATE, late.answer);
            await leaveDuringSave(page, api);
            // Until it is known, nothing is offered that could add it twice.
            await openFromMenu(page);
            await expect(page.getByLabel('Brand name')).toHaveValue('');
            await page.keyboard.press('Escape');
            await expect(addDialog(page)).toHaveCount(0);
            late.release();
            await expect(page.locator('[data-message]').getByText(said).last()).toBeVisible();
            await openFromMenu(page);
            await expect(page.getByLabel('Brand name')).toHaveValue('Dune Studio');
            await expect(addDialog(page).getByText('It is not added yet.')).toHaveCount(unclear ? 0 : 1);
            await expect(addDialog(page).getByRole('alert')).toHaveCount(unclear ? 1 : 0);
            await expect(addDialog(page).getByText('No lead with this name is there now.')).toHaveCount(
                unclear ? 1 : 0,
            );
            expect(api.sent(CREATE)).toHaveLength(1);
        });
    }

    test.describe('a result that is not clear', () => {
        const NO_ANSWER: Recorded = { status: 504, headers: { 'content-type': 'text/html' }, body: '' };
        const warning = (page: Page, name = 'Dune Studio') =>
            addDialog(page)
                .getByRole('alert')
                .filter({ hasText: `We do not know whether ${name} was added` });
        const field = (page: Page) => addDialog(page).getByLabel('Brand name');
        const LAST_TIME = 'It is not added yet.';
        const UNSURE = 'We do not know whether it was added.';
        const close = async (page: Page) => {
            await page.keyboard.press('Escape');
            await expect(addDialog(page)).toHaveCount(0);
        };

        test('is kept when it comes while the dialog fades out', async ({ page, api }) => {
            const late = held(NO_ANSWER);
            api.on(CREATE, late.answer);
            serveLead(api);
            await fromLead(page);
            await page.addStyleTag({
                content: '[role=dialog][data-state=closed] { animation-duration: 3s !important; }',
            });
            await field(page).fill('Dune Studio');
            await add(page).click();
            await expect.poll(() => api.sent(CREATE).length).toBe(1);
            await page.evaluate(() => window.history.back());
            await question(page).getByRole('button', { name: 'Leave page' }).click();
            await expect(page).toHaveURL(new RegExp(LEAD));
            late.release();
            await expect(page.locator('[data-message]').getByText('We do not know').last()).toBeVisible();
            // It was still there when the answer came.
            await expect(page.locator('[role=dialog][data-state=closed]')).toHaveCount(1);
            await expect(addDialog(page)).toHaveCount(0);
            await openFromMenu(page);
            await expect(warning(page)).toBeVisible();
            await expect(addDialog(page).getByText('No lead with this name is there now.')).toBeVisible();
            await expect(addDialog(page)).not.toContainText(LAST_TIME);
            await expect(field(page)).toHaveValue('Dune Studio');
            expect(api.sent(CREATE)).toHaveLength(1);
        });

        for (const [answer, said] of [
            [NO_ANSWER, 'We do not know whether Dune Studio was added'],
            [recorded('post-login/rate-limited'), 'Not added'],
        ] as const) {
            test(`belongs to the form that is saving, which the command menu does not replace: ${said}`, async ({
                page,
                api,
            }) => {
                const late = held(answer);
                api.on(CREATE, late.answer);
                await field(page).fill('Dune Studio');
                await add(page).click();
                await expect.poll(() => api.sent(CREATE).length).toBe(1);
                await page.keyboard.press('ControlOrMeta+k');
                await page.keyboard.type('add a');
                await page.keyboard.press('Enter');
                await expect(page.getByRole('combobox', { name: 'Go to or create' })).toHaveCount(0);
                await expect(field(page)).toHaveValue('Dune Studio');
                await expect(add(page)).toHaveAttribute('aria-busy', 'true');
                late.release();
                await expect(addDialog(page).getByRole('alert')).toContainText(said);
                await expect(field(page)).toHaveValue('Dune Studio');
                expect(api.sent(CREATE)).toHaveLength(1);
            });
        }

        for (const typed of ['', 'Elm Press']) {
            test(`comes to the next form, which has ${typed || 'nothing'} in it`, async ({ page, api }) => {
                const late = held(NO_ANSWER);
                api.on(CREATE, late.answer);
                await leaveDuringSave(page, api);
                await openFromMenu(page);
                await field(page).fill(typed);
                late.release();
                await expect(warning(page)).toBeVisible();
                await expect(addDialog(page).getByText('No lead with this name is there now.')).toBeVisible();
                await expect(field(page)).toHaveValue(typed);
                await expect(field(page)).toBeFocused();
                await expectAccessible(page);
                await close(page);
                await openFromMenu(page);
                await expect(warning(page)).toBeVisible();
                await expect(field(page)).toHaveValue(typed || 'Dune Studio');
                await expect(addDialog(page).getByText(LAST_TIME)).toHaveCount(typed ? 1 : 0);

                const cancel = async () => {
                    await addDialog(page).getByRole('button', { name: 'Cancel' }).click();
                    await expect(addDialog(page)).toHaveCount(0);
                    await openFromMenu(page);
                    await expect(addDialog(page).getByRole('alert')).toHaveCount(0);
                };
                await cancel();
                if (typed) {
                    // The form with Elm Press never showed this text, so it did not throw it away.
                    await expect(field(page)).toHaveValue('Dune Studio');
                    await expect(addDialog(page).getByText(UNSURE)).toBeVisible();
                    await expect(addDialog(page)).not.toContainText(LAST_TIME);
                    await cancel();
                }
                await expect(field(page)).toHaveValue('');
                expect(api.sent(CREATE)).toHaveLength(1);
            });
        }

        test('is awaited: the same name typed again is said to be on its way, and can be added', async ({
            page,
            api,
        }) => {
            const late = held(recorded('post-pipeline/success'));
            api.on(CREATE, late.answer);
            await leaveDuringSave(page, api);
            await openFromMenu(page);
            const hint = addDialog(page).getByText('Dune Studio is still being added.').filter({ visible: true });
            await field(page).fill('Elm Press');
            await expect(hint).toHaveCount(0);
            await field(page).fill(' dune studio');
            await expect(hint.first()).toBeVisible();
            await expect(addDialog(page).getByRole('status').filter({ hasText: 'still being added' })).toHaveCount(1);
            await expect(add(page)).toBeEnabled();
            await expectAccessible(page);
            await expectFits(page);
            late.release();
            await expect(hint).toHaveCount(0);
            await expect(page.locator('[data-message]')).toContainText('Dune Studio is added.');
            await expect(field(page)).toHaveValue(' dune studio');
            expect(api.sent(CREATE)).toHaveLength(1);
        });

        test('stays when a lead with another name is added after it', async ({ page, api }) => {
            api.on(CREATE, () => NO_ANSWER);
            await field(page).fill('Dune Studio');
            await add(page).click();
            await expect(warning(page)).toBeVisible();
            api.on(CREATE, 'post-pipeline/success');
            serveLead(api, { id: NEW_LEAD, brand_name: 'Elm Press' });
            await field(page).fill('Elm Press');
            await add(page).click();
            await expect(page).toHaveURL(new RegExp(NEW_LEAD));
            await expect(addDialog(page)).toHaveCount(0);
            await openFromMenu(page);
            await expect(warning(page)).toBeVisible();
            await expect(field(page)).toHaveValue('');
        });

        test('a refusal that comes to an empty form still leaves its text for the next time', async ({ page, api }) => {
            const late = held(recorded('post-login/rate-limited'));
            api.on(CREATE, late.answer);
            await leaveDuringSave(page, api);
            await openFromMenu(page);
            late.release();
            await expect(page.locator('[data-message]')).toContainText('Dune Studio was not added');
            await close(page);
            await openFromMenu(page);
            await expect(field(page)).toHaveValue('Dune Studio');
            await expect(addDialog(page).getByText(LAST_TIME)).toBeVisible();
            expect(api.sent(CREATE)).toHaveLength(1);
        });

        test('two of them wait together', async ({ page, api }) => {
            const late = held(NO_ANSWER);
            api.on(CREATE, late.answer);
            await leaveDuringSave(page, api);
            await openFromMenu(page);
            await field(page).fill('Elm Press');
            await add(page).click();
            await expect.poll(() => api.sent(CREATE).length).toBe(2);
            late.release();
            for (const name of ['Dune Studio', 'Elm Press']) await expect(warning(page, name)).toBeVisible();
            await expect(add(page)).toBeEnabled();
            await close(page);
            await openFromMenu(page);
            for (const name of ['Dune Studio', 'Elm Press']) await expect(warning(page, name)).toBeVisible();
            await expectFits(page);
            expect(api.sent(CREATE).map((request) => bodyOf(request).brand_name)).toEqual(['Dune Studio', 'Elm Press']);
        });

        test('stays after a later refusal, and goes with a success', async ({ page, api }) => {
            api.on(CREATE, () => NO_ANSWER);
            await field(page).fill('Dune Studio');
            await add(page).click();
            await expect(warning(page)).toBeVisible();
            api.on(CREATE, 'post-login/rate-limited');
            await add(page).click();
            await expect(addDialog(page).getByRole('alert').filter({ hasText: 'Not added' })).toBeVisible();
            await expect(page.locator(':focus')).toContainText('Not added');
            await expect(warning(page)).toBeVisible();
            await close(page);
            await inListAdd(page);
            await expect(warning(page)).toBeVisible();
            await expect(addDialog(page)).not.toContainText(LAST_TIME);

            api.on(CREATE, 'post-pipeline/success');
            serveLead(api, { id: NEW_LEAD, brand_name: 'Dune Studio' });
            await add(page).click();
            await expect(page).toHaveURL(new RegExp(NEW_LEAD));
            await expect(addDialog(page)).toHaveCount(0);
            await openFromMenu(page);
            await expect(field(page)).toHaveValue('');
            await expect(addDialog(page).getByRole('alert')).toHaveCount(0);
            expect(api.sent(CREATE)).toHaveLength(3);
        });
    });

    test('checks the amount again when its currency changes', async ({ page, api }) => {
        await unfold(page);
        const value = page.getByLabel('Value');
        const choose = async (code: string) => {
            await page.getByLabel('Currency').click();
            await page.getByRole('option', { name: code }).click();
        };
        await value.fill('12.50');
        await choose('JPY');
        await expect(value).toHaveAccessibleDescription('');
        await page.getByLabel('Brand name').fill('Dune Studio');
        await add(page).click();
        await expect(value).toHaveAccessibleDescription('Enter a whole amount. JPY has no decimals.');
        // Its text was about the other currency.
        await choose('EUR');
        await expect(value).toHaveAccessibleDescription('');
        await choose('JPY');
        await expect(value).toHaveAccessibleDescription('');
        await add(page).click();
        await expect(value).toHaveAccessibleDescription('Enter a whole amount. JPY has no decimals.');
        expect(api.sent(CREATE)).toHaveLength(0);
    });

    test('says that the name is taken, and stops nothing', async ({ page, api }) => {
        await unfold(page);
        const name = page.getByLabel('Brand name');
        const hint = page.getByText('There is already a lead with this name. You can add another.');
        const searches = () =>
            api
                .sent('GET /pipeline')
                .map((request) => new URL(request.url()).searchParams.get('q'))
                .filter((q) => q !== null);
        await name.fill('  ');
        await page.waitForTimeout(400);
        // Laravel is asked after a pause, and not at every key.
        await name.pressSequentially('Aster', { delay: 20 });
        await expect.poll(searches).toEqual(['Aster']);
        await expect(hint).toHaveCount(0);
        await name.fill('aster coffee ');
        await expect(hint).toBeVisible();
        await expect(name).toBeFocused();
        await expect(page.getByRole('link', { name: 'Open Aster Coffee' })).toHaveAttribute(
            'href',
            `${LEADS_PAGE}/${NEW_LEAD}`,
        );
        await expectAccessible(page);
        await expectFits(page);
        expect(searches()).toEqual(['Aster', 'aster coffee']);
        // It goes as soon as the name is another one.
        await name.press('x');
        expect(await hint.count()).toBe(0);
        await name.fill('aster coffee ');
        await expect(hint).toBeVisible();

        // The link needs no question, because the text waits.
        serveLead(api, { id: NEW_LEAD });
        await page.getByRole('link', { name: 'Open Aster Coffee' }).click();
        await expect(page).toHaveURL(new RegExp(NEW_LEAD));
        await expect(page.getByRole('heading', { level: 1, name: 'Aster Coffee' })).toBeFocused();
        await expect(addDialog(page)).toHaveCount(0);
        await openFromMenu(page);
        await expect(name).toHaveValue('aster coffee ');
        await expect(hint).toBeVisible();
        await add(page).click();
        await expect(addDialog(page)).toHaveCount(0);
        await expect(page).toHaveURL(new RegExp(NEW_LEAD));
        expect(api.sent(CREATE)).toHaveLength(1);
    });

    test('an answer about the last name is not shown for this one', async ({ page, api }) => {
        const late = held(recorded('get-pipeline/success'));
        api.on('GET /pipeline', async (request) =>
            request.url().includes('q=Aster') ? late.answer() : recorded('get-pipeline/empty'),
        );
        const name = page.getByLabel('Brand name');
        const asked = (q: string) => () => api.sent('GET /pipeline').some((request) => request.url().includes(q));
        await name.fill('Aster Coffee');
        await expect.poll(asked('q=Aster')).toBe(true);
        await name.fill('Elm Press');
        await expect.poll(asked('q=Elm')).toBe(true);
        late.release();
        await page.waitForTimeout(300);
        await expect(page.getByText('already a lead')).toHaveCount(0);
    });

    test('Enter does not wait for the check of the name', async ({ page, api }) => {
        serveLead(api, { id: NEW_LEAD });
        await page.getByLabel('Brand name').fill('Aster Coffee');
        await page.getByLabel('Brand name').press('Enter');
        await expect(page).toHaveURL(new RegExp(NEW_LEAD));
        expect(api.sent(CREATE)).toHaveLength(1);
    });

    for (const [what, target] of [
        ['the folded part', (page: Page) => addDialog(page).getByRole('button', { name: /^Value, next action/ })],
        ['the button that adds', add],
    ] as const) {
        test(`the hint waits for the end of a press on ${what}`, async ({ page, api }) => {
            const late = held(recorded('get-pipeline/success'));
            api.on('GET /pipeline', async (request) =>
                request.url().includes('q=') ? late.answer() : recorded('get-pipeline/success'),
            );
            api.on(CREATE, 'post-login/rate-limited');
            await page.getByLabel('Brand name').fill('Aster Coffee');
            await expect.poll(() => api.sent('GET /pipeline').some((r) => r.url().includes('q='))).toBe(true);
            const box = (await target(page).boundingBox())!;
            // Near its edge, where the move of a line would lose it.
            await page.mouse.move(box.x + 12, box.y + 4);
            await page.mouse.down();
            // A pressed button may look pressed, by a pixel.
            const pressed = (await target(page).boundingBox())!.y;
            const answered = page.waitForResponse((response) => response.url().includes('q='));
            late.release();
            await (await answered).finished();
            await page.waitForTimeout(300);
            expect((await target(page).boundingBox())!.y).toBeCloseTo(pressed, 0);
            await page.mouse.up();
            if (target === add) await expect.poll(() => api.sent(CREATE).length).toBe(1);
            else await expect(target(page)).toHaveAttribute('aria-expanded', 'true');
            await expect(page.getByText('There is already a lead with this name. You can add')).toBeVisible();
        });
    }

    test('an error goes as soon as its field is changed, and comes again with the next try', async ({ page, api }) => {
        await unfold(page);
        const [name, email] = [page.getByLabel('Brand name'), page.getByLabel('Email')];
        await email.fill('ana@brand');
        await add(page).click();
        await expect(name).toHaveAccessibleDescription('Enter the name of the brand.');
        await expect(email).toHaveAccessibleDescription('Add an ending, such as name@brand.com.');
        await email.press('End');
        await email.press('x');
        await expect(email).toHaveAccessibleDescription('');
        await expect(name).toHaveAccessibleDescription('Enter the name of the brand.');
        await name.fill(' ');
        await expect(name).toHaveAccessibleDescription('');
        await add(page).click();
        await expect(name).toHaveAccessibleDescription('Enter the name of the brand.');
        await expect(email).toHaveAccessibleDescription('Add an ending, such as name@brand.com.');
        expect(api.sent(CREATE)).toHaveLength(0);
    });

    test('a check of the name that fails stays quiet', async ({ page, api }) => {
        api.on('GET /pipeline', 'post-pipeline/validation-failed');
        await page.getByLabel('Brand name').fill('Dune Studio');
        await expect
            .poll(() => api.sent('GET /pipeline').some((request) => request.url().includes('q=Dune')))
            .toBe(true);
        await expect(page.getByRole('alert')).toHaveCount(0);
        await expect(page.getByText('already a lead')).toHaveCount(0);
    });

    test('keeps what was typed when the role changes meanwhile', async ({ page, api }) => {
        await unfold(page);
        await page.getByLabel('Private notes').fill('Long thoughts');
        api.on('GET /pipeline', 'get-pipeline/read-only');
        await page.clock.setFixedTime(Date.now() + 60_000);
        await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));
        await page.evaluate(() => new Promise((next) => setTimeout(next, 500)));
        await expect(page.getByLabel('Private notes')).toHaveValue('Long thoughts');
    });
});

test('a viewer gets the list and no form', async ({ page, api }) => {
    api.on('GET /session/context', () => sessionAs('viewer'));
    api.on('GET /pipeline', 'get-pipeline/read-only');
    await page.goto(NEW_PAGE);
    await expect(page.getByRole('note')).toContainText('You are a viewer here.');
    await expect(page).toHaveURL(LEADS_PAGE);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Add a lead' })).toHaveCount(0);
    await expectAccessible(page);
});

test('if Laravel says that nothing can be added, there is no form either', async ({ page, api }) => {
    api.on('GET /pipeline', 'get-pipeline/read-only');
    await page.goto(NEW_PAGE);
    const dialog = page.getByRole('dialog', { name: 'You cannot add leads' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('textbox')).toHaveCount(0);
    await expectAccessible(page);
    await dialog.getByRole('button', { name: 'Close' }).first().click();
    await expect(dialog).toHaveCount(0);
});

test.describe('editing a lead', () => {
    test.beforeEach(({ api }) => api.on('GET /pipeline', 'get-pipeline/success'));
    const sheet = (page: Page) => page.getByRole('dialog', { name: 'Edit lead' });
    const save = (page: Page) => sheet(page).getByRole('button', { name: 'Save changes' });
    async function open(page: Page) {
        await page.goto(LEAD_PAGE);
        await page.getByRole('button', { name: 'Edit' }).click();
        await expect(sheet(page).getByLabel('Brand name')).toBeFocused();
    }

    test('an address without an ending can stay, but not be typed', async ({ page, api }) => {
        serveLead(api, { contact_email: 'ana@localhost' });
        api.on(UPDATE, 'patch-pipeline-entry/success');
        await open(page);
        const email = sheet(page).getByLabel('Email');
        await sheet(page).getByLabel('Private notes').fill('My notes');
        await email.fill('ana@brand');
        await save(page).click();
        await expect(email).toHaveAccessibleDescription('Add an ending, such as name@brand.com.');
        expect(api.sent(UPDATE)).toHaveLength(0);
        await email.fill('ana@localhost');
        await expect(email).toHaveAccessibleDescription('');
        await save(page).click();
        await expect.poll(() => api.sent(UPDATE).length).toBe(1);
        expect(bodyOf(api.sent(UPDATE)[0])).toMatchObject({ contact_email: 'ana@localhost', notes: 'My notes' });
    });

    test('saves and shows the lead as Laravel has it', async ({ page, api }) => {
        const lead = serveLead(api);
        api.on(UPDATE, () => {
            lead.set({ brand_name: 'Aster Roasters', version: 2 });
            return recorded('patch-pipeline-entry/success');
        });
        await open(page);
        await expect(sheet(page).getByLabel('Value')).toHaveValue('25000');
        await expect(sheet(page).getByLabel('Next action')).toHaveValue('2026-02-01T18:00');
        await expectAccessible(page);
        await sheet(page).getByLabel('Brand name').fill('Aster Roasters ');
        await page.keyboard.press('Enter');
        await expect(page.getByRole('heading', { level: 1, name: 'Aster Roasters' })).toBeVisible();
        await expect(sheet(page)).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Edit' })).toBeFocused();
        expect(api.sent(UPDATE)).toHaveLength(1);
        expect(bodyOf(api.sent(UPDATE)[0])).toEqual({
            brand_name: 'Aster Roasters',
            contact_name: 'Ana Cruz',
            contact_email: 'ana@example.test',
            notes: 'Met at a fair.',
            value_minor: '2500000',
            currency: 'PHP',
            next_action_due: '2026-02-01T09:00:00+00:00',
            version: 1,
        });
        await page.getByRole('main').getByRole('link', { name: 'Leads' }).click();
        await expect(page).toHaveURL(new RegExp('/leads$'));
    });

    test('a version that came in the meantime is never overwritten unseen', async ({ page, api }) => {
        const lead = serveLead(api);
        api.on(UPDATE, (request) =>
            recorded(`patch-pipeline-entry/${bodyOf(request).version === 4 ? 'success' : 'version-conflict'}`),
        );
        await open(page);
        await sheet(page).getByLabel('Private notes').fill('My notes');
        lead.set({ notes: 'Their notes', contact_name: 'Bo Reyes', stage: 'active', version: 4 });
        // The page behind the form loads the new version by itself. The form must not take it over silently.
        await page.clock.setFixedTime(Date.now() + 60_000);
        await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));
        await expect.poll(() => api.sent('GET /pipeline/*').length).toBeGreaterThan(1);
        await expect(sheet(page).getByLabel('Contact')).toHaveValue('Ana Cruz');

        await save(page).click();
        const problem = sheet(page).getByRole('alert');
        await expect(problem).toContainText('It was changed in the meantime');
        await expect(problem).toContainText('Changed: Contact; Private notes; Stage, now Active.');
        await expect(sheet(page).getByLabel('Contact')).toHaveValue('Bo Reyes');
        await expect(sheet(page).getByLabel('Private notes')).toHaveValue('My notes');
        await expect(sheet(page).getByText('Saved by someone else: Their notes')).toBeVisible();
        expect(api.sent(UPDATE)).toHaveLength(1);
        expect(bodyOf(api.sent(UPDATE)[0])).toMatchObject({ version: 1 });
        await expectAccessible(page);

        await save(page).click();
        await expect(sheet(page)).toHaveCount(0);
        expect(bodyOf(api.sent(UPDATE)[1])).toMatchObject({
            notes: 'My notes',
            contact_name: 'Bo Reyes',
            version: 4,
        });
    });

    test('without an answer it loads the lead again and does not repeat the save', async ({ page, api }) => {
        const lead = serveLead(api);
        api.on(UPDATE, () => {
            lead.set({ notes: 'My notes', version: 2 });
            return { status: 502, headers: { 'content-type': 'text/html' }, body: '' };
        });
        await open(page);
        await sheet(page).getByLabel('Private notes').fill('My notes');
        await save(page).click();
        await expect(sheet(page).getByRole('alert')).toContainText('We do not know whether this was saved');
        await expect(sheet(page).getByRole('alert')).toContainText('the latest version has what you typed');
        expect(api.sent(UPDATE)).toHaveLength(1);
        // It is saved, so closing asks nothing.
        await sheet(page).getByRole('button', { name: 'Cancel' }).click();
        await expect(sheet(page)).toHaveCount(0);
    });

    for (const [end, answer] of [
        ['succeeds', 'patch-pipeline-entry/success'],
        ['fails', 'post-login/rate-limited'],
        ['is refused at a field', 'patch-pipeline-entry/validation-failed'],
    ] as const) {
        test(`the question about leaving ends when the save ${end}`, async ({ page, api }) => {
            serveLead(api);
            const late = held(recorded(answer));
            api.on(UPDATE, late.answer);
            await page.goto(LEADS_PAGE);
            await expect(page.getByRole('heading', { level: 1, name: 'Leads' })).toBeVisible();
            await goInApp(page, LEAD_PAGE);
            await page.getByRole('button', { name: 'Edit' }).click();
            await sheet(page).getByLabel('Private notes').fill('My notes');
            await save(page).press('Enter');
            await expect(save(page)).toHaveAttribute('aria-busy', 'true');
            await expect(save(page)).toBeFocused();
            await page.keyboard.press('Escape');
            await expect(question(page)).toHaveCount(0);
            await page.evaluate(() => window.history.back());
            await expect(question(page).getByRole('button', { name: 'Leave page' })).toBeVisible();
            late.release();
            await expect(question(page)).toHaveCount(0);
            await expect(page).toHaveURL(new RegExp(LEAD));
            if (end === 'succeeds') {
                await expect(sheet(page)).toHaveCount(0);
                await expect(page.getByRole('button', { name: 'Edit' })).toBeFocused();
            } else {
                await expect(sheet(page).getByLabel('Private notes')).toHaveValue('My notes');
                if (end === 'fails') await expect(page.locator(':focus')).toContainText('Not saved');
                else await expect(sheet(page).getByLabel('Brand name')).toBeFocused();
            }
        });
    }

    test('whoever has left hears of a failed save while the next page still loads', async ({ page, api }) => {
        serveLead(api);
        const late = held(recorded('post-login/rate-limited'));
        api.on(UPDATE, late.answer);
        const list = await holdListPage(page);
        await page.goto(`/w/${WORKSPACE}/leads/nothing`);
        await expect(page.getByRole('heading', { level: 1, name: 'We could not find this lead' })).toBeVisible();
        await goInApp(page, LEADS_PAGE);
        await goInApp(page, LEAD_PAGE);
        await page.getByRole('button', { name: 'Edit' }).click();
        await sheet(page).getByLabel('Private notes').fill('My notes');
        await save(page).press('Enter');
        await expect(save(page)).toHaveAttribute('aria-busy', 'true');
        await page.evaluate(() => window.history.back());
        await question(page).getByRole('button', { name: 'Leave page' }).click();
        await expect(page).toHaveURL(new RegExp('/leads$'));
        late.release();
        const message = page.locator('[data-message]').getByText('Your changes to Aster Coffee were not saved');
        await expect(message.last()).toBeVisible();
        list.release();
        await expect(page.getByRole('heading', { level: 1, name: 'Leads' })).toBeVisible();
        await expect(message.last()).toBeVisible();
    });

    test('typing during a save changes nothing', async ({ page, api }) => {
        serveLead(api);
        const late = held(recorded('post-login/rate-limited'));
        api.on(UPDATE, late.answer);
        await open(page);
        const notes = sheet(page).getByLabel('Private notes');
        await notes.fill('My notes');
        const name = sheet(page).getByLabel('Brand name');
        await name.press('Enter');
        await expect(save(page)).toHaveAttribute('aria-busy', 'true');
        await expect(name).toBeFocused();
        await page.keyboard.type('x');
        await notes.focus();
        await page.keyboard.type('x');
        late.release();
        await expect(sheet(page).getByRole('alert')).toContainText('Not saved');
        await expect(name).toHaveValue('Aster Coffee');
        await expect(notes).toHaveValue('My notes');
        expect(api.sent(UPDATE)).toHaveLength(1);
    });

    test('what was typed can be copied when the role allows no change any more', async ({ page, api }) => {
        api.on('GET /pipeline/*', 'get-pipeline-entry/success');
        await open(page);
        const notes = sheet(page).getByLabel('Private notes');
        await notes.fill('My notes');
        api.on('GET /pipeline/*', () => leadWith({}, false));
        await page.clock.setFixedTime(Date.now() + 60_000);
        await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));
        await expect(sheet(page).getByText('You can look at leads, but not change them')).toBeVisible();
        await expect(notes).toHaveValue('My notes');
        await expect(notes).toBeFocused();
        await expect(save(page)).toBeDisabled();
        await sheet(page).getByLabel('Brand name').press('Enter');
        await expectAccessible(page);
        await expectFits(page);
        await sheet(page).getByRole('button', { name: 'Cancel' }).click();
        await question(page).getByRole('button', { name: 'Discard changes' }).click();
        await expect(sheet(page)).toHaveCount(0);
        await expect(page.getByRole('heading', { level: 1, name: 'Aster Coffee' })).toBeFocused();
        await expect(page.getByRole('button', { name: 'Edit' })).toHaveCount(0);
        expect(api.sent(UPDATE)).toHaveLength(0);
    });

    test('what was typed can be copied when the lead was deleted', async ({ page, api }) => {
        api.on('GET /pipeline/*', 'get-pipeline-entry/success');
        api.on(UPDATE, 'patch-pipeline-entry/not-found');
        await open(page);
        await sheet(page).getByLabel('Private notes').fill('My notes');
        api.on('GET /pipeline/*', 'get-pipeline-entry/not-found');
        await save(page).click();
        await expect(sheet(page).getByRole('alert')).toContainText('It is no longer here.');
        await expect(sheet(page).getByLabel('Private notes')).toHaveValue('My notes');
        await sheet(page).getByRole('button', { name: 'Cancel' }).click();
        await question(page).getByRole('button', { name: 'Discard changes' }).click();
        await expect(page.getByRole('heading', { level: 1, name: 'We could not find this lead' })).toBeVisible();
        await expect(page.locator('#main')).toBeFocused();
    });

    test('asks on every way out of a changed form', async ({ page, api }) => {
        serveLead(api);
        await page.goto(LEADS_PAGE);
        await expect(page.getByRole('heading', { level: 1, name: 'Leads' })).toBeVisible();
        await goInApp(page, LEAD_PAGE);
        await page.getByRole('button', { name: 'Edit' }).click();
        const notes = sheet(page).getByLabel('Private notes');
        await notes.fill('My notes');
        const stay = async () => {
            await expect(question(page)).toContainText('Your unsaved changes to Aster Coffee will be lost.');
            await question(page).getByRole('button', { name: 'Cancel' }).click();
            await expect(question(page)).toHaveCount(0);
            await expect(notes).toHaveValue('My notes');
        };
        await notes.press('Escape');
        await stay();
        await sheet(page).getByRole('button', { name: 'Close' }).click();
        await stay();
        await page.evaluate(() => window.history.back());
        await stay();
        await expect(page).toHaveURL(new RegExp(LEAD));

        await sheet(page).getByRole('button', { name: 'Cancel' }).click();
        await question(page).getByRole('button', { name: 'Discard changes' }).click();
        await expect(sheet(page)).toHaveCount(0);
        await page.getByRole('button', { name: 'Edit' }).click();
        await expect(notes).toHaveValue('Met at a fair.');
    });

    test('asks before the tab closes, but not when the session has ended', async ({ page, api }) => {
        serveLead(api);
        await open(page);
        const holds = () => page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
        expect(await holds()).toBe(false);
        await sheet(page).getByLabel('Private notes').fill(LONG.text);
        await expect.poll(holds).toBe(true);
        await expectFits(page);

        let asked = false;
        page.on('dialog', (dialog) => {
            asked = true;
            void dialog.accept();
        });
        api.on(UPDATE, 'patch-pipeline-entry/signed-out');
        api.on('GET /session/context', 'get-session-context/signed-out');
        await save(page).click();
        await expect(page).toHaveURL(/\/\?ended=session_ended/);
        expect(asked).toBe(false);
    });
});

test('another workspace is another page, so it asks too', async ({ page, api }) => {
    new Account(api);
    // A first load takes long on a busy computer. The form has to stand soon after its last answer, not after the start.
    const mayAdd = page.waitForResponse((response) => response.url().endsWith('/pipeline'));
    await page.goto(NEW_PAGE);
    await mayAdd;
    const name = page.getByLabel('Brand name');
    await expect(name).toBeFocused();
    await goInApp(page, `/w/${OTHER}/leads`);
    await expect(name).toHaveCount(0);
    await page.evaluate(() => window.history.back());
    await expect(page).toHaveTitle(/Sample Studio/);
    await openFromMenu(page);
    await name.fill('Dune Studio');
    await page.evaluate(() => window.history.forward());
    await expect(question(page)).toContainText('Discard this lead?');
    await question(page).getByRole('button', { name: 'Cancel' }).click();
    await expect(name).toHaveValue('Dune Studio');
    await expect(page).toHaveURL(LEADS_PAGE);
    // What would be lost is gone with the workspace, also for whoever comes back.
    await page.evaluate(() => window.history.forward());
    await question(page).getByRole('button', { name: 'Discard changes' }).click();
    await expect(page).toHaveTitle(/Second Studio/);
    await page.evaluate(() => window.history.back());
    await expect(page).toHaveTitle(/Sample Studio/);
    await openFromMenu(page);
    await expect(name).toHaveValue('');
});

/** A message about a lead never shows in another workspace, so none may be promised there. */
for (const [form, path, button, words] of [
    ['a new lead', NEW_PAGE, 'Add lead', 'The lead may still be added, but'],
    ['an edited lead', LEAD_PAGE, 'Save changes', 'Your changes may still be saved, but'],
] as const) {
    test(`leaving the workspace while ${form} is being saved promises no message`, async ({ page, api }) => {
        new Account(api);
        serveLead(api);
        const late = held(recorded('post-pipeline/validation-failed'));
        api.on(CREATE, late.answer);
        api.on(UPDATE, late.answer);
        await page.goto(`/w/${OTHER}/leads`);
        await expect(page.locator('[data-row]').first()).toBeVisible();
        await goInApp(page, path);
        if (path === LEAD_PAGE) await page.getByRole('button', { name: 'Edit' }).click();
        await page.getByLabel('Brand name').fill('Dune Studio');
        await page.getByRole('button', { name: button }).click();
        await expect
            .poll(() => api.requests.some((request) => ['POST', 'PATCH'].includes(request.method())))
            .toBe(true);
        await page.evaluate(() => window.history.back());
        await expect(question(page)).toContainText(words);
        await expect(question(page)).toContainText('no message after you have left this workspace');
        await expect(question(page)).not.toContainText('You will see a message');
        await question(page).getByRole('button', { name: 'Leave page' }).click();
        late.release();
        await expect(page).toHaveTitle(/Second Studio/);
        await expect(page.locator('[data-message]')).toHaveCount(0);
    });
}

test('a save without an answer ends after 20 seconds, also when the browser has cleaned up its memory', async ({
    page,
    api,
}) => {
    await page.clock.install();
    api.on('GET /pipeline', 'get-pipeline/empty');
    const never = held(recorded('post-pipeline/success'));
    api.on(CREATE, never.answer);
    await openAdd(page);
    await page.getByLabel('Brand name').fill('Dune Studio');
    await add(page).click();
    await expect.poll(() => api.sent(CREATE).length).toBe(1);
    // WebKit forgets the signal of a request that nobody holds, once it collects what is not used any more.
    await page.evaluate(async () => {
        for (let round = 0; round < 40; round++) {
            Array.from({ length: 200_000 }, () => ({}));
            await new Promise((next) => requestAnimationFrame(next));
        }
    });
    await page.clock.runFor(20_000);
    await expect(page.getByRole('alert')).toContainText('We do not know whether Dune Studio was added');
    never.release();
});
