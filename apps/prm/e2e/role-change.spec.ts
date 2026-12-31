import type { Page, Request } from '@playwright/test';
import type { LeadDetail } from '../src/features/leads/api/schemas';
import type { Workspace } from '../src/lib/contracts/session';
import { lead, leadId } from '../test/support/lead-lists';
import { recorded, WORKSPACE, type Recorded } from '../test/support/recorded';
import { Account, OTHER } from './support/account';
import { expect, held, test, type FakeApi } from './support/api';
import {
    addDialog,
    bodyOf,
    expectAccessible,
    expectFits,
    goInApp,
    LEAD,
    LEAD_PAGE,
    LEADS_PAGE,
    leadWith,
} from './support/lead';
import { holdDrawing, LeadServer, moveButton, moveTo, rowOf, trafficOf } from './support/leads';
import { heading, refocus } from './support/page';

const CREATE = 'POST /pipeline';
const UPDATE = `PATCH /pipeline/${LEAD}`;
const RECORD = `GET /pipeline/${LEAD}`;
const CHANGED = 'Your role changed';

/** Laravel with a person whose role can change. Every answer follows the role of that moment. */
class Person {
    readonly #account: Account;
    #lead: Partial<LeadDetail> = {};
    #role: Workspace['role'] = 'member';

    constructor(api: FakeApi) {
        this.#account = new Account(api);
        this.role = 'member';
        api.on('GET /pipeline', (request) =>
            recorded(
                this.#mayWrite ? 'get-pipeline/success' : 'get-pipeline/read-only',
                request.headers()['x-workspace-id'] ?? WORKSPACE,
            ),
        );
        api.on('GET /pipeline/*', () => this.record());
        api.on(CREATE, () =>
            this.#mayWrite ? recorded('post-pipeline/success') : recorded('post-pipeline/read-only'),
        );
        api.on(UPDATE, (request) => {
            if (!this.#mayWrite) return recorded('post-pipeline/read-only');
            const isOld = bodyOf(request).version !== (this.#lead.version ?? 1);
            return recorded(`patch-pipeline-entry/${isOld ? 'version-conflict' : 'success'}`);
        });
    }

    get #mayWrite() {
        return this.#role !== 'viewer';
    }

    set role(role: Workspace['role']) {
        this.#role = role;
        this.change({ role });
    }

    change(changes: Partial<Account['workspaces'][number]>) {
        this.#account.workspaces = this.#account.workspaces.map((workspace) =>
            workspace.id === WORKSPACE ? { ...workspace, ...changes } : workspace,
        );
    }

    lose() {
        this.#account.problems = { [WORKSPACE]: 'membership_revoked' };
    }

    set lead(changes: Partial<LeadDetail>) {
        this.#lead = changes;
    }

    record(): Recorded {
        return leadWith(this.#lead, this.#mayWrite);
    }
}

interface Form {
    name: string;
    page: string;
    write: string;
    open: (page: Page) => Promise<void>;
    field: (page: Page) => ReturnType<Page['getByLabel']>;
    typed: string;
    save: (page: Page) => ReturnType<Page['getByRole']>;
}

const ADD: Form = {
    name: 'adding a lead',
    page: LEADS_PAGE,
    write: CREATE,
    open: async (page) => {
        await page.getByRole('button', { name: 'New' }).click();
        await page.getByRole('menuitem').click();
    },
    field: (page) => page.getByLabel('Brand name'),
    typed: 'Dune Studio',
    save: (page) => page.getByRole('button', { name: 'Add lead' }),
};
const EDIT: Form = {
    name: 'editing a lead',
    page: LEAD_PAGE,
    write: UPDATE,
    open: (page) => page.getByRole('button', { name: 'Edit' }).click(),
    field: (page) => page.getByRole('dialog').getByLabel('Private notes'),
    typed: 'Long thoughts',
    save: (page) => page.getByRole('button', { name: 'Save changes' }),
};
const NEXT: Form = {
    name: 'choosing the next action',
    page: LEAD_PAGE,
    write: UPDATE,
    open: async (page) => {
        await page.getByRole('button', { name: 'Change the next action' }).click();
        await page.getByRole('menuitem', { name: 'Choose a day' }).click();
    },
    field: (page) => page.getByLabel('Day and time'),
    typed: '2026-02-03T07:30',
    save: (page) => page.getByRole('dialog').getByRole('button', { name: 'Save' }),
};

/** The form and not the page behind it. */
const layer = (page: Page) => page.locator('form');
const readOnly = (page: Page) => layer(page).getByText('You can look at leads, but not change them');
const create = (page: Page) => page.locator('header').getByRole('button', { name: 'New', includeHidden: true });

const cannotAdd = (page: Page) => page.getByRole('dialog', { name: 'You cannot add leads' });

/** Marks the page that is drawn now. Another drawing from nothing has no mark. */
const markPage = (page: Page) => page.locator('#main h1').evaluate((title) => title.setAttribute('data-old', ''));
const marked = (page: Page) => page.locator('[data-old]');

/** In a field of one line, where Enter submits. */
const pressEnter = (page: Page) => layer(page).locator('input').first().press('Enter');

async function fill(page: Page, form: Form) {
    await page.goto(form.page);
    await form.open(page);
    await settled(page);
    await form.field(page).fill(form.typed);
}

/** The form has come in. The sheet comes from the side, and until then its buttons are not on the screen of a phone. */
const settled = (page: Page) =>
    page
        .getByRole('dialog')
        .evaluate((dialog) => Promise.all(dialog.getAnimations().map((motion) => motion.finished.catch(() => {}))));

async function expectReadOnly(page: Page, form: Form) {
    await expect(readOnly(page)).toBeVisible();
    await expect(form.field(page)).toHaveValue(form.typed);
    await expect(form.save(page)).toBeDisabled();
    await expect(create(page).filter({ visible: true })).toHaveCount(0);
}

/** The form can be saved, with what was typed. */
async function expectReady(page: Page, form: Form) {
    await expect(form.save(page)).toBeEnabled();
    await expect(form.save(page)).not.toHaveAttribute('aria-busy');
    await expect(readOnly(page)).toHaveCount(0);
    await expect(form.field(page)).toHaveValue(form.typed);
}

for (const form of [ADD, EDIT, NEXT]) {
    test.describe(form.name, () => {
        test('a refused save keeps what was typed, and it can be saved with a later role', async ({ page, api }) => {
            const person = new Person(api);
            await fill(page, form);
            person.role = 'viewer';
            await form.save(page).click();
            await expectReadOnly(page, form);
            await expect(page.getByRole('alert')).toContainText('What you typed is still here.');
            await expectAccessible(page);
            // Enter does not go round the button.
            await pressEnter(page);
            expect(api.sent(form.write)).toHaveLength(1);

            person.role = 'manager';
            await refocus(page);
            await expectReady(page, form);
            await form.save(page).click();
            await expect(layer(page)).toHaveCount(0);
            expect(api.sent(form.write)).toHaveLength(2);
            const [refused, saved] = api.sent(form.write).map(bodyOf);
            expect(saved).toEqual(refused);
        });

        test('a role that is noticed at the focus of the window goes down, up and down again', async ({
            page,
            api,
        }) => {
            const person = new Person(api);
            await fill(page, form);
            const field = form.field(page);
            await expect(field).toBeFocused();
            // It stands still, and does not come in again.
            await page.getByRole('dialog').evaluate((dialog) => {
                dialog.addEventListener('animationstart', ({ target }) => {
                    if (target === dialog) dialog.setAttribute('data-moved', '');
                });
            });
            person.role = 'viewer';
            await refocus(page);
            await expectReadOnly(page, form);
            await expect(field).toBeFocused();
            await expectFits(page);
            person.role = 'admin';
            await refocus(page);
            await expectReady(page, form);
            person.role = 'viewer';
            await refocus(page);
            await expectReadOnly(page, form);
            await expect(field).toBeFocused();
            await expect(page.locator('[data-moved]')).toHaveCount(0);
            expect(api.sent(form.write)).toEqual([]);
        });

        test('more rights take nothing away', async ({ page, api }) => {
            const person = new Person(api);
            await fill(page, form);
            const reads = api.sent('GET /pipeline').length + api.sent(RECORD).length;
            person.role = 'admin';
            await refocus(page);
            // What the old role had read is read again.
            await expect.poll(() => api.sent('GET /pipeline').length + api.sent(RECORD).length).toBeGreaterThan(reads);
            await expectReady(page, form);
        });

        test('cannot be saved until Laravel has said what the new role may do', async ({ page, api }) => {
            const person = new Person(api);
            await fill(page, form);
            const route = form === ADD ? 'GET /pipeline' : RECORD;
            const answer = () => (form === ADD ? recorded('get-pipeline/success') : person.record());
            const late = held(answer);
            api.on(route, late.answer);
            person.role = 'admin';
            await form.save(page).focus();
            await refocus(page);
            await expect(form.save(page)).toHaveAttribute('aria-disabled', 'true');
            await expect(form.save(page)).toBeFocused();
            await expect(form.field(page)).toHaveValue(form.typed);
            await pressEnter(page);
            await form.save(page).click({ force: true });
            // As the browser submits it, without the button.
            await page.evaluate(() => document.querySelector('form')?.requestSubmit());
            // Nothing that the old role had read stands behind the form.
            await expect(page.locator(form === ADD ? '[data-row] a' : '#main h1')).toHaveCount(0);

            api.on(route, 'post-login/rate-limited');
            late.release();
            await expectReady(page, form);
            person.role = 'owner';
            await refocus(page);
            await expect(layer(page).getByText('We could not check what you may do now')).toBeVisible();
            await expect(form.field(page)).toHaveValue(form.typed);
            await expectAccessible(page);
            api.on(route, answer);
            await layer(page).getByRole('button', { name: 'Check again' }).click();
            await expectReady(page, form);
            await expect(layer(page).locator(':focus')).toHaveCount(1);
            expect(api.sent(form.write)).toEqual([]);
        });

        for (const [end, answer] of [
            ['a success', form === ADD ? 'post-pipeline/success' : 'patch-pipeline-entry/success'],
            ['a refusal', 'post-pipeline/validation-failed'],
        ] as const) {
            test(`a save of the old role that ends later with ${end} is only called unclear`, async ({ page, api }) => {
                const person = new Person(api);
                await fill(page, form);
                const late = held(() => recorded(answer));
                api.on(form.write, late.answer);
                await form.save(page).click();
                await expect.poll(() => api.sent(form.write).length).toBe(1);
                person.role = 'admin';
                await refocus(page);
                // It is still under way, so nothing can be sent a second time.
                await expect.poll(() => api.sent(form === ADD ? 'GET /pipeline' : RECORD).length).toBeGreaterThan(1);
                await expect(form.save(page)).toHaveAttribute('aria-busy', 'true');
                await pressEnter(page);
                late.release();
                await expect(page.getByRole('alert')).toContainText(CHANGED);
                await expect(page.locator(':focus')).toContainText(CHANGED);
                await expect(page.locator('[data-message]')).toHaveCount(0);
                await expect(page).toHaveURL(new RegExp(`${form.page}$`));
                await expect(page.getByText('field is required')).toHaveCount(0);
                await expectReady(page, form);
                expect(api.sent(form.write)).toHaveLength(1);
            });
        }

        test('a switch directly after the change of the role starts anew', async ({ page, api }) => {
            const person = new Person(api);
            await page.goto(`/w/${OTHER}/leads`);
            await expect(page.locator('[data-row]').first()).toBeVisible();
            await goInApp(page, form.page);
            await form.open(page);
            await form.field(page).fill(form.typed);
            const late = held(() => person.record());
            api.on(RECORD, late.answer);
            person.role = 'viewer';
            await refocus(page);
            await expect(create(page).filter({ visible: true })).toHaveCount(0);
            await page.evaluate(() => window.history.back());
            // The question about unsaved changes still works. The dialog of the next action never asks.
            if (form !== NEXT) await page.getByRole('button', { name: 'Discard changes' }).click();
            await expect(page).toHaveTitle('Leads · Second Studio · WeavDash');
            late.release();
            await expect(layer(page)).toHaveCount(0);
            api.on(RECORD, () => person.record());
            await page.evaluate(() => window.history.forward());
            await expect(heading(page, form === ADD ? 'Leads' : 'Aster Coffee')).toBeVisible();
            await expect(page).toHaveTitle(/Sample Studio/);
            await expect(layer(page)).toHaveCount(0);
        });

        test('any other change of the workspace takes the form away', async ({ page, api }) => {
            const person = new Person(api);
            await fill(page, form);
            person.change({ role: 'admin', experience: 'professional' });
            await refocus(page);
            await expect(
                form === ADD ? heading(page, 'Clients') : page.getByRole('main').getByRole('link', { name: 'Clients' }),
            ).toBeVisible();
            await expect(layer(page)).toHaveCount(0);

            await page.reload();
            await form.open(page);
            const field = form === ADD ? page.getByLabel('Client name') : form.field(page);
            await field.fill(form.typed);
            person.lose();
            await refocus(page);
            await expect(heading(page, 'You cannot open this workspace')).toBeVisible();
            await expect(layer(page)).toHaveCount(0);
        });
    });
}

for (const form of [ADD, EDIT]) {
    test(`${form.name}: a save that ends in another kind of workspace is told to nobody`, async ({ page, api }) => {
        const person = new Person(api);
        await fill(page, form);
        const late = held(() => recorded(form === ADD ? 'post-pipeline/success' : 'patch-pipeline-entry/success'));
        api.on(form.write, late.answer);
        await form.save(page).click();
        await expect.poll(() => api.sent(form.write).length).toBe(1);
        // It opens at once, while the save is still running.
        person.change({ experience: 'professional' });
        await refocus(page);
        await expect(
            form === ADD ? heading(page, 'Clients') : page.getByRole('main').getByRole('link', { name: 'Clients' }),
        ).toBeVisible();
        const answered = page.waitForResponse((response) => response.request().method() !== 'GET');
        late.release();
        await (await answered).finished();
        await page.waitForTimeout(300);
        await expect(page.locator('[data-message]')).toHaveCount(0);
        await expect(page.getByText('We do not know')).toHaveCount(0);
        await page.getByRole('button', { name: 'New' }).click();
        await page.getByRole('menuitem').click();
        await expect(page.getByLabel('Client name')).toHaveValue('');
        await expect(addDialog(page).getByRole('alert')).toHaveCount(0);
        expect(api.sent(form.write)).toHaveLength(1);
    });
}

test('changes that were left while they were saved are told as unclear after a change of the role', async ({
    page,
    api,
}) => {
    const person = new Person(api);
    await page.goto(LEADS_PAGE);
    await page.locator('[data-row] a').first().click();
    await expect(heading(page, 'Aster Coffee')).toBeVisible();
    const late = held(() => recorded('patch-pipeline-entry/success'));
    api.on('PATCH /pipeline/*', late.answer);
    await EDIT.open(page);
    await settled(page);
    await EDIT.field(page).fill(EDIT.typed);
    await EDIT.save(page).click();
    await expect.poll(() => api.sent('PATCH /pipeline/*').length).toBe(1);
    await page.evaluate(() => window.history.back());
    await expect(page.getByRole('alertdialog')).toContainText('You will see a message about it.');
    await page.getByRole('button', { name: 'Leave page' }).click();
    await expect(heading(page, 'Leads')).toBeVisible();
    await markPage(page);
    person.role = 'viewer';
    await refocus(page);
    await expect(marked(page)).toHaveCount(0);
    late.release();
    const message = page.locator('[data-message]');
    await expect(message).toContainText('We do not know whether your changes to Aster Coffee were saved');
    await expect(message).toContainText('Your role changed while it was being saved. Look at it again.');
    await expect(message).not.toContainText('still here');
});

test('a form that nobody has typed in follows the role', async ({ page, api }) => {
    const person = new Person(api);
    await page.goto(ADD.page);
    await ADD.open(page);
    await expect(ADD.save(page)).toBeVisible();
    person.role = 'viewer';
    await refocus(page);
    await expect(cannotAdd(page)).toBeVisible();
    await expect(layer(page)).toHaveCount(0);
    // The button that opened it is gone with the right to add.
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(heading(page, 'Leads')).toBeFocused();
});

test('the form keeps the version it was opened with over changes of the role', async ({ page, api }) => {
    const person = new Person(api);
    await fill(page, EDIT);
    person.role = 'viewer';
    person.lead = { contact_name: 'Bo Reyes', version: 4 };
    await refocus(page);
    await expectReadOnly(page, EDIT);
    person.role = 'member';
    await refocus(page);
    await expectReady(page, EDIT);
    await EDIT.save(page).click();
    await expect(page.getByRole('alert')).toContainText('It was changed in the meantime');
    await expect(page.getByRole('alert')).toContainText('Changed: Contact.');
    await expectReady(page, EDIT);
    await EDIT.save(page).click();
    await expect(layer(page)).toHaveCount(0);
    expect(api.sent(UPDATE).map((request) => bodyOf(request).version)).toEqual([1, 4]);
});

for (const [answer, title] of [
    ['get-pipeline-entry/not-found', 'We could not find this lead'],
    ['post-pipeline/read-only', 'This lead could not be loaded'],
] as const) {
    test(`a lead that the new role may not see is gone with its form: ${answer}`, async ({ page, api }) => {
        const person = new Person(api);
        await fill(page, EDIT);
        api.on(RECORD, answer);
        person.role = 'viewer';
        await refocus(page);
        await expect(heading(page, title)).toBeVisible();
        await expect(layer(page)).toHaveCount(0);
        await expect(page.getByText('Aster Coffee')).toHaveCount(0);
    });
}

test('a read of the old role that arrives late is never shown', async ({ page, api }) => {
    // The answers arrive although the app has given up the requests, as an answer on its way can.
    await page.addInitScript(() => {
        const real = window.fetch.bind(window);
        window.fetch = (input, init) => {
            if (!(input instanceof Request) || input.method !== 'GET') return real(input, init);
            return real(input.url, { headers: input.headers, credentials: input.credentials });
        };
    });
    const person = new Person(api);
    await fill(page, EDIT);
    const old = held(() => leadWith({ brand_name: 'Old Name' }));
    api.on(RECORD, old.answer);
    await page.clock.setFixedTime(Date.now() + 60_000);
    await refocus(page);
    await expect.poll(() => api.sent(RECORD).length).toBe(2);

    const next = held(() => leadWith({ brand_name: 'New Name' }, false));
    api.on(RECORD, next.answer);
    person.role = 'viewer';
    await refocus(page);
    await expect.poll(() => api.sent(RECORD).length).toBe(3);
    const names = page.locator('#main h1');
    await expect(names).toHaveCount(0);
    const arrived = page.waitForResponse((response) => response.url().endsWith(LEAD));
    old.release();
    await (await arrived).finished();
    await page.evaluate(() => new Promise((done) => setTimeout(done, 300)));
    await expect(names).toHaveCount(0);
    next.release();
    await expect(names).toHaveText('New Name');
    await expectReadOnly(page, EDIT);
});

for (const [answer, title] of [
    [null, 'Aster Coffee'],
    ['post-login/rate-limited', 'This lead could not be loaded'],
] as const) {
    test(`a dialog that went with its lead does not come back with another role: ${answer ?? 'lead found'}`, async ({
        page,
        api,
    }) => {
        const person = new Person(api);
        await fill(page, NEXT);
        api.on(RECORD, 'get-pipeline-entry/not-found');
        await page.clock.setFixedTime(Date.now() + 60_000);
        await refocus(page);
        await expect(heading(page, 'We could not find this lead')).toBeVisible();
        await expect(page.getByRole('dialog')).toHaveCount(0);

        api.on(RECORD, answer ?? (() => person.record()));
        person.role = 'admin';
        await refocus(page);
        await expect(heading(page, title)).toBeVisible();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(layer(page)).toHaveCount(0);
    });
}

/** Ways to take a form off the screen. None may leave it registered as open. */
const ENDS: [string, Form, (page: Page, api: FakeApi) => Promise<void>][] = [
    ['closing the edit form', EDIT, (page) => discard(page)],
    ['closing the dialog', NEXT, (page) => page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()],
    ['saving the edit form', EDIT, (page) => EDIT.save(page).click()],
    ['saving the dialog', NEXT, (page) => NEXT.save(page).click()],
    [
        'closing the edit form of a lead that is gone',
        EDIT,
        async (page, api) => {
            api.on(RECORD, 'get-pipeline-entry/not-found');
            await page.clock.setFixedTime(Date.now() + 60_000);
            await refocus(page);
            await expect.poll(() => api.sent(RECORD).length).toBeGreaterThan(1);
            await expect(EDIT.field(page)).toHaveValue(EDIT.typed);
            await discard(page);
            await expect(heading(page, 'We could not find this lead')).toBeVisible();
        },
    ],
    [
        'losing the lead under the dialog',
        NEXT,
        async (page, api) => {
            api.on(RECORD, 'get-pipeline-entry/not-found');
            await page.clock.setFixedTime(Date.now() + 60_000);
            await refocus(page);
            await expect(heading(page, 'We could not find this lead')).toBeVisible();
        },
    ],
];
async function discard(page: Page) {
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('button', { name: 'Discard changes' }).click();
}

for (const [name, form, end] of ENDS) {
    test(`no form counts as open after ${name}`, async ({ page, api }) => {
        const person = new Person(api);
        await fill(page, form);
        await end(page, api);
        await expect(page.getByRole('dialog')).toHaveCount(0);
        // A page without a form is drawn anew for another role, unless one still counts as open.
        await goInApp(page, LEADS_PAGE);
        await expect(page.locator('[data-row]').first()).toBeVisible();
        await markPage(page);
        person.role = 'viewer';
        await refocus(page);
        await expect(create(page).filter({ visible: true })).toHaveCount(0);
        await expect(marked(page)).toHaveCount(0);
        await expect(page.locator('#main h1')).toHaveText('Leads');
    });
}

test('a new lead whose text was removed again does not count as open', async ({ page, api }) => {
    const person = new Person(api);
    await fill(page, ADD);
    await ADD.field(page).fill('');
    person.role = 'viewer';
    await refocus(page);
    await expect(cannotAdd(page)).toBeVisible();
});

/** Adding is a dialog beside the page, so the page behind it starts anew while the form stays. */
test.describe('behind the dialog that adds a lead', () => {
    for (const [what, address, old] of [
        ['a list', LEADS_PAGE, '[data-row]'],
        ['a lead', LEAD_PAGE, '#main h1'],
    ] as const) {
        test(`${what} is drawn anew, and shows nothing of the old role`, async ({ page, api }) => {
            const person = new Person(api);
            await page.goto(address);
            await expect(page.locator(old).first()).toBeVisible();
            await markPage(page);
            await ADD.open(page);
            await ADD.field(page).fill(ADD.typed);
            const route = address === LEADS_PAGE ? 'GET /pipeline' : RECORD;
            const late = held(() => (address === LEADS_PAGE ? recorded('get-pipeline/read-only') : person.record()));
            api.on(route, late.answer);
            person.role = 'viewer';
            await refocus(page);
            await expect(page.locator(old)).toHaveCount(0);
            await expect(marked(page)).toHaveCount(0);
            await expect(ADD.field(page)).toHaveValue(ADD.typed);
            await expect(ADD.field(page)).toBeFocused();
            await expect(ADD.save(page)).toBeDisabled();
            late.release();
            await expect(page.locator(old).first()).toBeAttached();
            await expectReadOnly(page, ADD);
            await expect(ADD.field(page)).toBeFocused();
            await expect(page).toHaveURL(address);
            await expect(page.locator('#main').getByText(/You can look at leads|You are a viewer/)).toHaveCount(1);
            await addDialog(page).getByRole('button', { name: 'Cancel' }).click();
            await expect(page.locator('#main h1')).toBeFocused();
            expect(api.sent(CREATE)).toEqual([]);
        });
    }

    test('what waits for the next time stays with another role, and goes with the workspace', async ({ page, api }) => {
        const person = new Person(api);
        await fill(page, ADD);
        await page.keyboard.press('Escape');
        await expect(addDialog(page)).toHaveCount(0);
        person.role = 'admin';
        await markPage(page);
        await refocus(page);
        await expect(marked(page)).toHaveCount(0);
        await ADD.open(page);
        await expect(ADD.field(page)).toHaveValue(ADD.typed);
        await page.keyboard.press('Escape');
        await expect(addDialog(page)).toHaveCount(0);

        // Kept for this visit only: nobody finds it who comes here later.
        await goInApp(page, `/w/${OTHER}/leads`);
        await expect(page).toHaveTitle(/Second Studio/);
        await ADD.open(page);
        await expect(ADD.field(page)).toHaveValue('');
        await page.keyboard.press('Escape');
        await goInApp(page, LEADS_PAGE);
        await expect(page).toHaveTitle(/Sample Studio/);
        await ADD.open(page);
        await expect(ADD.field(page)).toHaveValue('');
    });

    /** A save that was left. Its answer is still on the way when the role changes. */
    async function leaveSaving(page: Page, api: FakeApi, person: Person, role: Workspace['role'], again: boolean) {
        await page.goto(LEADS_PAGE);
        await page.locator('[data-row] a').first().click();
        await expect(heading(page, 'Aster Coffee')).toBeVisible();
        const late = held(() => recorded('post-pipeline/success'));
        api.on(CREATE, late.answer);
        await ADD.open(page);
        await ADD.field(page).fill(ADD.typed);
        await ADD.save(page).click();
        await expect.poll(() => api.sent(CREATE).length).toBe(1);
        await page.evaluate(() => window.history.back());
        await expect(page.getByRole('alertdialog')).toContainText('You will see a message about it.');
        await page.getByRole('button', { name: 'Leave page' }).click();
        await expect(heading(page, 'Leads')).toBeVisible();
        await expect(addDialog(page)).toHaveCount(0);
        await markPage(page);
        if (again) {
            await ADD.open(page);
            await expect(ADD.field(page)).toHaveValue('');
        }
        person.role = role;
        await refocus(page);
        await expect(marked(page)).toHaveCount(0);
        return late;
    }
    const UNCLEAR = 'We do not know whether Dune Studio was added';

    test('a save that was left, and whose role then changed, is told as unclear', async ({ page, api }) => {
        const late = await leaveSaving(page, api, new Person(api), 'admin', false);
        late.release();
        await expect(page.locator('[data-message]')).toContainText(UNCLEAR);
        await expect(page.locator('[data-message]')).toContainText(CHANGED);
        await ADD.open(page);
        await expect(ADD.field(page)).toHaveValue(ADD.typed);
        await expect(addDialog(page).getByRole('alert')).toContainText(UNCLEAR);
        await expect(addDialog(page).getByRole('alert')).toContainText(CHANGED);
        expect(api.sent(CREATE)).toHaveLength(1);
    });

    test('it is told to someone who may not add any more', async ({ page, api }) => {
        const late = await leaveSaving(page, api, new Person(api), 'viewer', false);
        late.release();
        await expect(page.locator('[data-message]')).toContainText(UNCLEAR);
        await expect(create(page)).toHaveCount(0);
        expect(api.sent(CREATE)).toHaveLength(1);
    });

    for (const role of ['admin', 'viewer'] as const) {
        test(`it comes to a form that is open again: ${role}`, async ({ page, api }) => {
            const late = await leaveSaving(page, api, new Person(api), role, true);
            late.release();
            const dialog = page.getByRole('dialog');
            await expect(dialog.getByRole('alert').filter({ hasText: UNCLEAR })).toBeVisible();
            await page.keyboard.press('Escape');
            await expect(dialog).toHaveCount(0);
            await expect(page.locator('[data-message]')).toContainText(UNCLEAR);
            expect(api.sent(CREATE)).toHaveLength(1);
        });
    }

    test('nothing of it comes to another workspace', async ({ page, api }) => {
        const late = await leaveSaving(page, api, new Person(api), 'admin', false);
        await goInApp(page, `/w/${OTHER}/leads`);
        await expect(page).toHaveTitle(/Second Studio/);
        const answered = page.waitForResponse((response) => response.request().method() === 'POST');
        late.release();
        await (await answered).finished();
        // It is entered only now, after the running save.
        await expect
            .poll(() => api.sent('GET /pipeline').some((request) => request.headers()['x-workspace-id'] === OTHER))
            .toBe(true);
        await page.waitForTimeout(300);
        await expect(page.locator('[data-message]')).toHaveCount(0);
        await ADD.open(page);
        await expect(ADD.field(page)).toHaveValue('');
        await page.waitForTimeout(300);
        await expect(page.getByText('Dune Studio')).toHaveCount(0);
        await expect(addDialog(page).getByRole('alert')).toHaveCount(0);
    });
});

/** Moves of the old role, and what stands on the screen because of them. */
test.describe('moving leads', () => {
    const LIST = `/w/${WORKSPACE}/leads?view=table`;
    const PAGE = `/w/${WORKSPACE}/leads/${leadId(2)}`;
    const MOVE = 'POST /pipeline/*/stage';
    const LISTS = 'GET /pipeline';
    const names = (page: Page) => page.locator('[data-row] a');
    const message = (page: Page) => page.locator('[data-message]');
    const stageButton = (page: Page, stage: string) =>
        page.getByRole('button', { name: `Stage: ${stage}. Change it`, includeHidden: true });

    /** Three leads. Lead 1 has the latest activity. */
    function start(api: FakeApi) {
        const person = new Person(api);
        const leads = [1, 2, 3].map((number) =>
            lead(number, { stage: 'pitched', version: 1, last_activity_at: `2026-01-10T10:00:0${9 - number}+00:00` }),
        );
        const server = new LeadServer(api, leads);
        const become = (role: Workspace['role']) => {
            server.canWrite = role !== 'viewer';
            person.role = role;
        };
        return { server, become };
    }

    for (const role of ['viewer', 'admin'] as const) {
        test(`a move from the list that is running is forgotten: ${role}`, async ({ page, api }) => {
            const { become } = start(api);
            const late = held(() => recorded('post-pipeline-entry-stage/success'));
            api.on(MOVE, late.answer);
            await page.goto(LIST);
            await moveTo(page, 2, 'Lost');
            await expect(rowOf(page, 2)).toContainText('Lost');
            // The list is old now. Its next read waits for the end of the move, and meanwhile the session finds the role.
            await page.clock.setFixedTime(Date.now() + 120_000);
            become(role);
            await refocus(page);
            await expect(rowOf(page, 2)).toContainText('Pitched');
            await expect(page.getByText('Saving…')).toHaveCount(0);
            await expect(moveButton(page, 2)).toHaveCount(role === 'viewer' ? 0 : 1);
            const from = api.requests.length;
            const answered = page.waitForResponse((response) => response.url().endsWith('/stage'));
            late.release();
            await (await answered).finished();
            await page.waitForTimeout(300);
            await expect(rowOf(page, 2)).toContainText('Pitched');
            await expect(message(page)).toHaveCount(0);
            expect(trafficOf(api, from)).toEqual([]);
        });

        test(`a menu that is open closes and sends nothing: ${role}`, async ({ page, api }) => {
            const { server, become } = start(api);
            for (const [address, button, route] of [
                [LIST, moveButton(page, 2), LISTS],
                [PAGE, stageButton(page, 'Pitched'), 'GET /pipeline/*'],
            ] as const) {
                become('member');
                await page.goto(address);
                await button.click();
                await expect(page.getByRole('menuitemradio', { name: 'Active' })).toBeVisible();
                const from = api.requests.length;
                const late = held(() => (route === LISTS ? server.list(request!) : server.record(request!)));
                let request: Request | undefined;
                api.on(route, (asked) => {
                    request = asked;
                    return late.answer();
                });
                become(role);
                await refocus(page);
                await expect(page.getByRole('menu')).toHaveCount(0);
                // Until Laravel has answered for the new role there is nothing to press.
                await expect(button).toHaveCount(0);
                late.release();
                await expect(page.getByText(address === LIST ? 'Lead 3' : 'Private notes').first()).toBeVisible();
                await expect(button).toHaveCount(role === 'viewer' ? 0 : 1);
                await expect(page.getByRole('menu')).toHaveCount(0);
                expect(trafficOf(api, from).filter((sent) => !sent.startsWith('GET'))).toEqual([]);
            }
        });

        test(`a move cannot be taken back any more: ${role}`, async ({ page, api }) => {
            const { server, become } = start(api);
            await page.goto(LIST);
            await moveTo(page, 2, 'Active');
            await expect(page.getByRole('button', { name: 'Move back: Lead 2' })).toBeVisible();
            let release = () => {};
            const open = new Promise<void>((resolve) => (release = resolve));
            api.on(LISTS, async (request) => (await open, server.list(request)));
            become(role);
            await refocus(page);
            // It is gone before Laravel has said what the new role may do.
            await expect(message(page)).toHaveCount(0);
            await expect(page.locator('[data-row]')).toHaveCount(0);
            release();
            await expect(rowOf(page, 2)).toContainText('Active');
            await expect(message(page)).toHaveCount(0);
            expect(api.sent(MOVE)).toHaveLength(1);
        });

        test(`a running move of the lead does not stand behind its open form: ${role}`, async ({ page, api }) => {
            const { become } = start(api);
            const late = held(() => recorded('post-pipeline-entry-stage/success'));
            api.on(MOVE, late.answer);
            await page.goto(PAGE);
            // On a slow device the form can be opened before the page has drawn that the lead is being moved.
            await stageButton(page, 'Pitched').click();
            await expect(page.getByRole('menuitemradio', { name: 'Active' })).toBeVisible();
            const drawing = await holdDrawing(page);
            await page.evaluate(() => {
                const item = [...document.querySelectorAll<HTMLElement>('[role=menuitemradio]')].find(
                    ({ textContent }) => textContent === 'Active',
                );
                item?.click();
                [...document.querySelectorAll('button')].find(({ textContent }) => textContent === 'Edit')?.click();
            });
            await expect.poll(() => api.sent(MOVE).length).toBe(1);
            await drawing.draw();
            await EDIT.field(page).fill(EDIT.typed);
            const header = page.locator('#main header').last();
            await expect(header).toContainText('Active');

            become(role);
            await refocus(page);
            if (role === 'viewer') await expectReadOnly(page, EDIT);
            else await expectReady(page, EDIT);
            await expect(header).toContainText('Pitched');
            await expect(header).not.toContainText('Active');
            const from = api.requests.length;
            const answered = page.waitForResponse((response) => response.url().endsWith('/stage'));
            late.release();
            await (await answered).finished();
            await page.waitForTimeout(300);
            await expect(header).toContainText('Pitched');
            await expect(message(page)).toHaveCount(0);
            await expect(EDIT.field(page)).toHaveValue(EDIT.typed);
            expect(trafficOf(api, from)).toEqual([]);
        });
    }

    test('the list starts anew with the order of Laravel, and then keeps it as before', async ({ page, api }) => {
        const { server, become } = start(api);
        await page.goto(LIST);
        await expect(names(page)).toHaveText(['Lead 1', 'Lead 2', 'Lead 3']);
        await moveTo(page, 3, 'Active');
        await expect(message(page)).toContainText('Lead 3 moved to Active.');
        await expect(names(page)).toHaveText(['Lead 1', 'Lead 2', 'Lead 3']);
        become('admin');
        await refocus(page);
        await expect(names(page)).toHaveText(['Lead 3', 'Lead 1', 'Lead 2']);
        // A mark of the old role would now let the rows move, or stay when they should not.
        server.rename(leadId(1), 'Read again');
        await moveTo(page, 2, 'Lost');
        await expect(rowOf(page, 1)).toContainText('Read again');
        await expect(names(page)).toHaveText(['Lead 3', 'Lead 1', 'Lead 2']);
        server.rename(leadId(1), 'Read later');
        await page.clock.setFixedTime(Date.now() + 120_000);
        await refocus(page);
        await expect(rowOf(page, 1)).toContainText('Read later');
        await expect(names(page)).toHaveText(['Lead 2', 'Lead 3', 'Lead 1']);
    });
});

test.describe('on a slow device, where answers come before anything is drawn', () => {
    test('two changes of the role keep the form, and the last one counts', async ({ page, api }) => {
        const person = new Person(api);
        await fill(page, EDIT);
        const drawing = await holdDrawing(page);
        for (const [role, reads] of [
            ['viewer', 2],
            ['admin', 3],
            ['viewer', 4],
        ] as const) {
            person.role = role;
            await refocus(page);
            await expect.poll(() => api.sent(RECORD).length).toBe(reads);
        }
        await drawing.draw();
        await expectReadOnly(page, EDIT);
        expect(api.sent(UPDATE)).toEqual([]);
    });
});
