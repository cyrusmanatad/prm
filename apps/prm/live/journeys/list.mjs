// The lead list with real leads on three pages. What it shows is compared with what PostgreSQL has.
import assert from 'node:assert/strict';
import {
    addDialog,
    app,
    backToList,
    choose,
    chooseStage,
    enter,
    expect,
    expectShown,
    heading,
    isPhone,
    leads,
    notFound,
    refocus,
    showAll,
    shown,
    table,
} from '../support/page.mjs';
import { change, person, seed, sql, workspace } from '../support/stack.mjs';

const STAGES = ['lead', 'pitched', 'negotiating', 'onboarded', 'active', 'repeat-client', 'lost'];
const LABELS = ['Lead', 'Pitched', 'Negotiating', 'Onboarded', 'Active', 'Repeat Client', 'Lost'];
const LAST_ACTIVITY = '(SELECT max(occurred_at) FROM pipeline_activities a WHERE a.pipeline_entry_id=e.id)';
/** Each choice of the field, and the order that it means. Leads without a date come last both ways. */
const ORDERS = {
    'Latest activity': `${LAST_ACTIVITY} DESC, id DESC`,
    'Longest without activity': `${LAST_ACTIVITY}, id`,
    'Next action, earliest first': 'next_action_due NULLS LAST, id',
    'Next action, latest first': 'next_action_due DESC NULLS LAST, id DESC',
    'Newest first': 'created_at DESC, id DESC',
    'Oldest first': 'created_at, id',
    'Name, A to Z': 'lower(brand_name), id',
    'Name, Z to A': 'lower(brand_name) DESC, id DESC',
};
const idsOf = (org, order, where = 'true') =>
    sql(`SELECT id FROM pipeline_entries e WHERE org_id='${org}' AND ${where} ORDER BY ${order}`)
        .split('\n')
        .filter(Boolean);
const LATEST = ORDERS['Latest activity'];

/** 57 leads. Several share a date, a name or an activity, so that only the ID puts them in order. */
const many = () =>
    Array.from({ length: 57 }, (_, n) => ({
        name: n === 7 ? '100% Juice_Bar' : `${n % 3 ? 'Brand' : 'BRAND'} ${String(n % 19).padStart(2, '0')}`,
        contact: n % 4 ? `Contact ${n}` : null,
        // More than one page in the first stage.
        stage: n % 2 ? 'lead' : STAGES[(n / 2) % 7],
        value: String(n % 5 ? n * 1050 : 0),
        currency: n % 6 ? 'PHP' : 'JPY',
        due: n % 3 === 0 ? null : `date_trunc('day', now()) + interval '${((n * 7) % 20) - 10} days 3 hours'`,
        created: `now() - interval '${100 + (n % 23)} days'`,
        active: `now() - interval '${(n * 5) % 31} days'`,
    }));

async function start(context, list = many()) {
    const name = person('reader');
    const org = workspace('Studio Long', { [name]: 'member' });
    const ids = seed(org, list);
    const page = await enter(context, name, table(org));
    await expect(heading(page, 'Leads')).toBeVisible();
    return { page, org, ids, name };
}

const due = (page) => page.getByRole('button', { name: 'Next action due' });

export const journeys = {
    'every order, to the end': async (context) => {
        const { page, org } = await start(context);
        for (const [label, order] of Object.entries(ORDERS)) {
            if (label !== 'Latest activity') await choose(page, 'Order', label);
            const ids = idsOf(org, order);
            await expectShown(page, ids.slice(0, 25));
            assert.equal(await showAll(page), 3, label);
            assert.deepEqual(await shown(page), ids, label);
        }
        if (isPhone(page)) return;
        for (const [label, title, natural] of [
            ['Name, A to Z', 'Name', 'ascending'],
            ['Name, Z to A', 'Name', 'descending'],
            ['Next action, earliest first', 'Next action', 'ascending'],
            ['Latest activity', 'Last activity', 'descending'],
        ]) {
            const column = page.getByRole('columnheader', { name: title });
            await column.getByRole('button').click();
            await expect(column).toHaveAttribute('aria-sort', natural);
            await expect(page.getByRole('combobox', { name: 'Order' })).toHaveText(label);
            const ids = idsOf(org, ORDERS[label]);
            // Pages that were loaded before are still there.
            await expect.poll(async () => (await shown(page)).slice(0, 25)).toEqual(ids.slice(0, 25));
        }
    },

    'every filter, alone and together': async (context) => {
        const { page, org } = await start(context);
        const search = page.getByRole('searchbox');
        for (const [n, label] of LABELS.entries()) {
            await chooseStage(page, label);
            const ids = idsOf(org, LATEST, `stage='${STAGES[n]}'`);
            await expectShown(page, ids.slice(0, 25));
            await showAll(page);
            assert.deepEqual(await shown(page), ids, label);
            await expect(page.getByText(new RegExp(`^${ids.length} leads match`)).first()).toBeVisible();
        }
        await chooseStage(page, 'Lead');
        await due(page).click();
        await expectShown(page, idsOf(org, LATEST, `stage='lead' AND next_action_due<=now()`).slice(0, 25));
        await search.fill('brand 0');
        const all = idsOf(org, LATEST, `stage='lead' AND next_action_due<=now() AND lower(brand_name) LIKE 'brand 0%'`);
        assert.ok(all.length > 0 && all.length <= 25);
        await expectShown(page, all);
        const address = new URL(page.url());
        assert.deepEqual(Object.fromEntries(address.searchParams), {
            view: 'table',
            q: 'brand 0',
            stage: 'lead',
            due: 'true',
        });

        await page.getByRole('button', { name: 'Clear', exact: true }).click();
        await expectShown(page, idsOf(org, LATEST).slice(0, 25));
        // Signs that mean something to SQL are only text here.
        for (const [text, count] of [
            ['0% juice_', 1],
            ['%', 1],
            ['_', 1],
        ]) {
            await search.fill(text);
            await expect.poll(async () => (await shown(page)).length, text).toBe(count);
            await expect(page.getByRole('link', { name: '100% Juice_Bar' })).toBeVisible();
        }
        await search.fill("no'such\\brand");
        await expect(page.getByRole('heading', { name: 'No lead matches' })).toBeVisible();
        await page.getByRole('button', { name: 'Show all leads' }).click();
        await expect(search).toHaveValue('');
        await expectShown(page, idsOf(org, LATEST).slice(0, 25));
    },

    'Back, reload and a shared link': async (context, { open }) => {
        const { page, org } = await start(context);
        await chooseStage(page, 'Lead');
        await choose(page, 'Order', 'Name, Z to A');
        const ids = idsOf(org, ORDERS['Name, Z to A'], `stage='lead'`);
        assert.ok(ids.length > 25);
        await expectShown(page, ids.slice(0, 25));
        await showAll(page);
        assert.deepEqual(await shown(page), ids);
        const address = page.url();

        const last = page.locator(`[data-row="${ids.at(-1)}"] a`);
        await last.click();
        await expect(page).toHaveURL(`${leads(org)}/${ids.at(-1)}`);
        await expect(page.getByRole('button', { name: 'Edit' })).toBeVisible();
        await page.goBack();
        await expect(page).toHaveURL(address);
        await expectShown(page, ids);
        await expect(last).toBeInViewport();
        await expect(last).toBeFocused();
        // The way back on the page is the same.
        await last.click();
        await expect(page.getByRole('button', { name: 'Edit' })).toBeVisible();
        await page.getByRole('main').getByRole('link', { name: 'Leads', exact: true }).click();
        await expect(page).toHaveURL(address);
        await expectShown(page, ids);
        await expect(last).toBeInViewport();
        await expect(last).toBeFocused();
        await page.reload();
        await expectShown(page, ids.slice(0, 25));

        const colleague = person('colleague');
        sql(
            `INSERT INTO memberships(org_id,user_id,role) SELECT '${org}',id,'viewer' FROM users WHERE name='${colleague}'`,
        );
        const other = await enter(await open(), colleague, app);
        await expect(heading(other, 'Leads')).toBeVisible();
        await other.goto(address);
        await expectShown(other, ids.slice(0, 25));
        await expect(other.getByRole('combobox', { name: 'Order' })).toHaveText('Name, Z to A');
    },

    'leads that change between two pages': async (context) => {
        const { page, org } = await start(context);
        await choose(page, 'Order', 'Name, A to Z');
        const ids = idsOf(org, ORDERS['Name, A to Z']);
        await expectShown(page, ids.slice(0, 25));
        // The next page starts after a lead that is gone, and one that was shown now stands on the last page.
        sql(`DELETE FROM pipeline_entries WHERE id='${ids[24]}'`);
        change(ids[3], "brand_name='Zebra Works'");
        await showAll(page);
        assert.deepEqual(await shown(page), idsOf(org, ORDERS['Name, A to Z']));

        // The same without a refused cursor: the lead comes a second time and is shown once, as it is now.
        await choose(page, 'Order', 'Newest first');
        await choose(page, 'Order', 'Name, Z to A');
        const back = idsOf(org, ORDERS['Name, Z to A']);
        await expectShown(page, back.slice(0, 25));
        change(back[2], "brand_name='Aardvark Works'");
        await showAll(page);
        const all = await shown(page);
        assert.equal(new Set(all).size, all.length, 'none twice');
        assert.deepEqual(all, idsOf(org, ORDERS['Name, Z to A']));
        await expect(page.locator(`[data-row="${back[2]}"]`)).toContainText('Aardvark Works');
    },

    'a lead that moves above the pages already read': async (context) => {
        const { page, org } = await start(context);
        const ids = idsOf(org, LATEST);
        await expectShown(page, ids.slice(0, 25));
        const [moved] = ids.slice(-1);
        sql(`UPDATE pipeline_activities SET occurred_at=now() WHERE pipeline_entry_id='${moved}'`);
        await showAll(page);
        // It stands above the place where reading went on. The next reading of the list brings it.
        assert.ok(!(await shown(page)).includes(moved));
        await page.clock.install({ time: Date.now() + 31_000 });
        await refocus(page);
        await expectShown(page, idsOf(org, LATEST));
        assert.equal((await shown(page))[0], moved);
    },

    'a list that someone else changes': async (context) => {
        const { page, org } = await start(context, [{ name: 'First Studio' }, { name: 'Second Studio' }]);
        await expect.poll(async () => (await shown(page)).length).toBe(2);
        const [added] = seed(org, [{ name: 'Third Studio' }]);
        const [gone] = idsOf(org, LATEST, "brand_name='First Studio'");
        sql(`DELETE FROM pipeline_entries WHERE id='${gone}'`);
        // The row is still there. Its page says what happened, and the list knows it afterwards.
        await page.getByRole('link', { name: 'First Studio' }).click();
        await expect(notFound(page)).toBeVisible();
        await page.clock.install({ time: Date.now() + 31_000 }); // a list is fresh for 30 seconds
        await refocus(page);
        await backToList(page, 'All leads');
        await expect(page.locator(`[data-row="${added}"]`)).toBeVisible();
        await expect(page.getByRole('link', { name: 'First Studio' })).toHaveCount(0);
    },

    'an empty workspace, and stages without a lead': async (context) => {
        const { page, org } = await start(context, [{ name: 'Only Studio' }]);
        await chooseStage(page, 'Active');
        await expect(page.getByRole('heading', { name: 'No lead is in this stage' })).toBeVisible();
        await page.getByRole('button', { name: 'Show all leads' }).click();
        await expect(page.getByRole('link', { name: 'Only Studio' })).toBeVisible();
        sql(`DELETE FROM pipeline_entries WHERE org_id='${org}'`);
        await page.reload();
        await expect(page.getByRole('heading', { name: 'No leads yet' })).toBeVisible();
        await expect(page.getByRole('searchbox')).toHaveCount(0);
        await page.getByRole('link', { name: 'Add your first lead' }).click();
        await expect(addDialog(page).getByLabel('Brand name')).toBeFocused();
        // The table stays behind the dialog.
        await expect(page).toHaveURL(table(org));
    },
};
