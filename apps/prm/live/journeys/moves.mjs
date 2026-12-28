// Moving leads from their rows in the list. The stage, the version and the history are read from PostgreSQL.
import assert from 'node:assert/strict';
import {
    choose,
    chooseStage,
    enter,
    expect,
    expectMessage,
    expectShown,
    heading,
    isPhone,
    menuButton,
    moveInList,
    refocus,
    row,
    showAll,
    shown,
    table,
} from '../support/page.mjs';
import { hold, person, rows, seed, settled, sql, stored, users, workspace } from '../support/stack.mjs';

const LABELS = {
    lead: 'Lead',
    pitched: 'Pitched',
    negotiating: 'Negotiating',
    onboarded: 'Onboarded',
    active: 'Active',
    'repeat-client': 'Repeat Client',
    lost: 'Lost',
};
const STAGES = Object.keys(LABELS);

async function start(context, list, role = 'member') {
    const name = person('mover');
    const org = workspace('Studio Moves', { [name]: role });
    const ids = seed(org, list);
    const page = await enter(context, name, table(org));
    await expect(heading(page, 'Leads')).toBeVisible();
    await expect(row(page, ids[0])).toBeVisible();
    return { page, org, ids, name };
}
/** Three leads. The first one has the latest activity. */
const some = (stage = 'lead') =>
    ['Aster Coffee', 'Birch Studio', 'Cedar Works'].map((name, n) => ({
        name,
        stage,
        value: String(100_000 * (n + 1)),
        created: `now() - interval '${n + 1} days'`,
    }));
const state = (org, name) => {
    const [{ stage, version, history }] = stored(org, name);
    return { stage, version, history };
};
/** The order of Laravel by the last activity. */
const latest = (org) =>
    rows(`SELECT e.id FROM pipeline_entries e WHERE e.org_id='${org}'
          ORDER BY (SELECT max(occurred_at) FROM pipeline_activities a WHERE a.pipeline_entry_id=e.id) DESC, e.id DESC`).map(
        ({ id }) => id,
    );
const summary = (page) => page.getByRole('main').locator('header p');

/** The numbers of the stages, as the filter shows them: `{ Lead: 3, Lost: 1 }`, without those that have none. */
async function counts(page) {
    let texts;
    if (isPhone(page)) {
        await page.getByRole('combobox', { name: 'Stage' }).click();
        texts = await page.getByRole('option').allInnerTexts();
        await page.keyboard.press('Escape');
        await expect(page.getByRole('listbox')).toHaveCount(0);
    } else {
        texts = await page.getByRole('group', { name: 'Stage' }).getByRole('button').allInnerTexts();
    }
    return Object.fromEntries(
        texts
            .map((text) => /^(.*?)\s*\(?(\d+)\)?$/s.exec(text.trim()).slice(1))
            .filter(([label, count]) => !label.startsWith('All') && count !== '0')
            .map(([label, count]) => [label, Number(count)]),
    );
}
const storedCounts = (org) =>
    Object.fromEntries(
        rows(`SELECT stage, count(*) FROM pipeline_entries WHERE org_id='${org}' GROUP BY 1`).map(
            ({ stage, count }) => [LABELS[stage], count],
        ),
    );
/** What the summary has to say, from the sums of PostgreSQL. */
function storedSummary(org) {
    const signs = { EUR: '€', PHP: '₱' };
    const worth = rows(`SELECT currency, sum(value_minor)::text AS minor FROM pipeline_entries
                        WHERE org_id='${org}' AND stage<>'lost' GROUP BY 1 ORDER BY 1`).map(
        ({ currency, minor }) =>
            `${signs[currency]}${(Number(minor) / 100).toLocaleString('en', { minimumFractionDigits: 2 }).replace('.00', '')}`,
    );
    const { Lost: lost = 0, ...open } = storedCounts(org);
    const count = Object.values(open).reduce((sum, one) => sum + one, 0);
    return `${count} open leads worth ${worth.join(' and ')}. ${lost} lost.`;
}

export const journeys = {
    'a lead moves from its row, and back': async (context) => {
        const { page, org, ids } = await start(context, some());
        const order = await shown(page);
        assert.deepEqual(order, ids);
        await moveInList(page, ids[1], 'Active');
        await expectMessage(page, 'Birch Studio moved to Active.');
        await expect(row(page, ids[1])).toContainText('Active');
        assert.deepEqual(state(org, 'Birch Studio'), { stage: 'active', version: 2, history: ['created', 'stage'] });

        await page.getByRole('button', { name: 'Move back: Birch Studio' }).click();
        await expectMessage(page, 'Birch Studio moved to Lead.');
        await expect(row(page, ids[1])).not.toContainText('Active');
        assert.deepEqual(state(org, 'Birch Studio'), {
            stage: 'lead',
            version: 3,
            history: ['created', 'stage', 'stage'],
        });
        assert.deepEqual(
            rows(
                `SELECT body FROM pipeline_activities WHERE pipeline_entry_id='${ids[1]}' AND kind='stage' ORDER BY occurred_at`,
            ),
            [{ body: 'Stage changed from lead to active.' }, { body: 'Stage changed from active to lead.' }],
        );
        for (const name of ['Aster Coffee', 'Cedar Works'])
            assert.equal(state(org, name).version, 1, 'the others stay');
        // The rows stay where they are, and stand in the order of Laravel when the person comes anew.
        assert.deepEqual(await shown(page), order);
        await page.reload();
        await expectShown(page, [ids[1], ids[0], ids[2]]);
    },

    'two people move one lead from their lists': async (context, { open }) => {
        const { page: mine, org, ids } = await start(context, some());
        const colleague = person('colleague');
        sql(`INSERT INTO memberships(org_id,user_id,role) VALUES('${org}',${users[colleague]},'admin')`);
        const theirs = await enter(await open(), colleague, table(org));
        await moveInList(theirs, ids[0], 'Lost');
        await expectMessage(theirs, 'Aster Coffee moved to Lost.');

        await moveInList(mine, ids[0], 'Active');
        await expectMessage(mine, 'Aster Coffee was not moved');
        await expectMessage(mine, 'It was changed in the meantime. Its stage is now Lost.');
        await expect(row(mine, ids[0])).toContainText('Lost');
        assert.deepEqual(state(org, 'Aster Coffee'), { stage: 'lost', version: 2, history: ['created', 'stage'] });

        await mine.getByRole('button', { name: 'Move to Active: Aster Coffee' }).click();
        await expectMessage(mine, 'Aster Coffee moved to Active.');
        assert.deepEqual(state(org, 'Aster Coffee'), {
            stage: 'active',
            version: 3,
            history: ['created', 'stage', 'stage'],
        });
    },

    'a viewer has no menu, and one who becomes a viewer loses it': async (context, { open }) => {
        const viewer = await start(context, some(), 'viewer');
        await expect(viewer.page.getByRole('note')).toContainText('You are a viewer here.');
        await expect(viewer.page.locator('[data-row] button')).toHaveCount(0);

        const { page, org, ids, name } = await start(await open(), some());
        await menuButton(page, ids[0]).click();
        await expect(page.getByRole('menu')).toBeVisible();
        sql(`UPDATE memberships SET role='viewer' WHERE org_id='${org}' AND user_id=${users[name]}`);
        await page.getByRole('menuitemradio', { name: 'Active' }).click();
        await expect(page.getByRole('note')).toContainText('You are a viewer here.');
        await expect(row(page, ids[0])).toBeVisible();
        await expect(page.locator('[data-row] button')).toHaveCount(0);
        await expect(row(page, ids[0])).not.toContainText('Active');
        assert.deepEqual(state(org, 'Aster Coffee'), { stage: 'lead', version: 1, history: ['created'] });
    },

    'the list of one stage': async (context) => {
        const { page, org, ids } = await start(context, [...some('pitched'), { name: 'Dune Studio', stage: 'active' }]);
        const pitched = ids.slice(0, 3);
        await chooseStage(page, 'Active');
        await expectShown(page, [ids[3]]);
        await chooseStage(page, 'Pitched');
        await expectShown(page, pitched);
        await moveInList(page, ids[1], 'Active');
        await expectMessage(page, 'Birch Studio moved to Active.');
        await expectMessage(page, 'It is no longer shown under Pitched.');
        await expectShown(page, [ids[0], ids[2]]);
        await expect(summary(page)).toHaveText('2 leads match, worth ₱4,000.');
        await chooseStage(page, 'Active');
        await expectShown(page, [ids[1], ids[3]]);
        await chooseStage(page, 'Pitched');
        await page.getByRole('button', { name: 'Move back: Birch Studio' }).click();
        await expectMessage(page, 'Birch Studio moved to Pitched.');
        await expect(row(page, ids[1])).toBeVisible();
        await settled();
        assert.equal((await shown(page)).length, 3);
        assert.deepEqual(await counts(page), storedCounts(org));
        assert.deepEqual([state(org, 'Birch Studio').stage, state(org, 'Birch Studio').version], ['pitched', 3]);
    },

    'numbers and totals are those of Laravel': async (context) => {
        const list = STAGES.flatMap((stage, n) => [
            { name: `Peso ${stage}`, stage, value: String(1_000_05 * (n + 1)) },
            { name: `Euro ${stage}`, stage, value: String(2_000_10 * (n + 1)), currency: 'EUR' },
        ]);
        const { page, org, ids } = await start(context, list);
        await expect(summary(page)).toHaveText(storedSummary(org));
        for (const [from, to] of [
            ['Peso lead', 'lost'],
            ['Euro lost', 'active'],
            ['Euro pitched', 'repeat-client'],
        ]) {
            const id = ids[list.findIndex(({ name }) => name === from)];
            const lock = await hold('write', { org });
            await moveInList(page, id, LABELS[to]);
            await lock.reached();
            // What the page works out itself while Laravel has not saved yet.
            await expect(row(page, id)).toContainText(LABELS[to]);
            const [text, numbers] = [(await summary(page).innerText()).replace(/\s*Saving…$/, ''), await counts(page)];
            await lock.release();
            await expectMessage(page, `${from} moved to ${LABELS[to]}.`);
            await settled();
            assert.equal(text, storedSummary(org));
            assert.deepEqual(numbers, storedCounts(org));
            await expect(summary(page)).toHaveText(text);
            assert.deepEqual(await counts(page), numbers);
        }
        // From Laravel alone.
        await page.reload();
        await expect(summary(page)).toHaveText(storedSummary(org));
        assert.deepEqual(await counts(page), storedCounts(org));
    },

    'several moves over more than one page': async (context) => {
        const list = Array.from({ length: 57 }, (_, n) => ({
            name: `Brand ${String(n).padStart(2, '0')}`,
            created: `now() - interval '${n + 1} hours'`,
        }));
        const { page, org, ids } = await start(context, list);
        await expectShown(page, ids.slice(0, 25));
        const move = async (n, to) => {
            await moveInList(page, ids[n], to);
            await expectMessage(page, `${list[n].name} moved to ${to}.`);
        };
        await move(3, 'Active');
        await move(24, 'Lost');
        assert.deepEqual(await shown(page), ids.slice(0, 25), 'no row moves');
        await page.getByRole('button', { name: 'Show more' }).click();
        await expectShown(page, ids.slice(0, 50));
        await move(40, 'Pitched');
        await move(0, 'Active');
        await settled();
        assert.equal(await showAll(page), 2);
        assert.deepEqual(await shown(page), ids, 'every lead once, each at its place');
        assert.deepEqual(await counts(page), { Lead: 53, Active: 2, Lost: 1, Pitched: 1 });

        // Another reason to read the list again: the order of Laravel, on all three pages.
        await page.clock.install({ time: Date.now() + 31_000 });
        await refocus(page);
        await expectShown(page, latest(org));
        assert.deepEqual((await shown(page)).slice(0, 4), [ids[0], ids[40], ids[24], ids[3]]);

        // The other way round, a moved lead leaves the first page and comes with the last one.
        await choose(page, 'Order', 'Longest without activity');
        const first = latest(org).reverse();
        await expectShown(page, first.slice(0, 25));
        await moveInList(page, first[2], 'Lost');
        await expect(row(page, first[2])).toHaveCount(0);
        await showAll(page);
        const all = await shown(page);
        assert.equal(new Set(all).size, 57, 'none twice');
        assert.deepEqual(all, latest(org).reverse());
    },

    'a save is held while another lead is moved': async (context) => {
        const { page, org, ids } = await start(context, some());
        const lock = await hold('write', { org });
        await moveInList(page, ids[0], 'Active');
        await lock.reached();
        await moveInList(page, ids[1], 'Lost');
        await lock.reached(2);
        await expect(row(page, ids[0])).toContainText('Active');
        await expect(row(page, ids[1])).toContainText('Lost');
        for (const id of ids.slice(0, 2)) await expect(menuButton(page, id)).toHaveAttribute('aria-busy', 'true');
        await expect(menuButton(page, ids[2])).not.toHaveAttribute('aria-busy');
        assert.equal(state(org, 'Aster Coffee').version, 1, 'nothing is saved yet');
        // While both wait, someone takes the first lead away.
        await lock.release(`DELETE FROM pipeline_entries WHERE id='${ids[0]}'`);
        await expectMessage(page, 'Aster Coffee was not moved');
        await expectMessage(page, 'Birch Studio moved to Lost.');
        await expectShown(page, ids.slice(1));
        assert.equal(stored(org, 'Aster Coffee').length, 0);
        assert.deepEqual(state(org, 'Birch Studio'), { stage: 'lost', version: 2, history: ['created', 'stage'] });
        await expect(summary(page)).toHaveText('1 open lead worth ₱3,000. 1 lost.');
        // Beside the other result the button names its lead.
        await page.getByRole('button', { name: 'Move Birch Studio back' }).click();
        await expect(row(page, ids[1])).not.toContainText('Lost');
        await expect(menuButton(page, ids[1])).not.toHaveAttribute('aria-busy');
        assert.deepEqual([state(org, 'Birch Studio').stage, state(org, 'Birch Studio').version], ['lead', 3]);
    },
};
