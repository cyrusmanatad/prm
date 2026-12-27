// Two people at one lead, leaving with unsaved changes, and a connection that breaks. No answer is made up: a request
// reaches Laravel or it does not, and only the way back is cut.
import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import {
    add,
    enter,
    expectMessage,
    heading,
    isPhone,
    leads,
    moveTo,
    notFound,
    openEdit,
    question,
    save,
    sheet,
    signOut,
    stageButton,
    switchTo,
} from '../support/page.mjs';
import { change, hold, person, seed, settled, sql, stored, workspace } from '../support/stack.mjs';

const LEAD = { name: 'Aster Coffee', contact: 'Ana Cruz', notes: 'First notes', value: '250000' };

async function two(context, open) {
    const names = [person('writer'), person('colleague')];
    const org = workspace('Studio Two', { [names[0]]: 'member', [names[1]]: 'admin' });
    const [id] = seed(org, [LEAD]);
    const address = `${leads(org)}/${id}`;
    const mine = await enter(context, names[0], address);
    const theirs = await enter(await open(), names[1], address);
    for (const page of [mine, theirs]) await expect(heading(page, 'Aster Coffee')).toBeVisible();
    return { mine, theirs, org, id };
}

async function one(context, path = '') {
    const name = person('writer');
    const org = workspace('Workspace Mine', { [name]: 'member' });
    const other = workspace('Workspace Other', { [name]: 'member' });
    const [id] = seed(org, [LEAD]);
    const page = await enter(context, name, `${leads(org)}/${path || id}`);
    await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible();
    return { page, org, other, id, name };
}

/** Laravel does its work, and the answer is lost on the way. */
const loseAnswers = (page, method) =>
    page.route('**/api/app/pipeline**', async (route) => {
        if (route.request().method() !== method) return route.fallback();
        await route.fetch();
        await route.abort('connectionreset');
    });

export const journeys = {
    'two people edit one lead': async (context, { open }) => {
        const { mine, theirs, org } = await two(context, open);
        await openEdit(mine);
        await sheet(mine).getByLabel('Private notes').fill('My notes');
        await sheet(mine).getByLabel('Value').fill('3000');

        await openEdit(theirs);
        await sheet(theirs).getByLabel('Contact').fill('Bo Reyes');
        await sheet(theirs).getByLabel('Private notes').fill('Their notes');
        await save(theirs).click();
        await expectMessage(theirs, 'Changes saved.');
        await moveTo(theirs, 'Lead', 'Pitched');
        await expectMessage(theirs, 'Aster Coffee moved to Pitched.');

        await save(mine).click();
        const problem = sheet(mine).getByRole('alert');
        await expect(problem).toContainText('Someone else changed this first');
        await expect(problem).toContainText('Changed: Contact; Private notes; Stage, now Pitched.');
        await expect(sheet(mine).getByLabel('Contact')).toHaveValue('Bo Reyes');
        await expect(sheet(mine).getByLabel('Private notes')).toHaveValue('My notes');
        await expect(sheet(mine).getByText('Saved by someone else: Their notes')).toBeVisible();
        let [lead] = stored(org, 'Aster Coffee');
        assert.deepEqual(
            [lead.notes, lead.value_minor, lead.version],
            ['Their notes', '250000', 3],
            'nothing is overwritten',
        );

        await save(mine).click();
        await expectMessage(mine, 'Changes saved.');
        [lead] = stored(org, 'Aster Coffee');
        assert.deepEqual(
            [lead.contact_name, lead.notes, lead.value_minor, lead.stage, lead.version],
            ['Bo Reyes', 'My notes', '300000', 'pitched', 4],
        );
        assert.deepEqual(lead.history, ['created', 'updated', 'stage', 'updated']);
    },

    'a move and a next action that come too late': async (context, { open }) => {
        const { mine, theirs, org } = await two(context, open);
        await moveTo(theirs, 'Lead', 'Lost');
        await expectMessage(theirs, 'Aster Coffee moved to Lost.');
        await moveTo(mine, 'Lead', 'Active');
        await expectMessage(mine, 'Aster Coffee was not moved');
        await expect(stageButton(mine, 'Lost')).toBeVisible();
        assert.equal(stored(org, 'Aster Coffee')[0].stage, 'lost');
        await mine.getByRole('button', { name: 'Move to Active' }).click();
        await expectMessage(mine, 'Aster Coffee moved to Active.');

        const dialog = (page) => page.getByRole('dialog');
        for (const [page, value] of [
            [mine, '2027-03-01T10:00'],
            [theirs, '2027-04-01T10:00'],
        ]) {
            await page.getByRole('button', { name: 'Set the next action' }).click();
            await dialog(page).getByLabel('Day and time').fill(value);
        }
        await dialog(mine).getByRole('button', { name: 'Save' }).click();
        await expect(dialog(mine)).toHaveCount(0);
        await dialog(theirs).getByRole('button', { name: 'Save' }).click();
        await expect(dialog(theirs).getByRole('alert')).toContainText('Someone else changed this first');
        await expect(dialog(theirs).getByRole('alert')).toContainText('Its next action is now Mon 1 Mar 2027, 10:00.');
        await dialog(theirs).getByRole('button', { name: 'Save' }).click();
        await expect(dialog(theirs)).toHaveCount(0);
        const [lead] = stored(org, 'Aster Coffee');
        assert.deepEqual([lead.stage, lead.due, lead.version], ['active', '2027-04-01T04:30:00Z', 5]);
    },

    'a lead that is deleted meanwhile': async (context) => {
        const { page, org, id } = await one(context);
        await openEdit(page);
        await sheet(page).getByLabel('Private notes').fill('My notes');
        sql(`DELETE FROM pipeline_entries WHERE id='${id}'`);
        await save(page).click();
        await expect(sheet(page).getByRole('alert')).toContainText('It is no longer here.');
        await expect(sheet(page).getByLabel('Private notes')).toHaveValue('My notes');
        await sheet(page).getByRole('button', { name: 'Cancel' }).click();
        await question(page).getByRole('button', { name: 'Discard changes' }).click();
        await expect(notFound(page)).toBeVisible();
        assert.equal(stored(org, 'Aster Coffee').length, 0);

        const [next] = seed(org, [LEAD]);
        await page.goto(`${leads(org)}/${next}`);
        await expect(stageButton(page, 'Lead')).toBeVisible();
        sql(`DELETE FROM pipeline_entries WHERE id='${next}'`);
        await moveTo(page, 'Lead', 'Active');
        await expect(notFound(page)).toBeVisible();
    },

    'leaving with unsaved changes': async (context) => {
        const { page, org, name } = await one(context, 'new');
        const notes = page.getByLabel('Private notes');
        const stay = async () => {
            await expect(question(page)).toContainText('Discard this lead?');
            await question(page).getByRole('button', { name: 'Cancel' }).click();
            await expect(question(page)).toHaveCount(0);
            await expect(notes).toHaveValue('Long thoughts');
            await expect(page).toHaveURL(`${leads(org)}/new`);
        };
        // A page before this one, for Back.
        await page.getByRole('main').getByRole('link', { name: 'Cancel' }).click();
        await expect(heading(page, 'Leads')).toBeVisible();
        await page.getByRole('main').getByRole('link', { name: 'Add a lead' }).click();
        await page.getByLabel('Brand name').fill('Dune Studio');
        await notes.fill('Long thoughts');

        await page.getByRole('main').getByRole('link', { name: 'Cancel' }).click();
        await stay();
        await page.goBack();
        await stay();
        await switchTo(page, 'Other');
        await stay();
        await signOut(page, name);
        await stay();
        // The browser asks in its own words before the tab closes or loads anew.
        const asked = page.waitForEvent('dialog');
        const reload = page.evaluate(() => location.reload()).catch(() => {});
        const dialog = await asked;
        assert.equal(dialog.type(), 'beforeunload');
        await dialog.dismiss();
        await reload;
        await expect(notes).toHaveValue('Long thoughts');

        await switchTo(page, 'Other');
        await question(page).getByRole('button', { name: 'Discard changes' }).click();
        await expect(page).toHaveTitle('Leads · Workspace Other · WeavDash');
        await expect(page.getByRole('heading', { name: 'No leads yet' })).toBeVisible();
        assert.equal(stored(org, 'Dune Studio').length, 0);
    },

    'the answer to a save is lost': async (context) => {
        const { page, org } = await one(context, 'new');
        await loseAnswers(page, 'POST');
        await page.getByLabel('Brand name').fill('Dune Studio');
        await add(page).click();
        await expect(page.getByRole('alert')).toContainText('We do not know whether Dune Studio was added');
        // It was, and the page finds it.
        const found = page.getByRole('main').getByRole('link', { name: 'Dune Studio' });
        await expect(found).toBeVisible();
        assert.equal(stored(org, 'Dune Studio').length, 1, 'added once, never by itself again');
        await found.click();
        await question(page).getByRole('button', { name: 'Discard changes' }).click();
        await expect(heading(page, 'Dune Studio')).toBeVisible();

        await moveTo(page, 'Lead', 'Active');
        await expectMessage(page, 'We do not know whether Dune Studio was moved');
        await expect(stageButton(page, 'Active')).toBeVisible();
        await page.unrouteAll();

        await loseAnswers(page, 'PATCH');
        await openEdit(page);
        await sheet(page).getByLabel('Contact').fill('Dee');
        await save(page).click();
        await expect(sheet(page).getByRole('alert')).toContainText('the latest version has what you typed');
        await sheet(page).getByRole('button', { name: 'Cancel' }).click();
        await expect(sheet(page)).toHaveCount(0);
        await expect(page.getByText('Dee', { exact: true })).toBeVisible();
        const [lead] = stored(org, 'Dune Studio');
        assert.deepEqual([lead.stage, lead.contact_name, lead.version], ['active', 'Dee', 3]);
    },

    'a save that never arrives, and one while offline': async (context) => {
        const { page, org } = await one(context);
        const [{ version }] = stored(org, 'Aster Coffee');
        await openEdit(page);
        await sheet(page).getByLabel('Private notes').fill('My notes');
        await page.route('**/api/app/pipeline/*', (route) =>
            route.request().method() === 'PATCH' ? route.abort('connectionrefused') : route.fallback(),
        );
        await save(page).click();
        await expect(sheet(page).getByRole('alert')).toContainText('does not have all of what you typed');
        assert.equal(stored(org, 'Aster Coffee')[0].version, version);
        await page.unrouteAll();

        await context.setOffline(true);
        await save(page).click();
        await expect(sheet(page).getByRole('alert')).toContainText('You are offline, so nothing was sent.');
        await expect(sheet(page).getByLabel('Private notes')).toHaveValue('My notes');
        await context.setOffline(false);
        await save(page).click();
        await expectMessage(page, 'Changes saved.');
        const [lead] = stored(org, 'Aster Coffee');
        assert.deepEqual([lead.notes, lead.version], ['My notes', version + 1]);
    },

    'a save that takes longer than the page waits': async (context) => {
        const { page, org } = await one(context, 'new');
        const lock = await hold('write', { org });
        await page.getByLabel('Brand name').fill('Slow Studio');
        await add(page).click();
        await lock.reached();
        await expect(page.getByRole('alert')).toContainText('We do not know whether Slow Studio was added', {
            timeout: 25_000,
        });
        await expect(page.getByText('No lead with this name is there now.')).toBeVisible();
        assert.equal(stored(org, 'Slow Studio').length, 0);
        await lock.release();
        await settled();
        // Laravel went on without the browser. Checking again shows the truth.
        const [lead, ...others] = stored(org, 'Slow Studio');
        await page.getByRole('button', { name: 'Check again' }).click();
        if (lead) await expect(page.getByRole('main').getByRole('link', { name: 'Slow Studio' })).toBeVisible();
        else await expect(page.getByText('No lead with this name is there now.')).toBeVisible();
        assert.equal(others.length, 0);
        if (lead) assert.deepEqual([lead.history, lead.audits], [['created'], 1], 'complete');
        assert.equal(isPhone(page) || (await page.getByLabel('Brand name').inputValue()) === 'Slow Studio', true);
    },

    'a newer version arrives while the form is open': async (context) => {
        const { page, org, id } = await one(context);
        await openEdit(page);
        await sheet(page).getByLabel('Value').fill('10');
        change(id, "contact_name='Bo Reyes', currency='JPY', value_minor=700");
        await page.clock.install({ time: Date.now() + 31_000 });
        await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));
        await expect(page.locator('main').getByText('Bo Reyes')).toBeAttached();
        await save(page).click();
        await expect(sheet(page).getByRole('alert')).toContainText('Changed: Value; Currency; Contact.');
        // Ten pesos never become ten yen.
        await expect(sheet(page).getByRole('combobox', { name: 'Currency' })).toHaveText('PHP');
        await expect(sheet(page).getByText('Saved by someone else: JPY')).toBeVisible();
        await save(page).click();
        await expectMessage(page, 'Changes saved.');
        const [lead] = stored(org, 'Aster Coffee');
        assert.deepEqual([lead.value_minor, lead.currency, lead.contact_name], ['1000', 'PHP', 'Bo Reyes']);
    },
};
