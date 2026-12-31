// What a role may do, also when it changes in between, and leads of another workspace.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
    add,
    addDialog,
    backToList,
    enter,
    expect,
    expectMessage,
    heading,
    leads,
    moveTo,
    notFound,
    openEdit,
    refocus,
    save,
    sheet,
    stageButton,
} from '../support/page.mjs';
import { hold, person, seed, settled, sql, sqlLater, stored, users, workspace } from '../support/stack.mjs';

const LEAD = { name: 'Aster Coffee', contact: 'Ana Cruz', notes: 'First notes' };

async function start(context, role, path) {
    const name = person('someone');
    const org = workspace('Studio Open', { [name]: role });
    const [id] = seed(org, [LEAD]);
    const page = await enter(context, name, path ? `${leads(org)}/${path}` : `${leads(org)}/${id}`);
    // An open dialog hides the page behind it from assistive technology, so this looks for the element.
    await expect(page.locator('#main h1')).toBeVisible();
    const row = `org_id='${org}' AND user_id=${users[name]}`;
    return {
        page,
        org,
        id,
        name,
        demote: `UPDATE memberships SET role='viewer' WHERE ${row}`,
        revoke: `UPDATE memberships SET revoked_at=now() WHERE ${row}`,
    };
}

export const journeys = {
    'a viewer reads and cannot write': async (context) => {
        const { page, org, id } = await start(context, 'viewer');
        await expect(page.getByText('You can look at leads, but not change them')).toBeVisible();
        await expect(page.getByText('First notes')).toBeVisible();
        for (const name of ['Edit', /^Stage:/, /next action/, 'New'])
            await expect(page.getByRole('button', { name })).toHaveCount(0);
        await backToList(page);
        await expect(page.locator(`[data-row="${id}"]`)).toBeVisible();
        await expect(page.getByRole('note')).toContainText('You are a viewer here.');
        await expect(page.getByRole('link', { name: /add/i })).toHaveCount(0);
        await page.goto(`${leads(org)}/new`);
        await expect(page).toHaveURL(leads(org));
        await expect(page.getByRole('note')).toContainText('You are a viewer here.');
        await expect(page.getByRole('dialog')).toHaveCount(0);
    },

    // An open form keeps what was typed and cannot be saved.
    'the role is reduced while a lead is edited': async (context) => {
        const { page, org, demote } = await start(context, 'member');
        await openEdit(page);
        await sheet(page).getByLabel('Private notes').fill('Long thoughts');
        sql(demote);
        await save(page).click();
        await expect(sheet(page).getByText('You can look at leads, but not change them')).toBeVisible();
        await expect(sheet(page).getByLabel('Private notes')).toHaveValue('Long thoughts');
        await expect(save(page)).toBeDisabled();
        await expect(page.getByRole('button', { name: 'Edit' })).toHaveCount(0);
        const [lead] = stored(org, 'Aster Coffee');
        assert.deepEqual([lead.notes, lead.version], ['First notes', 1]);
    },

    'what was typed is saved once the person may write again': async (context) => {
        const { page, org, name, demote } = await start(context, 'member');
        await openEdit(page);
        await sheet(page).getByLabel('Private notes').fill('Long thoughts');
        sql(demote);
        await refocus(page);
        await expect(save(page)).toBeDisabled();
        sql(`UPDATE memberships SET role='manager' WHERE org_id='${org}' AND user_id=${users[name]}`);
        await refocus(page);
        await expect(save(page)).toBeEnabled();
        await save(page).click();
        await expect(sheet(page)).toHaveCount(0);
        const [lead] = stored(org, 'Aster Coffee');
        assert.deepEqual([lead.notes, lead.version], ['Long thoughts', 2]);
    },

    'the role is reduced while a lead is added': async (context) => {
        const { page, org, demote } = await start(context, 'member', 'new');
        await page.getByLabel('Brand name').fill('Dune Studio');
        sql(demote);
        await add(page).click();
        await expect(addDialog(page).getByText('You can look at leads, but not change them')).toBeVisible();
        await expect(page.getByLabel('Brand name')).toHaveValue('Dune Studio');
        await expect(add(page)).toBeDisabled();
        assert.equal(stored(org, 'Dune Studio').length, 0);
    },

    'the role is reduced while the window is not looked at': async (context) => {
        const { page, demote } = await start(context, 'member');
        sql(demote);
        await refocus(page);
        await expect(page.getByText('You can look at leads, but not change them')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Edit' })).toHaveCount(0);
    },

    'the role is reduced while a move is under way': async (context) => {
        const { page, org, name, demote } = await start(context, 'member');
        const lock = await hold('member', { org, user: name });
        await stageButton(page, 'Lead').click();
        await page.getByRole('menuitemradio', { name: 'Active' }).click();
        await lock.reached();
        await lock.release(demote);
        await expect(page.getByRole('button', { name: /^Stage:/ })).toHaveCount(0);
        await expect(page.getByText('You can look at leads, but not change them')).toBeVisible();
        assert.deepEqual([stored(org, 'Aster Coffee')[0].stage], ['lead']);
    },

    'the membership ends while a move is being saved': async (context) => {
        const { page, org, revoke } = await start(context, 'member');
        const lock = await hold('write', { org });
        await stageButton(page, 'Lead').click();
        await page.getByRole('menuitemradio', { name: 'Active' }).click();
        await lock.reached();
        // It has to wait for the move, which was allowed when it began.
        const ends = sqlLater(revoke);
        await new Promise((resolve) => setTimeout(resolve, 500));
        assert.equal(sql(`SELECT count(*) FROM memberships WHERE org_id='${org}' AND revoked_at IS NOT NULL`), '0');
        await lock.release();
        await ends;
        const [lead] = stored(org, 'Aster Coffee');
        assert.deepEqual([lead.stage, lead.version, lead.history], ['active', 2, ['created', 'stage']]);
        await refocus(page);
        await expect(heading(page, 'You cannot open this workspace')).toBeVisible();
        await expect(page.getByText('Aster Coffee')).toHaveCount(0);
        await page.goBack().catch(() => {});
        await expect(page.getByText('Aster Coffee')).toHaveCount(0);
    },

    'the membership ends before a save': async (context) => {
        const { page, org, revoke } = await start(context, 'member');
        await openEdit(page);
        await sheet(page).getByLabel('Private notes').fill('Long thoughts');
        sql(revoke);
        await save(page).click();
        await expect(heading(page, 'You cannot open this workspace')).toBeVisible();
        await expect(page.getByText(/Aster Coffee|Studio Open/)).toHaveCount(0);
        assert.equal(stored(org, 'Aster Coffee')[0].version, 1);
    },

    'a lead of another workspace looks like an unknown one': async (context) => {
        const name = person('someone');
        const [org, other, foreign] = [
            workspace('Studio One', { [name]: 'member' }),
            workspace('Studio Two', { [name]: 'member' }),
            workspace('Studio Foreign', {}),
        ];
        const [own] = seed(org, [LEAD]);
        const [theirs] = seed(other, [{ name: 'Second Lead' }]);
        const [hidden] = seed(foreign, [{ name: 'Hidden Lead' }]);
        const page = await enter(context, name, `${leads(org)}/${own}`);
        await expect(heading(page, 'Aster Coffee')).toBeVisible();
        const seen = [];
        for (const id of [theirs, hidden, randomUUID(), 'nonsense', `${own}%20`]) {
            await page.goto(`${leads(org)}/${id}`);
            await expect(notFound(page)).toBeVisible();
            seen.push(await page.getByRole('main').innerText());
            await expect(page).toHaveTitle('We could not find this lead · Studio One · WeavDash');
        }
        assert.equal(new Set(seen).size, 1, 'the page does not tell them apart');
        // With its own workspace the same address works.
        await page.goto(`${leads(other)}/${theirs}`);
        await expect(heading(page, 'Second Lead')).toBeVisible();
        for (const address of [
            `${leads(foreign)}/${hidden}`,
            `${leads(foreign)}/new`,
            `${leads(randomUUID())}/${hidden}`,
        ]) {
            await page.goto(address);
            await expect(heading(page, 'You cannot open this workspace')).toBeVisible();
            await expect(page.getByText(/Hidden Lead|Studio Foreign/)).toHaveCount(0);
            await expect(page.getByRole('textbox')).toHaveCount(0);
        }
    },

    'someone who may write again can go on': async (context) => {
        const { page, org, name, demote } = await start(context, 'member');
        sql(demote);
        await moveTo(page, 'Lead', 'Active');
        await expect(page.getByRole('button', { name: /^Stage:/ })).toHaveCount(0);
        sql(`UPDATE memberships SET role='manager' WHERE org_id='${org}' AND user_id=${users[name]}`);
        // A move that runs while the role changes is dropped, so the page has to know the new one first.
        await settled();
        const session = page.waitForResponse((answer) => answer.url().endsWith('/session/context'));
        await refocus(page);
        await (await session).finished();
        await settled();
        await moveTo(page, 'Lead', 'Active');
        await expectMessage(page, 'Aster Coffee moved to Active.');
    },
};
