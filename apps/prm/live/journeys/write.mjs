// Adding, editing and moving a lead, with the result checked in PostgreSQL.
import assert from 'node:assert/strict';
import {
    add,
    addDialog,
    backToList,
    choose,
    enter,
    expect,
    expectMessage,
    heading,
    leads,
    moveTo,
    openAdd,
    openEdit,
    save,
    sheet,
    stageButton,
    unfold,
} from '../support/page.mjs';
import { person, plan, seed, sql, stored, workspace } from '../support/stack.mjs';

const region = (page) => page.getByRole('region', { name: 'What comes next' });
const happened = (page) => page.getByRole('region', { name: 'What happened' });

/** Opens the form for a new lead, or the page of the given one. */
async function start(context, { lead, role = 'member', experience } = {}) {
    const name = person('writer');
    const org = workspace('Studio Write', { [name]: role }, experience);
    const [id] = lead ? seed(org, [lead]) : ['new'];
    const page = await enter(context, name, `${leads(org)}/${id}`);
    await expect(lead ? heading(page, lead.name) : page.getByLabel(/^(Brand|Client) name/)).toBeVisible();
    return { page, org, id, name };
}

export const journeys = {
    'add a lead with every field': async (context) => {
        const { page, org } = await start(context);
        await unfold(page);
        await page.getByLabel('Brand name').fill("  D'Une Größe 🧵 ");
        await page.getByLabel('Value').fill('1,500.05');
        await choose(page, 'Currency', 'EUR');
        await page.getByLabel('Next action').fill('2027-03-14T09:30');
        await page.getByLabel('Contact').fill('Zoë Ñu');
        await page.getByLabel('Email').fill('zoe+leads@example.test');
        await page.getByLabel('Private notes').fill('First line\nSecond <b>line</b>');
        await add(page).click();
        await expectMessage(page, "D'Une Größe 🧵 is added.");
        await expect(heading(page, "D'Une Größe 🧵")).toBeVisible();

        const [lead, ...others] = stored(org, "D'Une Größe 🧵");
        assert.equal(others.length, 0, 'one lead');
        const { id, ...values } = lead;
        assert.deepEqual(values, {
            brand_name: "D'Une Größe 🧵",
            contact_name: 'Zoë Ñu',
            contact_email: 'zoe+leads@example.test',
            notes: 'First line\nSecond <b>line</b>',
            stage: 'lead',
            value_minor: '150005',
            currency: 'EUR',
            version: 1,
            due: '2027-03-14T04:00:00Z', // half past nine in India
            history: ['created'],
            audits: 1,
        });
        await expect(page).toHaveURL(`${leads(org)}/${id}`);
        await expect(page.getByText('€1,500.05')).toBeVisible();
        await expect(region(page)).toContainText('Sun 14 Mar 09:30');
        await expect(page.getByText('Second <b>line</b>')).toBeVisible();
        await expect(happened(page)).toContainText('Added');
        // The list that stood behind the dialog has the lead when it is shown again.
        await backToList(page);
        await expect(page.locator(`[data-row="${id}"]`)).toContainText("D'Une Größe 🧵");
    },

    'add a lead with only a name': async (context) => {
        const { page, org } = await start(context);
        await page.getByLabel('Brand name').fill('Only A Name');
        await page.getByLabel('Brand name').press('Enter');
        await expect(heading(page, 'Only A Name')).toBeVisible();
        const [{ id: _id, ...values }] = stored(org, 'Only A Name');
        assert.deepEqual(values, {
            brand_name: 'Only A Name',
            contact_name: null,
            contact_email: null,
            notes: '',
            stage: 'lead',
            value_minor: '0',
            currency: 'PHP',
            version: 1,
            due: null,
            history: ['created'],
            audits: 1,
        });
        await expect(page.getByText('No value yet')).toBeVisible();
        await expect(region(page)).toContainText('Nothing is planned.');
    },

    'amounts keep every digit': async (context) => {
        const { page, org } = await start(context);
        for (const [n, [amount, currency, minor, text]] of [
            ['0.05', 'PHP', '5', '₱0.05'],
            ['5,000', 'JPY', '5000', 'JP¥5,000'],
            ['1200', 'KRW', '1200', '₩1,200'],
            ['9999999999999999.99', 'PHP', '999999999999999999', '₱9,999,999,999,999,999.99'],
            ['999999999999999999', 'JPY', '999999999999999999', 'JP¥999,999,999,999,999,999'],
        ].entries()) {
            const name = `Amount ${n}`;
            await page.goto(`${leads(org)}/new`);
            await page.getByLabel('Brand name').fill(name);
            await unfold(page);
            await page.getByLabel('Value').fill(amount);
            // The form starts with the currency of the last lead.
            const field = addDialog(page).getByRole('combobox', { name: 'Currency' });
            if (!(await field.innerText()).includes(currency)) await choose(page, 'Currency', currency);
            await add(page).click();
            await expect(heading(page, name)).toBeVisible();
            await expect(page.getByRole('main').getByText(text, { exact: true })).toBeVisible();
            // A save that touches something else sends the same amount back.
            await openEdit(page);
            await expect(sheet(page).getByLabel('Value')).toHaveValue(amount.replaceAll(',', ''));
            await sheet(page).getByLabel('Contact').fill('Ana');
            await save(page).click();
            await expectMessage(page, 'Changes saved.');
            const [lead] = stored(org, name);
            assert.deepEqual([lead.value_minor, lead.currency, lead.version], [minor, currency, 2], amount);
        }
        // The sum of two amounts is larger than any single one may be. The column on the board has it too.
        await backToList(page);
        await expect(page.getByText('₱10,000,000,000,000,000.04').first()).toBeVisible();
        await expect(page.getByText('JP¥1,000,000,000,000,004,999').first()).toBeVisible();
    },

    'what only Laravel refuses stands at its field': async (context) => {
        const { page, org, name } = await start(context);
        const email = page.getByLabel('Email');
        await unfold(page);
        await page.getByLabel('Brand name').fill('Dune Studio');
        await page.getByLabel('Private notes').fill('Long thoughts');
        await email.fill('dee dune@example.test');
        await add(page).click();
        await expect(email).toHaveAccessibleDescription(/valid email address/);
        await expect(email).toBeFocused();
        await expect(page.getByLabel('Private notes')).toHaveValue('Long thoughts');
        assert.equal(stored(org, 'Dune Studio').length, 0);
        await email.fill('dee@example.test');
        await add(page).click();
        await expect(heading(page, 'Dune Studio')).toBeVisible();

        await openEdit(page);
        await sheet(page).getByLabel('Email').fill('dee dune@example.test');
        await save(page).click();
        await expect(sheet(page).getByLabel('Email')).toHaveAccessibleDescription(/valid email address/);
        const [lead] = stored(org, 'Dune Studio');
        assert.deepEqual([lead.contact_email, lead.version, name.length > 0], ['dee@example.test', 1, true]);
    },

    'a name that exists is said, and stops nothing': async (context) => {
        const { page, org } = await start(context);
        const [first] = seed(org, [{ name: 'Aster Coffee' }, { name: 'Aster Coffee House' }]);
        const field = page.getByLabel('Brand name');
        const hint = page.getByText('There is already a lead with this name. You can add another.');
        await field.fill('Aster');
        await field.fill(' aster COFFEE ');
        await expect(hint).toBeVisible();
        await expect(page.getByRole('link', { name: 'Open Aster Coffee' })).toHaveAttribute(
            'href',
            new RegExp(`/leads/${first}$`),
        );
        await add(page).click();
        await expect(heading(page, 'aster COFFEE')).toBeVisible();
        assert.equal(stored(org, 'aster COFFEE').length, 1);
        assert.equal(stored(org, 'Aster Coffee').length, 1);
    },

    'the next lead starts with the currency of the last one': async (context) => {
        const { page, org } = await start(context);
        const currency = addDialog(page).getByRole('combobox', { name: 'Currency' });
        await unfold(page);
        await expect(currency).toContainText('PHP');
        await page.getByLabel('Brand name').fill('Euro Studio');
        await page.getByLabel('Value').fill('20');
        await choose(page, 'Currency', 'EUR');
        await add(page).click();
        await expect(heading(page, 'Euro Studio')).toBeVisible();
        await backToList(page);
        await openAdd(page);
        await unfold(page);
        await expect(currency).toContainText('EUR');
        await page.getByLabel('Brand name').fill('Next Studio');
        await add(page).click();
        await expect(heading(page, 'Next Studio')).toBeVisible();
        assert.deepEqual(
            ['Euro Studio', 'Next Studio'].map((name) => stored(org, name).map((lead) => lead.currency)),
            [['EUR'], ['EUR']],
        );
    },

    'the check of the name asks rarely, and Laravel refuses none': async (context) => {
        const { page, org } = await start(context);
        seed(org, [{ name: 'Aster Coffee' }]);
        const field = page.getByLabel('Brand name');
        const hint = page.getByText('There is already a lead with this name. You can add another.');
        const answers = [];
        page.on('response', (answer) => {
            const { pathname, searchParams } = new URL(answer.url());
            if (pathname === '/api/app/pipeline' && searchParams.has('q'))
                answers.push([searchParams.get('q'), answer.status(), answer.headers()['x-ratelimit-limit']]);
        });
        // Twelve keys without a pause, by the clock of the page, so that a busy computer adds none.
        await field.evaluate((input) => {
            const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
            for (let end = 1; end <= 'Aster Coffee'.length; end++) {
                set.call(input, 'Aster Coffee'.slice(0, end));
                input.dispatchEvent(new Event('input', { bubbles: true }));
            }
        });
        await expect(hint).toBeVisible();
        assert.deepEqual(answers, [['Aster Coffee', 200, undefined]], 'one request, and no limit on it');

        // Someone who thinks after every key, for longer than any limit of 60 a minute would allow.
        for (let n = 1; n <= 70; n++) {
            await field.fill(`Studio ${n}`);
            await expect.poll(() => answers.length, `the request for name ${n}`).toBe(n + 1);
        }
        assert.deepEqual([...new Set(answers.map(([, code]) => code))], [200]);
        await field.fill('Aster Coffee');
        await expect(hint).toBeVisible();
        assert.equal(stored(org, 'Aster Coffee').length, 1, 'the check adds nothing');
    },

    'edit every field': async (context) => {
        const lead = {
            name: 'Aster Coffee',
            contact: 'Ana Cruz',
            email: 'ana@example.test',
            notes: 'One\r\nTwo',
            value: '250000',
            due: "'2027-02-01T10:00:33Z'",
            created: "now() - interval '3 days'",
        };
        const { page, org } = await start(context, { lead });
        await openEdit(page);
        await sheet(page).getByLabel('Contact').fill('Bo Reyes');
        await save(page).click();
        await expectMessage(page, 'Changes saved.');
        let [now] = stored(org, 'Aster Coffee');
        // Seconds are not in the field, and the time was not touched.
        assert.deepEqual([now.contact_name, now.due, now.version], ['Bo Reyes', '2027-02-01T10:00:33Z', 2]);

        await openEdit(page);
        await sheet(page).getByLabel('Brand name').fill('Aster Roasters');
        await sheet(page).getByLabel('Value').fill('');
        await choose(page, 'Currency', 'USD');
        await sheet(page).getByLabel('Next action').fill('2027-12-31T23:59');
        await sheet(page).getByLabel('Contact').fill('');
        await sheet(page).getByLabel('Email').fill('');
        await sheet(page).getByLabel('Private notes').fill('');
        await save(page).click();
        await expect(heading(page, 'Aster Roasters')).toBeVisible();
        [now] = stored(org, 'Aster Roasters');
        const { id: _id, ...values } = now;
        assert.deepEqual(values, {
            brand_name: 'Aster Roasters',
            contact_name: null,
            contact_email: null,
            notes: '',
            stage: 'lead',
            value_minor: '0',
            currency: 'USD',
            version: 3,
            due: '2027-12-31T18:29:00Z',
            history: ['created', 'updated', 'updated'],
            audits: 2,
        });
        await expect(happened(page).getByText('Details updated')).toHaveCount(2);
        await expect(happened(page).getByText('Added')).toBeVisible();
    },

    'move to every stage, and back': async (context) => {
        const { page, org } = await start(context, { lead: { name: 'Aster Coffee', value: '100' } });
        const stage = () => stored(org, 'Aster Coffee')[0];
        const labels = ['Lead', 'Pitched', 'Negotiating', 'Onboarded', 'Active', 'Repeat Client', 'Lost'];
        const values = ['lead', 'pitched', 'negotiating', 'onboarded', 'active', 'repeat-client', 'lost'];
        for (let n = 1; n < labels.length; n++) {
            await moveTo(page, labels[n - 1], labels[n]);
            await expect(stageButton(page, labels[n])).toBeEnabled();
            await expectMessage(page, `Aster Coffee moved to ${labels[n]}.`);
            assert.deepEqual([stage().stage, stage().version], [values[n], n + 1]);
        }
        await page.getByRole('button', { name: 'Move back: Aster Coffee' }).click();
        await expect(stageButton(page, 'Repeat Client')).toBeVisible();
        await expectMessage(page, 'Aster Coffee moved to Repeat Client.');
        assert.deepEqual([stage().stage, stage().version], ['repeat-client', 8]);
        assert.deepEqual(stage().history, ['created', ...Array(7).fill('stage')]);
        await expect(happened(page).getByText('Moved from Lost to Repeat Client')).toBeVisible();
        await expect(happened(page).getByText('Moved from Lead to Pitched')).toBeVisible();
    },

    'set and clear the next action, in another time zone': async (_context, { open }) => {
        const context = await open({ timezoneId: 'America/New_York' });
        const { page, org } = await start(context, { lead: { name: 'Aster Coffee', notes: 'Kept' } });
        const now = () => stored(org, 'Aster Coffee')[0];
        const dialog = page.getByRole('dialog');
        const menu = page.getByRole('button', { name: 'Change the next action' });

        await page.getByRole('button', { name: 'Set the next action' }).click();
        await dialog.getByLabel('Day and time').fill('2027-01-05T08:15');
        await dialog.getByRole('button', { name: 'Save' }).click();
        await expectMessage(page, 'Next action set for Tue 5 Jan 2027, 08:15.');
        assert.equal(now().due, '2027-01-05T13:15:00Z');

        // Summer time there.
        await menu.click();
        await page.getByRole('menuitem', { name: 'Choose a day' }).click();
        await expect(dialog.getByLabel('Day and time')).toHaveValue('2027-01-05T08:15');
        await dialog.getByLabel('Day and time').fill('2027-07-05T08:15');
        await dialog.getByRole('button', { name: 'Save' }).click();
        await expect(region(page)).toContainText('Mon 5 Jul 08:15');
        await expect(menu).toBeEnabled();
        assert.equal(now().due, '2027-07-05T12:15:00Z');

        await menu.click();
        await page.getByRole('menuitem', { name: 'Tomorrow' }).click();
        await expect(region(page)).toContainText('Tomorrow 09:00');
        const tomorrow =
            sql(`SELECT to_char((date_trunc('day', now() AT TIME ZONE 'America/New_York') + interval '1 day 9 hours')
            AT TIME ZONE 'America/New_York' AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`);
        assert.equal(now().due, tomorrow);

        await expect(page.getByRole('menu')).toHaveCount(0);
        await expect(menu).toBeEnabled();
        await menu.click();
        await page.getByRole('menuitem', { name: 'Clear the next action' }).click();
        await expect(region(page)).toContainText('Nothing is planned.');
        assert.deepEqual([now().due, now().version, now().notes], [null, 5, 'Kept']);
        await expect(happened(page).getByText('Details updated')).toHaveCount(4);
    },

    'a Professional adds and moves a client': async (context) => {
        const { page, org } = await start(context, { experience: 'professional' });
        await expect(addDialog(page)).toHaveAccessibleName('Add a client');
        // Without a plan nothing can be added yet.
        await page.getByLabel('Client name').fill('Cedar Books');
        await add(page).click();
        await expect(page.getByRole('alert')).toContainText('Not added');
        await expect(page.getByLabel('Client name')).toHaveValue('Cedar Books');
        plan(org, 1);
        await add(page).click();
        await expect(heading(page, 'Cedar Books')).toBeVisible();
        await moveTo(page, 'Lead', 'Active');
        await expectMessage(page, 'Cedar Books moved to Active.');
        assert.deepEqual(
            stored(org, 'Cedar Books').map(({ stage, version }) => [stage, version]),
            [['active', 2]],
        );
        await backToList(page, 'Clients');
        await expect(heading(page, 'Clients')).toBeVisible();
        await expect(page.getByText('1 open client.')).toBeVisible();
        await expect(page.getByRole('main').getByText(/\bleads\b|\ba lead\b/i)).toHaveCount(0);
        await page.goto(`${leads(org)}/new`);
        await page.getByLabel('Client name').fill('One Too Many');
        await add(page).click();
        await expect(page.getByRole('alert')).toContainText('Not added');
        assert.equal(stored(org, 'One Too Many').length, 0);
    },
};
