// The scenarios T1 to T9 of planning/revamp/api-and-security.md with this client: two tabs, two workspaces, and requests
// that PostgreSQL really holds back. src/scripts/check-api-surface.py proves the side of the server. T10 has no part in a browser.
import assert from 'node:assert/strict';
import {
    add,
    app,
    backToList,
    choose,
    code,
    enter,
    expect,
    expectMessage,
    heading,
    leads,
    openAdd,
    question,
    refocus,
    sendPassword,
    shown,
    signOut,
    status,
    switchByKeyboard,
    switchTo,
    table,
    view,
} from '../support/page.mjs';
import { hold, person, seed, sessionsOf, settled, sql, stored, until, whereIs, workspace } from '../support/stack.mjs';

const pause = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

/** One person with the workspaces A and B. The name of each lead starts with the letter of its workspace. */
async function start(context) {
    const name = person('someone');
    const [A, B] = ['A', 'B'].map((letter) => workspace(`Workspace ${letter}`, { [name]: 'member' }));
    for (const [letter, org] of [
        ['A', A],
        ['B', B],
    ])
        seed(org, [{ name: `${letter} first` }, { name: `${letter} second` }]);
    const page = await enter(context, name, table(A));
    await expectOnly(page, 'A');
    return { page, A, B, name };
}

async function expectOnly(page, letter) {
    await expect(page).toHaveTitle(`Leads · Workspace ${letter} · WeavDash`);
    await expect(page.getByRole('link', { name: `${letter} first` })).toBeVisible();
    const names = await page.locator('[data-row] a').allInnerTexts();
    assert.deepEqual([...new Set(names.map((text) => text[0]))], [letter], 'only leads of this workspace');
}

/** Requests of a page to the API, as `POST /pipeline`. */
function requestsOf(page) {
    const seen = [];
    page.on('request', (request) => {
        const { pathname } = new URL(request.url());
        if (pathname.startsWith('/api/app/')) seen.push(`${request.method()} ${pathname.slice(8)}`);
    });
    return seen;
}

/** What a Vue tab does when a workspace is chosen there. */
const selectInVue = (page, org) =>
    page.evaluate(async (id) => {
        const token = decodeURIComponent(/XSRF-TOKEN=([^;]+)/.exec(document.cookie)[1]);
        const headers = { Accept: 'application/json', 'Content-Type': 'application/json', 'X-XSRF-TOKEN': token };
        const body = JSON.stringify({ org_id: id });
        const answer = await fetch('/api/app/workspace/select', { method: 'POST', headers, body });
        await answer.text();
        return answer.status;
    }, org);

async function fillLead(page, name) {
    await openAdd(page);
    await page.getByLabel('Brand name').fill(name);
}

export const journeys = {
    'T1 a write after another tab opened B': async (context) => {
        const { page, A, B, name } = await start(context);
        await fillLead(page, 'A written');
        const other = await context.newPage();
        await other.goto(leads(A));
        await expectOnly(other, 'A');
        await switchTo(other, 'B');
        await expectOnly(other, 'B');
        assert.equal(await selectInVue(other, B), 200);
        await refocus(page);
        await expect(page.getByLabel('Brand name')).toHaveValue('A written');
        await add(page).click();
        await expect(heading(page, 'A written')).toBeVisible();
        assert.deepEqual(whereIs('A written', name), { [A]: 1 });
        await fillLead(other, 'B written');
        await add(other).click();
        await expect(heading(other, 'B written')).toBeVisible();
        assert.deepEqual(whereIs('B written', name), { [B]: 1 });
    },

    'T2 a slow read of A ends after the switch to B': async (context) => {
        const { page } = await start(context);
        const lock = await hold('read');
        await choose(page, 'Order', 'Name, A to Z');
        await lock.reached();
        await switchTo(page, 'B');
        // B is open and its own list is held back too, so anything of A would stay in sight.
        await lock.reached(2);
        await expect(page).toHaveTitle('Leads · Workspace B · WeavDash');
        await pause(300);
        assert.equal(await page.getByText(/^A (first|second)$/).count(), 0, 'nothing of A under B');
        await lock.release();
        await expectOnly(page, 'B');
        await settled();
        await expectOnly(page, 'B');
        await page.goBack();
        await expectOnly(page, 'A');
        await page.goForward();
        await expectOnly(page, 'B');
    },

    'T2 a slow read in one tab, and the switch in the other': async (context) => {
        const { page, A, name } = await start(context);
        const other = await context.newPage();
        await other.goto(leads(A));
        await expectOnly(other, 'A');
        const seen = requestsOf(other);
        const lock = await hold('read');
        await choose(page, 'Order', 'Name, A to Z');
        await lock.reached();
        await switchTo(other, 'B');
        await expect(other.getByText('Opening Workspace B')).toBeAttached();
        await pause(700);
        assert.deepEqual(seen, [], 'the switch waits for the read of the other tab');
        await lock.release();
        await expectOnly(other, 'B');
        await expectOnly(page, 'A');
        assert.equal(seen[0], 'POST /workspace/enter');
    },

    'T2 an answer that the browser gets late': async (context) => {
        const { page } = await start(context);
        // The real answer for A, brought to the browser only when B is open.
        let deliver = () => {};
        const late = new Promise((resolve) => (deliver = resolve));
        let delivered = false;
        await page.route(/\/api\/app\/pipeline\?.*sort=brand/, async (route) => {
            const response = await route.fetch();
            await late;
            await route.fulfill({ response }).catch(() => {});
            delivered = true;
        });
        await choose(page, 'Order', 'Name, A to Z');
        await switchTo(page, 'B');
        await expectOnly(page, 'B');
        deliver();
        await until(() => delivered, 'The late answer was not delivered.');
        await pause(300);
        await expectOnly(page, 'B');
        await view(page, 'Table');
        // The same list as the late one: it is asked for anew, and the answer for A is nowhere.
        const lock = await hold('read');
        await choose(page, 'Order', 'Name, A to Z');
        await lock.reached();
        await pause(300);
        assert.equal(await page.getByText(/^A (first|second)$/).count(), 0, 'the late answer is not kept');
        await lock.release();
        await expectOnly(page, 'B');
    },

    'T3 a slow write in A commits during the switch': async (context) => {
        const { page, A, name } = await start(context);
        await fillLead(page, 'A slow');
        const seen = requestsOf(page);
        const lock = await hold('write', { org: A });
        await add(page).click();
        await lock.reached();
        await switchByKeyboard(page, 'B');
        await expect(question(page)).toContainText('Leave while it is being saved?');
        await expect(question(page)).toContainText('you get no message after you have left this workspace');
        await question(page).getByRole('button', { name: 'Leave page' }).click();
        await pause(700);
        assert.deepEqual(whereIs('A slow', name), {});
        assert.ok(!seen.includes('POST /workspace/enter'), 'the switch waits for the write');
        await lock.release();
        await expectOnly(page, 'B');
        assert.deepEqual(whereIs('A slow', name), { [A]: 1 });
        await expect(page.getByText('A slow')).toHaveCount(0);
        await page.goBack();
        await expectOnly(page, 'A');
        await expect(page.getByRole('link', { name: 'A slow' })).toBeVisible();
        assert.equal(seen.filter((request) => request === 'POST /pipeline').length, 1);
    },

    'T3 a slow write in one tab, and the switch in the other': async (context) => {
        const { page, A, name } = await start(context);
        const other = await context.newPage();
        await other.goto(leads(A));
        await expectOnly(other, 'A');
        await fillLead(page, 'A slow');
        const lock = await hold('write', { org: A });
        await add(page).click();
        await lock.reached();
        await switchTo(other, 'B');
        await pause(300);
        await lock.release();
        await expect(heading(page, 'A slow')).toBeVisible();
        await expectMessage(page, 'A slow is added.');
        await expectOnly(other, 'B');
        assert.deepEqual(whereIs('A slow', name), { [A]: 1 });
    },

    'T4 the tab closes during a write': async (context) => {
        const { page, A, name } = await start(context);
        await fillLead(page, 'A left');
        const lock = await hold('write', { org: A });
        await add(page).click();
        await lock.reached();
        const other = await context.newPage();
        await page.close();
        await lock.release();
        await settled();
        const found = stored(A, 'A left');
        assert.ok(found.length <= 1);
        for (const { history, audits } of found) assert.deepEqual([history, audits], [['created'], 1], 'complete');
        // The lock of the closed tab holds up nobody, and the list tells the truth.
        await other.goto(leads(A));
        await expectOnly(other, 'A');
        await expect(other.getByRole('link', { name: 'A left' })).toHaveCount(found.length);
    },

    'T5 many tabs at once': async (context) => {
        const { page, A, B, name } = await start(context);
        const tabs = [{ tab: page, letter: 'A', org: A }];
        for (const [letter, org] of [
            ['B', B],
            ['A', A],
            ['B', B],
        ]) {
            const tab = await context.newPage();
            await tab.goto(leads(org));
            await expectOnly(tab, letter);
            tabs.push({ tab, letter, org });
        }
        const names = [];
        for (let turn = 0; turn < 4; turn++) {
            await Promise.all([
                ...tabs.map(async ({ tab, letter }, n) => {
                    const lead = `${letter} turn ${turn} tab ${n}`;
                    names.push([lead, letter]);
                    await fillLead(tab, lead);
                    await add(tab).click();
                    await expect(heading(tab, lead)).toBeVisible();
                    await backToList(tab);
                    await expectOnly(tab, letter);
                }),
                // Vue tabs of the same browser keep choosing, and other lists are read in between.
                ...[A, B, A, B].map((org) => selectInVue(page, org)),
                ...tabs.flatMap(({ tab }) => [A, B].map((org) => status(tab, '/pipeline', org))),
            ]);
        }
        for (const [lead, letter] of names)
            assert.deepEqual(whereIs(lead, name), { [letter === 'A' ? A : B]: 1 }, lead);
        for (const { tab, letter } of tabs) {
            await tab.reload();
            await expectOnly(tab, letter);
            assert.equal((await shown(tab)).length, 10);
        }
    },

    'T8 an authenticator check beside a slow read': async (context) => {
        const name = person('guarded', { enrolled: true });
        const org = workspace('Workspace A', { [name]: 'member' });
        seed(org, [{ name: 'A first' }]);
        const [page, other] = [await context.newPage(), await context.newPage()];
        await page.goto(leads(org));
        await sendPassword(page, name);
        await other.goto(leads(org));
        for (const tab of [page, other]) await expect(heading(tab, 'Authenticator check')).toBeVisible();
        const seen = requestsOf(page);
        const lock = await hold('session');
        await refocus(other);
        await lock.reached();
        await page.getByLabel('Authenticator code').fill(code(name));
        await page.getByRole('button', { name: 'Verify and continue' }).click();
        await pause(700);
        assert.deepEqual(seen, [], 'the check waits for the read of the other tab');
        await lock.release();
        for (const tab of [page, other]) await expectOnly(tab, 'A');
        assert.equal(sessionsOf(name), 1, 'one session');
        await Promise.all([page.reload(), other.reload()]);
        for (const tab of [page, other]) await expectOnly(tab, 'A');
    },

    'T9 signing out during a slow read': async (context) => {
        const { page, name } = await start(context);
        const lock = await hold('read');
        await choose(page, 'Order', 'Name, A to Z');
        await lock.reached();
        await signOut(page, name);
        await expectSignedOut(page, name);
        await lock.release();
        await settled();
        await expectStaysOut(page, name);
    },

    'T9 signing out during a slow write': async (context) => {
        const { page, A, name } = await start(context);
        const other = await context.newPage();
        await other.goto(leads(A));
        await expectOnly(other, 'A');
        // Another page of the workspace, so that Back has one to go to. The form is a dialog and no step.
        for (const tab of [page, other]) {
            await tab.getByRole('link', { name: 'A first' }).click();
            await expect(heading(tab, 'A first')).toBeVisible();
        }
        await page.getByRole('button', { name: 'New' }).click();
        await page.getByRole('menuitem', { name: 'Add a lead' }).click();
        await page.getByLabel('Brand name').fill('A last');
        const lock = await hold('write', { org: A });
        await add(page).click();
        await lock.reached();
        await signOut(other, name);
        for (const tab of [page, other]) await expectSignedOut(tab, name);
        await lock.release();
        await settled();
        assert.ok(stored(A, 'A last').length <= 1);
        for (const { history, audits } of stored(A, 'A last')) assert.deepEqual([history, audits], [['created'], 1]);
        for (const tab of [page, other]) await expectStaysOut(tab, name);
    },
};

async function expectSignedOut(page, name) {
    await expect(page.getByText('You are signed out.')).toBeVisible();
    assert.equal(sessionsOf(name), 0, 'no session is left');
}

/** The late answer brings nothing back: not the cookie, not the page, and nothing is kept in the browser. */
async function expectStaysOut(page, name) {
    assert.equal(sessionsOf(name), 0, 'no session came back');
    await page.goBack();
    await expect(heading(page, 'Sign in to WeavDash')).toBeVisible();
    await expect(page.getByText(/[AB] first|Workspace [AB]/)).toHaveCount(0);
    await page.goto(app);
    await expect(heading(page, 'Sign in to WeavDash')).toBeVisible();
    const kept = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));
    assert.doesNotMatch(kept, /first|second|Workspace|example\.test/);
    assert.equal(sql(`SELECT count(*) FROM sessions WHERE user_id IS NOT NULL`), '0');
}
