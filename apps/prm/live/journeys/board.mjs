// The leads as a board. Columns, numbers and order are compared with PostgreSQL, and so is what a drag has saved.
import assert from 'node:assert/strict';
import {
    add,
    addDialog,
    backToList,
    enter,
    expect,
    expectMessage,
    heading,
    isPhone,
    leads,
    menuButton,
    moveInList,
    openAdd,
    refocus,
    row,
    shown,
} from '../support/page.mjs';
import { hold, person, rows, seed, settled, sql, stored, users, workspace } from '../support/stack.mjs';

const COLUMNS = {
    lead: 'Lead',
    pitched: 'Pitched',
    negotiating: 'Negotiating',
    onboarded: 'Onboarded',
    active: 'Active',
};
const SIGNS = { EUR: '€', PHP: '₱' };
const NARROW = 'a small screen has one stage at a time';

async function start(context, list, role = 'member') {
    const name = person('mover');
    const org = workspace('Studio Board', { [name]: role });
    const ids = seed(org, list);
    const page = await enter(context, name, leads(org));
    await expect(heading(page, 'Leads')).toBeVisible();
    await expect(page.locator('[data-row]').first()).toBeVisible();
    return { page, org, ids, name };
}
/** Three leads that are pitched. The first one has the latest activity. */
const some = () =>
    ['Aster Coffee', 'Birch Studio', 'Cedar Works'].map((name, n) => ({
        name,
        stage: 'pitched',
        value: String(100_000 * (n + 1)),
        created: `now() - interval '${n + 1} days'`,
    }));
const state = (org, name) => {
    const [{ stage, version, history }] = stored(org, name);
    return { stage, version, history };
};

const column = (page, stage) => page.getByRole('region', { name: new RegExp(`^${COLUMNS[stage]}, `) });
const cardsIn = (page, stage) =>
    column(page, stage)
        .locator('[data-row]')
        .evaluateAll((all) => all.map((card) => card.getAttribute('data-row')));
const expectIn = (page, stage, ids) => expect.poll(() => cardsIn(page, stage), COLUMNS[stage]).toEqual(ids);

/** A stage by the last activity, as Laravel gives it. */
const latest = (org, stage) =>
    rows(`SELECT e.id FROM pipeline_entries e WHERE e.org_id='${org}' AND e.stage='${stage}'
          ORDER BY (SELECT max(occurred_at) FROM pipeline_activities a WHERE a.pipeline_entry_id=e.id) DESC, e.id DESC`).map(
        ({ id }) => id,
    );
/** What stands above each column: the number, and one sum for each currency. */
const headers = (page) =>
    Promise.all(
        Object.keys(COLUMNS).map(async (stage) => {
            const header = column(page, stage).locator('header');
            const [count, worth] = [header.locator('h2 span').last(), header.locator('p')];
            return [stage, await count.innerText(), await worth.innerText()];
        }),
    );
function storedHeaders(org) {
    const all = rows(`SELECT stage, currency, count(*), sum(value_minor)::text AS minor FROM pipeline_entries
                      WHERE org_id='${org}' GROUP BY 1, 2 ORDER BY 2`);
    return Object.keys(COLUMNS).map((stage) => {
        const here = all.filter((entry) => entry.stage === stage);
        const count = here.reduce((sum, entry) => sum + entry.count, 0);
        const worth = here
            .filter(({ minor }) => minor !== '0')
            .map(
                ({ currency, minor }) =>
                    `${SIGNS[currency]}${(Number(minor) / 100).toLocaleString('en', { minimumFractionDigits: 2 }).replace('.00', '')}`,
            );
        return [stage, count.toLocaleString('en'), worth.join(' · ') || (count ? 'No value yet' : '')];
    });
}

async function pick(page, id) {
    const box = await row(page, id).boundingBox();
    await page.mouse.move(box.x + 20, box.y + 15);
    await page.mouse.down();
    await page.mouse.move(box.x + 40, box.y + 40, { steps: 4 });
    await expect(page.locator('[data-dock]')).toBeVisible();
}
/** Drags a card with the mouse to a column, or to an end in the dock. */
async function drag(page, id, stage) {
    await pick(page, id);
    const target = stage in COLUMNS ? column(page, stage) : page.locator('[data-dock]').getByText(stage);
    const box = await target.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + Math.min(box.height / 2, 120), { steps: 8 });
    await expect(page.getByRole('status').filter({ hasText: ` is over ${COLUMNS[stage] ?? stage}.` })).toBeAttached();
    await page.mouse.up();
    await expect(page.locator('[data-dock]')).toHaveCount(0);
}

export const journeys = {
    'columns, numbers and order are those of PostgreSQL': async (context) => {
        const list = Array.from({ length: 90 }, (_, n) => ({
            name: `Brand ${String(n).padStart(2, '0')}`,
            // More than one page is pitched, and nobody is onboarded.
            stage: [
                'pitched',
                'lead',
                'pitched',
                'active',
                'pitched',
                'negotiating',
                'lost',
                'repeat-client',
                'pitched',
            ][n % 9],
            value: String((n % 4) * 1_234_05),
            currency: n % 5 ? 'PHP' : 'EUR',
            created: `now() - interval '${100 + ((n * 7) % 90)} hours'`,
        }));
        const { page, org } = await start(context, list);
        if (isPhone(page)) return NARROW;
        await expect(column(page, 'active')).toBeVisible();
        assert.deepEqual(await headers(page), storedHeaders(org));
        for (const stage of Object.keys(COLUMNS)) await expectIn(page, stage, latest(org, stage).slice(0, 25));
        await page.getByRole('button', { name: /more in Pitched$/ }).click();
        await expectIn(page, 'pitched', latest(org, 'pitched'));
        assert.deepEqual(await headers(page), storedHeaders(org), 'they were those of the whole stage');
        for (const stage of ['Repeat Client', 'Lost'])
            await expect(page.getByRole('link', { name: new RegExp(`^${stage}\\s*10$`) })).toBeVisible();
    },

    'a card is dragged to a column, to an end, and back': async (context) => {
        const { page, org, ids } = await start(context, some());
        if (isPhone(page)) return NARROW;
        await drag(page, ids[1], 'active');
        await expectMessage(page, 'Birch Studio moved to Active.');
        await expectIn(page, 'pitched', [ids[0], ids[2]]);
        await expectIn(page, 'active', [ids[1]]);
        assert.deepEqual(state(org, 'Birch Studio'), { stage: 'active', version: 2, history: ['created', 'stage'] });
        await settled();
        assert.deepEqual(await headers(page), storedHeaders(org));

        await drag(page, ids[0], 'Lost');
        await expectMessage(page, 'Aster Coffee moved to Lost.');
        await expect(row(page, ids[0])).toHaveCount(0);
        assert.equal(state(org, 'Aster Coffee').stage, 'lost');
        await page.getByRole('button', { name: 'Move back: Aster Coffee' }).click();
        await expectMessage(page, 'Aster Coffee moved to Pitched.');
        await expect(row(page, ids[0])).toBeVisible();
        assert.deepEqual(state(org, 'Aster Coffee'), {
            stage: 'pitched',
            version: 3,
            history: ['created', 'stage', 'stage'],
        });
        // The same column and Escape send nothing.
        await drag(page, ids[2], 'pitched');
        await pick(page, ids[2]);
        await page.keyboard.press('Escape');
        await page.mouse.up();
        await settled();
        assert.equal(state(org, 'Cedar Works').version, 1);
        await page.reload();
        await expectIn(page, 'pitched', latest(org, 'pitched'));
        await expectIn(page, 'active', [ids[1]]);
    },

    'the keyboard moves a card from its handle': async (context) => {
        const { page, org, ids } = await start(context, some());
        if (isPhone(page)) return NARROW;
        await row(page, ids[0]).getByRole('button', { name: 'Drag Aster Coffee' }).focus();
        await page.keyboard.press('Space');
        await expect(page.locator('[data-dock]')).toBeVisible();
        // The library listens for arrows from its next timer on.
        await page.evaluate(() => new Promise((next) => setTimeout(next)));
        await page.keyboard.press('ArrowRight');
        await expect(page.getByRole('status').filter({ hasText: 'Aster Coffee is over Negotiating.' })).toBeAttached();
        await page.keyboard.press('Space');
        await expectMessage(page, 'Aster Coffee moved to Negotiating.');
        await expect(row(page, ids[0]).locator(':focus')).toHaveCount(1);
        assert.deepEqual(state(org, 'Aster Coffee'), {
            stage: 'negotiating',
            version: 2,
            history: ['created', 'stage'],
        });
    },

    'numbers move at once, and a deleted lead leaves': async (context) => {
        const { page, org, ids } = await start(context, some());
        if (isPhone(page)) return NARROW;
        const lock = await hold('write', { org });
        await drag(page, ids[0], 'active');
        await lock.reached();
        await drag(page, ids[1], 'lead');
        await lock.reached(2);
        await expectIn(page, 'active', [ids[0]]);
        await expectIn(page, 'lead', [ids[1]]);
        assert.deepEqual(
            (await headers(page)).map(([, count, worth]) => [count, worth]),
            [
                ['1', '₱2,000'],
                ['1', '₱3,000'],
                ['0', ''],
                ['0', ''],
                ['1', '₱1,000'],
            ],
        );
        assert.equal(state(org, 'Aster Coffee').version, 1, 'nothing is saved yet');
        await lock.release(`DELETE FROM pipeline_entries WHERE id='${ids[0]}'`);
        await expectMessage(page, 'Aster Coffee was not moved');
        await expectMessage(page, 'Birch Studio moved to Lead.');
        await expect(row(page, ids[0])).toHaveCount(0);
        await settled();
        assert.deepEqual(await headers(page), storedHeaders(org));
    },

    'a lead is added from the board and from the page of a lead': async (context) => {
        const { page, org } = await start(context, some());
        for (const from of ['board', 'lead']) {
            if (from === 'board') {
                await openAdd(page);
            } else {
                // The lead that was just added. A small screen shows its stage.
                await page.getByRole('main').getByRole('link', { name: 'Added from the board' }).click();
                await expect(heading(page, 'Added from the board')).toBeVisible();
                await page.getByRole('button', { name: 'New' }).click();
                await page.getByRole('menuitem', { name: 'Add a lead' }).click();
            }
            const name = `Added from the ${from}`;
            await addDialog(page).getByLabel('Brand name').fill(name);
            await add(page).click();
            await expect(heading(page, name)).toBeFocused();
            await expectMessage(page, `${name} is added.`);
            const [{ id, stage, history }, ...others] = stored(org, name);
            assert.deepEqual([stage, history, others.length], ['lead', ['created'], 0]);

            await backToList(page);
            await expect(page).toHaveURL(leads(org));
            await expect(row(page, id)).toBeVisible();
            await expect(row(page, id).getByRole('link')).toBeFocused();
            if (isPhone(page)) await expect.poll(() => shown(page)).toEqual(latest(org, 'lead'));
            else await expectIn(page, 'lead', latest(org, 'lead'));
        }
        assert.equal(latest(org, 'lead').length, 2);
    },

    'a lead whose answer is lost stands on the board once': async (context) => {
        const { page, org } = await start(context, some());
        await openAdd(page);
        await page.route('**/api/app/pipeline', async (route) => {
            if (route.request().method() !== 'POST') return route.fallback();
            await route.fetch({ timeout: 60_000 }); // Laravel adds it
            await route.abort('connectionreset');
        });
        await addDialog(page).getByLabel('Brand name').fill('Dune Studio');
        await add(page).click();
        await expect(addDialog(page).getByRole('alert')).toContainText('We do not know whether Dune Studio was added');
        await addDialog(page).getByRole('link', { name: 'Dune Studio' }).click();
        await expect(heading(page, 'Dune Studio')).toBeVisible();
        await backToList(page);
        const all = stored(org, 'Dune Studio');
        assert.deepEqual([all.length, all[0].history, all[0].audits], [1, ['created'], 1]);
        if (isPhone(page)) await expect.poll(() => shown(page)).toEqual([all[0].id]);
        else await expectIn(page, 'lead', [all[0].id]);
    },

    'two people drag one lead': async (context, { open }) => {
        const { page: mine, org, ids } = await start(context, some());
        if (isPhone(mine)) return NARROW;
        const colleague = person('colleague');
        sql(`INSERT INTO memberships(org_id,user_id,role) VALUES('${org}',${users[colleague]},'admin')`);
        const theirs = await enter(await open(), colleague, leads(org));
        await drag(theirs, ids[0], 'onboarded');
        await expectMessage(theirs, 'Aster Coffee moved to Onboarded.');
        // The old card is in my hand while the list is read again. It is sent with the version that I saw.
        await pick(mine, ids[0]);
        const box = await column(mine, 'active').boundingBox();
        await mine.mouse.move(box.x + box.width / 2, box.y + 100, { steps: 8 });
        await mine.mouse.up();
        await expectMessage(mine, 'Aster Coffee was not moved');
        await expectIn(mine, 'onboarded', [ids[0]]);
        assert.deepEqual(state(org, 'Aster Coffee'), { stage: 'onboarded', version: 2, history: ['created', 'stage'] });
        await mine.getByRole('button', { name: 'Move to Active: Aster Coffee' }).click();
        await expectMessage(mine, 'Aster Coffee moved to Active.');
        await expectIn(mine, 'active', [ids[0]]);
        assert.equal(state(org, 'Aster Coffee').version, 3);
        // The others have the order of Laravel at the next look.
        await theirs.clock.install({ time: Date.now() + 31_000 });
        await refocus(theirs);
        await expectIn(theirs, 'active', [ids[0]]);
        await expectIn(theirs, 'onboarded', []);
    },

    'a viewer has nothing to drag, and one who becomes a viewer is refused': async (context, { open }) => {
        const viewer = await start(context, some(), 'viewer');
        await expect(viewer.page.locator('[data-row] button')).toHaveCount(0);
        if (isPhone(viewer.page)) return;

        const { page, org, ids, name } = await start(await open(), some());
        await pick(page, ids[0]);
        sql(`UPDATE memberships SET role='viewer' WHERE org_id='${org}' AND user_id=${users[name]}`);
        const box = await column(page, 'active').boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + 100, { steps: 8 });
        await page.mouse.up();
        await expect(page.getByRole('note')).toContainText('You are a viewer here.');
        await expect(page.locator('[data-row] button')).toHaveCount(0);
        await expectIn(page, 'pitched', ids);
        assert.deepEqual(state(org, 'Aster Coffee'), { stage: 'pitched', version: 1, history: ['created'] });
    },

    'one stage at a time on a small screen': async (context) => {
        const { page, org, ids } = await start(context, some());
        if (!isPhone(page)) return 'a large screen has all columns';
        const stage = page.getByRole('combobox', { name: 'Stage' });
        await expect(stage).toContainText('Pitched (3)');
        assert.deepEqual(await shown(page), latest(org, 'pitched'));
        await moveInList(page, ids[1], 'Negotiating');
        await expectMessage(page, 'Birch Studio moved to Negotiating.');
        await expect(stage).toContainText('Pitched (2)');
        await page.getByRole('button', { name: 'Next stage: Negotiating' }).click();
        await expect.poll(() => shown(page)).toEqual([ids[1]]);
        await expect(menuButton(page, ids[1])).toBeVisible();
        assert.equal(state(org, 'Birch Studio').stage, 'negotiating');
    },

    'the time to open and to move, with 1500 leads': async (context) => {
        const { page, org } = await startMany(context);
        if (isPhone(page)) return NARROW;
        const measure = stopwatch(page);
        await measure('open the board', 5, 6, () => page.reload());
        assert.deepEqual(await headers(page), storedHeaders(org));
        // A move is sent, and then the lead and six lists are read.
        await measure('a move', 5, 8, () => moveFirst(page));
        assert.deepEqual(await headers(page), storedHeaders(org));
    },

    'the time of a long column, with 1500 leads': async (context) => {
        const { page, org } = await startMany(context);
        if (isPhone(page)) return NARROW;
        const measure = stopwatch(page);
        await measure('more in a column', 3, 1, () => page.getByRole('button', { name: /more in Pitched$/ }).click());
        await expect.poll(async () => (await cardsIn(page, 'pitched')).length).toBe(100);
        // Every page of the column is read again.
        await measure('a move with four pages in the column', 1, 11, () => moveFirst(page));
        const [first] = await cardsIn(page, 'pitched');
        await page.evaluate(() => window.scrollTo(0, 0));
        await drag(page, first, 'active');
        await expectMessage(page, 'moved to Active.');
        await expect(column(page, 'active').locator(`[data-row="${first}"]`)).toBeVisible();
        await expect.poll(() => headers(page)).toEqual(storedHeaders(org));
    },
};

/** A board with 1500 leads, 1050 of them in one column. */
async function startMany(context) {
    const list = Array.from({ length: 1500 }, (_, n) => ({
        name: `Brand ${String(n).padStart(4, '0')}`,
        stage: Object.keys(COLUMNS)[n % 10 < 6 ? 1 : n % 5],
        value: '100000',
        created: `now() - interval '${n + 1} minutes'`,
    }));
    // One command cannot take them all.
    const { page, org } = await start(context, list.slice(0, 300));
    if (!isPhone(page)) {
        for (let from = 300; from < list.length; from += 300) seed(org, list.slice(from, from + 300));
        await page.reload();
        await expectIn(page, 'pitched', latest(org, 'pitched').slice(0, 25));
        await settled();
    }
    return { page, org };
}

/** With the menu, because a drag has its own time. */
async function moveFirst(page) {
    const [first] = await cardsIn(page, 'pitched');
    await moveInList(page, first, 'Active');
}

/** Does something several times, waits for so many answers about leads, and says the medians. */
function stopwatch(page) {
    // Only what is sent for the action counts, not a late answer to what came before.
    const [sent, asked] = [new Set(), []];
    page.on('request', (request) => {
        if (new URL(request.url()).pathname.startsWith('/api/app/pipeline')) sent.add(request);
    });
    page.on('requestfinished', (request) => {
        if (sent.has(request)) asked.push(request.timing().responseEnd);
    });
    const median = (times) => Math.round(times.sort((a, b) => a - b)[times.length >> 1]);
    return async (what, turns, requests, act) => {
        const [each, all] = [[], []];
        for (let turn = 0; turn < turns; turn++) {
            asked.length = 0;
            sent.clear();
            const from = Date.now();
            await act();
            await expect.poll(() => asked.length, { intervals: [20], timeout: 60_000 }).toBe(requests);
            all.push(Date.now() - from);
            each.push(...asked);
            await settled();
        }
        console.log(`        ${what}: ${requests} requests, each ${median(each)} ms, together ${median(all)} ms`);
    };
}
