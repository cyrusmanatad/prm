import type { Locator, Page } from '@playwright/test';
import type { Lead } from '../src/features/leads/api/schemas';
import { lead, leadId } from '../test/support/lead-lists';
import { recorded, WORKSPACE } from '../test/support/recorded';
import { Account, OTHER } from './support/account';
import { expect, held, test, type FakeApi } from './support/api';
import { bodyOf, goInApp, sessionAs } from './support/lead';
import { holdDrawing, LeadServer, moveButton, moveTo, rowOf, trafficOf } from './support/leads';
import { expectSound, heading } from './support/page';

const LIST = `/w/${WORKSPACE}/leads`;
const TABLE = `${LIST}?view=table`;
const NOW = new Date('2026-01-10T12:00:00Z');
const MOVE = 'POST /pipeline/*/stage';
const READ = 'GET /pipeline';

/** Lead 1 has the latest activity. Each is worth ₱100. */
const some = (count: number, changes: Partial<Lead> = {}) =>
    Array.from({ length: count }, (_, index) =>
        lead(index + 1, {
            stage: 'pitched',
            version: 1,
            value_minor: '10000',
            last_activity_at: new Date(Date.UTC(2026, 0, 10, 10, 0, -index)).toISOString(),
            ...changes,
        }),
    );

const names = (page: Page) => page.locator('[data-row] a');
const message = (page: Page) => page.locator('[data-message]');
/** The sentence above the list, without what is said to screen readers. */
const summary = (page: Page) => page.getByRole('main').locator('header p');

/** The number at a stage of the filter, which is a row of buttons or one field. */
async function expectCount(page: Page, stage: string, count: number) {
    if (page.viewportSize()!.width >= 768) {
        await expect(page.getByRole('group', { name: 'Stage' }).getByRole('button', { name: stage })).toHaveText(
            `${stage}${count}`,
        );
        return;
    }
    await page.getByRole('menu').waitFor({ state: 'detached' });
    await page.getByRole('combobox', { name: 'Stage' }).click();
    await expect(page.getByRole('option', { name: stage })).toHaveText(`${stage} (${count})`);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('option')).toHaveCount(0);
}

/** The menu has come in and stands. */
async function expectStill(page: Page) {
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    await menu.evaluate((element) => Promise.all(element.getAnimations().map(({ finished }) => finished)));
}

/** The window gets the focus again when the rows are older than 30 seconds, so they are read again. */
async function refresh(page: Page) {
    await page.clock.setFixedTime(new Date(NOW.getTime() + 60_000));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));
}

/** Every text that an element shows from here on. */
async function watch(page: Page, selector: string) {
    await page.evaluate((selector) => {
        const seen: string[] = [];
        Object.assign(window, { seen });
        new MutationObserver(() => seen.push(document.querySelector(selector)?.textContent ?? '')).observe(
            document.body,
            { subtree: true, childList: true, characterData: true },
        );
    }, selector);
    return () => page.evaluate(() => (window as unknown as { seen: string[] }).seen);
}

test.beforeEach(({ page }) => page.clock.setFixedTime(NOW));

test('a row shows the new stage at once, and the numbers with it', async ({ page, api }) => {
    const server = new LeadServer(api, some(3));
    const late = held(() => recorded('post-pipeline-entry-stage/success'));
    api.on(MOVE, async (request) => {
        await late.answer();
        return server.move(request);
    });
    await page.goto(TABLE);
    await expect(summary(page)).toHaveText('3 open leads worth ₱300.');
    const button = moveButton(page, 2);
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menuitemradio', { name: 'Pitched' })).toBeChecked();
    await expectSound(page, { menu: true });
    await page.keyboard.press('l');
    await page.getByRole('menuitemradio', { name: 'Lost' }).press('Enter');

    // Laravel has not answered.
    await expect(rowOf(page, 2)).toContainText('Lost');
    await expect(summary(page)).toHaveText(/^2 open leads worth ₱200\. 1 lost\./);
    await expect(button).toBeFocused();
    await expect(button).toHaveAttribute('aria-busy', 'true');
    await expect(page.getByRole('status').filter({ hasText: 'Saving…' })).toHaveCount(1);
    await expectCount(page, 'Pitched', 2);
    await expectCount(page, 'Lost', 1);
    await expect(message(page)).toHaveCount(0);
    await expect.poll(() => trafficOf(api)).toEqual(['GET list', 'POST 2/stage']);

    const from = api.requests.length;
    late.release();
    await expect(message(page)).toContainText('Lead 2 moved to Lost.');
    await expect(message(page)).toContainText('Its value no longer counts in your totals.');
    await expect(button).not.toHaveAttribute('aria-busy');
    await expect(summary(page)).toHaveText('2 open leads worth ₱200. 1 lost.');
    // The list is read once more, and the lead once for its new version.
    await expect.poll(() => trafficOf(api, from).sort()).toEqual(['GET 2', 'GET list']);
    expect(bodyOf(api.sent(MOVE)[0])).toEqual({ stage: 'lost', version: 1 });
    await expectSound(page);

    // Back, with the new version.
    await page.getByRole('button', { name: 'Move back: Lead 2' }).click();
    await expect(rowOf(page, 2)).toContainText('Pitched');
    await expect(message(page)).toContainText('Lead 2 moved to Pitched.');
    await expect(summary(page)).toHaveText('3 open leads worth ₱300.');
    expect(bodyOf(api.sent(MOVE)[1])).toEqual({ stage: 'pitched', version: 2 });
});

test('a viewer gets no menu', async ({ page, api }) => {
    new LeadServer(api, some(2)).canWrite = false;
    await page.goto(TABLE);
    await expect(names(page)).toHaveCount(2);
    await expect(page.getByRole('button', { name: /^Move/ })).toHaveCount(0);
});

test.describe('a move that Laravel refuses', () => {
    /** With `+500` it is an answer of the server that failed, of which no one is recorded. */
    const refusal = (name: string) => {
        const { headers, ...answer } = recorded(name.replace('+500', ''));
        if (!name.endsWith('+500')) return { headers, ...answer };
        return { status: 500, headers, body: { code: 'server_error', message: '' } };
    };

    for (const [how, answer, reason, canRepeat] of [
        ['a rate limit', 'post-login/rate-limited', /Too many attempts\. Try again in \d+ seconds?\./, true],
        ['a fault of the server', 'post-login/rate-limited+500', 'Something went wrong. Please try again.', true],
        ['a wrong value', 'post-pipeline-entry-stage/validation-failed', 'must be at least 1.', false],
        ['an old page', 'post-pipeline-entry-stage/csrf-expired', 'Please try again.', true],
    ] as const) {
        test(`is taken back and explained: ${how}`, async ({ page, api }) => {
            const server = new LeadServer(api, some(3));
            const late = held(() => refusal(answer));
            api.on(MOVE, late.answer);
            await page.goto(TABLE);
            await expect(names(page)).toHaveCount(3);
            const before = await page.getByRole('table').innerText();
            await moveTo(page, 2, 'Lost');
            await expect(rowOf(page, 2)).toContainText('Lost');
            await expect(summary(page)).toContainText('1 lost.');
            late.release();
            await expect(message(page).getByRole('alert')).toContainText('Lead 2 was not moved');
            await expect(message(page)).toContainText(reason);
            await expect(rowOf(page, 2)).toContainText('Pitched');
            await expect(moveButton(page, 2)).toBeFocused();
            await expect(summary(page)).toHaveText('3 open leads worth ₱300.');
            expect(await page.getByRole('table').innerText()).toBe(before);
            // Nothing has changed, so nothing is read again, and nothing is sent again.
            await page.waitForTimeout(300);
            expect(api.sent(MOVE)).toHaveLength(1);
            expect(api.sent(READ)).toHaveLength(1);
            expect(api.sent('GET /pipeline/*')).toHaveLength(0);

            // Only the person does it again, and only if that can help.
            const again = message(page).getByRole('button', { name: 'Try again: Lead 2' });
            await expect(again).toHaveCount(canRepeat ? 1 : 0);
            if (!canRepeat) return;
            await expect(again).toHaveText('Try again');
            api.on(MOVE, (request) => server.move(request));
            await again.click();
            await expect(message(page)).toContainText('Lead 2 moved to Lost.');
            await expect(rowOf(page, 2)).toContainText('Lost');
            expect(api.sent(MOVE)).toHaveLength(2);
        });
    }

    test('offline, nothing is sent and the row goes back', async ({ page, api, context }) => {
        new LeadServer(api, some(3));
        await page.goto(TABLE);
        await expect(names(page)).toHaveCount(3);
        await page.route('**/api/app/pipeline/**', (route) => route.abort('internetdisconnected'));
        await context.setOffline(true);
        await moveTo(page, 2, 'Lost');
        await expect(message(page)).toContainText('You are offline, so nothing was sent.');
        await expect(rowOf(page, 2)).toContainText('Pitched');
        await expect(summary(page)).toHaveText('3 open leads worth ₱300.');
        await context.setOffline(false);
        await page.waitForTimeout(300);
        expect(api.sent(MOVE)).toHaveLength(0);
        await page.unroute('**/api/app/pipeline/**');
        await message(page).getByRole('button', { name: 'Try again: Lead 2' }).click();
        await expect(message(page)).toContainText('Lead 2 moved to Lost.');
        expect(api.sent(MOVE)).toHaveLength(1);
    });

    test('because someone was faster: shows the lead as it is now, and the person decides', async ({ page, api }) => {
        const server = new LeadServer(api, some(3));
        await page.goto(TABLE);
        await expect(names(page)).toHaveCount(3);
        server.change(leadId(2), { stage: 'lost', value_minor: '99900', version: 7 });
        await moveTo(page, 2, 'Active');
        await expect(message(page).getByRole('alert')).toContainText('Lead 2 was not moved');
        await expect(message(page)).toContainText('It was changed in the meantime. Its stage is now Lost.');
        await expect(rowOf(page, 2)).toContainText('Lost');
        await expect(rowOf(page, 2)).toContainText('₱999');
        await expect(summary(page)).toHaveText('2 open leads worth ₱200. 1 lost.');
        expect(api.sent(MOVE)).toHaveLength(1);
        await page.getByRole('button', { name: 'Move to Active: Lead 2' }).click();
        await expect(message(page)).toContainText('Lead 2 moved to Active.');
        await expect(rowOf(page, 2)).toContainText('Active');
        await expect(summary(page)).toHaveText('3 open leads worth ₱1,199.');
        expect(bodyOf(api.sent(MOVE)[1])).toEqual({ stage: 'active', version: 7 });
    });

    test('because the lead is gone: the row leaves and the focus goes on', async ({ page, api }) => {
        const server = new LeadServer(api, some(3));
        await page.goto(TABLE);
        await expect(names(page)).toHaveCount(3);
        server.leads = server.leads.filter(({ id }) => id !== leadId(2));
        await moveTo(page, 2, 'Active');
        await expect(message(page)).toContainText('It is no longer here. Someone may have deleted it.');
        await expect(names(page)).toHaveText(['Lead 1', 'Lead 3']);
        await expect(page.getByRole('link', { name: 'Lead 3' })).toBeFocused();
        await expect(summary(page)).toHaveText('2 open leads worth ₱200.');
    });

    test('because the role allows it no more: the menus go away', async ({ page, api }) => {
        const server = new LeadServer(api, some(3));
        await page.goto(TABLE);
        await expect(names(page)).toHaveCount(3);
        server.canWrite = false;
        await moveTo(page, 2, 'Active');
        await expect(message(page)).toContainText('Lead 2 was not moved');
        await expect(page.getByRole('note')).toContainText('You are a viewer here.');
        await expect(page.getByRole('button', { name: /^Move/ })).toHaveCount(0);
        await expect(rowOf(page, 2)).toContainText('Pitched');
        await expect(page.getByRole('link', { name: 'Lead 2' })).toBeFocused();
        expect(api.sent(MOVE)).toHaveLength(1);
    });

    test('because the session has another role now: the page opens anew for a viewer', async ({ page, api }) => {
        const server = new LeadServer(api, some(3));
        await page.goto(TABLE);
        await expect(names(page)).toHaveCount(3);
        server.canWrite = false;
        api.on('GET /session/context', () => sessionAs('viewer'));
        await moveTo(page, 2, 'Active');
        await expect(page.getByRole('note')).toContainText('You are a viewer here.');
        await expect(rowOf(page, 2)).toContainText('Pitched');
        await expect(page.getByRole('button', { name: /^Move/ })).toHaveCount(0);
        // As after every change of the visit, the message goes. The note says why nothing can be changed.
        await expect(message(page)).toHaveCount(0);
        expect(api.sent(MOVE)).toHaveLength(1);
    });
});

test.describe('a move without a clear answer', () => {
    for (const [how, saved] of [
        ['saved', true],
        ['not saved', false],
    ] as const) {
        test(`is checked and never sent again: ${how}`, async ({ page, api }) => {
            const server = new LeadServer(api, some(3));
            api.on(MOVE, (request) => {
                if (saved) server.move(request);
                // What a web server says when the application behind it does not answer in time.
                return { status: 504, headers: { 'content-type': 'text/html' }, body: '' };
            });
            await page.goto(TABLE);
            await moveTo(page, 2, 'Lost');
            await expect(message(page)).toContainText('We do not know whether Lead 2 was moved');
            await expect(message(page)).toContainText(`Its stage is now ${saved ? 'Lost' : 'Pitched'}.`);
            await expect(rowOf(page, 2)).toContainText(saved ? 'Lost' : 'Pitched');
            await expect(summary(page)).toHaveText(
                saved ? '2 open leads worth ₱200. 1 lost.' : '3 open leads worth ₱300.',
            );
            await expect.poll(() => api.sent(READ).length).toBe(2);
            await page.waitForTimeout(300);
            expect(api.sent(MOVE)).toHaveLength(1);
            expect(api.sent('GET /pipeline/*')).toHaveLength(1);
            await expect(message(page).getByRole('button', { name: /^Try again/ })).toHaveCount(0);
        });
    }

    test('a saved move stays in the row although the lead cannot be loaded again', async ({ page, api }) => {
        new LeadServer(api, some(3));
        await page.goto(TABLE);
        await expect(names(page)).toHaveCount(3);
        api.on('GET /pipeline/*', 'post-login/rate-limited');
        api.on(READ, () => null);
        await moveTo(page, 2, 'Lost');
        await expect(message(page)).toContainText('Lead 2 moved to Lost.');
        await expect(moveButton(page, 2)).not.toHaveAttribute('aria-busy');
        await expect(rowOf(page, 2)).toContainText('Lost');
        await expect(summary(page)).toContainText('2 open leads worth ₱200. 1 lost.');
    });
});

test('another workspace opened during a move gets nothing of it', async ({ page, api }) => {
    const account = new Account(api);
    const server = new LeadServer(api, some(3));
    const late = held(() => recorded('post-pipeline-entry-stage/success'));
    // The same leads stand for those of the other workspace, so none of them is moved.
    api.on(MOVE, late.answer);
    api.on(READ, (request) => {
        const answer = server.list(request);
        const id = request.headers()['x-workspace-id']!;
        return { ...answer, headers: { ...answer.headers, 'x-workspace-id': id } };
    });
    await page.goto(TABLE);
    await moveTo(page, 2, 'Lost');
    await expect(rowOf(page, 2)).toContainText('Lost');
    await goInApp(page, `/w/${OTHER}/leads?view=table`);
    await expect(page.getByText('Opening Second Studio').first()).toBeAttached();
    const from = api.requests.length;
    late.release();
    await expect(names(page)).toHaveCount(3);
    await expect(rowOf(page, 2)).toContainText('Pitched');
    await expect(summary(page)).toHaveText('3 open leads worth ₱300.');
    await page.waitForTimeout(300);
    await expect(message(page)).toHaveCount(0);
    const reads = api.requests.slice(from).filter((request) => request.url().includes('/pipeline'));
    expect(reads.map((request) => request.headers()['x-workspace-id'])).toEqual([OTHER]);
    expect(account.next).toBe('app');
});

test.describe('in the list of one stage', () => {
    test('the row leaves at once, the focus goes to the next one, and it is said', async ({ page, api }) => {
        const server = new LeadServer(api, some(3));
        const late = held(() => recorded('post-pipeline-entry-stage/success'));
        api.on(MOVE, async (request) => {
            await late.answer();
            return server.move(request);
        });
        await page.goto(`${TABLE}&stage=pitched`);
        await expect(summary(page)).toHaveText('3 leads match, worth ₱300.');
        await moveTo(page, 2, 'Active');
        await expect(names(page)).toHaveText(['Lead 1', 'Lead 3']);
        await expect(page.getByRole('link', { name: 'Lead 3' })).toBeFocused();
        await expect(summary(page)).toHaveText(/^2 leads match, worth ₱200\./);
        await expect(page.getByRole('main')).toContainText('Saving…');
        await expectCount(page, 'Pitched', 2);
        await expectCount(page, 'Active', 1);
        late.release();
        await expect(message(page)).toContainText('Lead 2 moved to Active.');
        await expect(message(page)).toContainText('It is no longer shown under Pitched.');
        await expect(names(page)).toHaveText(['Lead 1', 'Lead 3']);
        await page.getByRole('button', { name: 'Move back: Lead 2' }).click();
        // Where it was before.
        await expect(names(page)).toHaveText(['Lead 1', 'Lead 2', 'Lead 3']);
        await expect(message(page)).toContainText('Lead 2 moved to Pitched.');
        await expect(message(page)).not.toContainText('no longer shown');
        await expect.poll(() => api.sent(READ).length).toBe(3);
        await expect(names(page)).toHaveText(['Lead 1', 'Lead 2', 'Lead 3']);
    });

    test('a lead that is on its way there is shown and counted at once', async ({ page, api }) => {
        const server = new LeadServer(api, some(3));
        const late = held(() => recorded('post-pipeline-entry-stage/success'));
        api.on(MOVE, async (request) => {
            await late.answer();
            return server.move(request);
        });
        await page.goto(`${TABLE}&stage=active`);
        await expect(page.getByRole('heading', { name: 'No lead is in this stage' })).toBeVisible();
        await goInApp(page, `${TABLE}&stage=pitched`);
        await moveTo(page, 2, 'Active');
        await expect(names(page)).toHaveText(['Lead 1', 'Lead 3']);
        const seen = await watch(page, 'main');
        await goInApp(page, `${TABLE}&stage=active`);
        await expect(names(page)).toHaveText(['Lead 2']);
        await expect(summary(page)).toHaveText(/^1 lead matches, worth ₱100\./);
        await expectCount(page, 'Active', 1);
        await expectCount(page, 'Pitched', 2);
        late.release();
        await expect(message(page)).toContainText('Lead 2 moved to Active.');
        await expect(message(page)).not.toContainText('no longer shown');
        await expect.poll(() => api.sent(READ).length).toBe(3);
        await page.waitForTimeout(300);
        expect((await seen()).filter((text) => text.includes('No lead is in this stage'))).toEqual([]);

        // The undo counts for the list that is shown now.
        await page.getByRole('button', { name: 'Move back: Lead 2' }).click();
        await expect(message(page)).toContainText('Lead 2 moved to Pitched. It is no longer shown under Active.');
    });

    test('a lead that is refused leaves the list it was on its way to, with its numbers', async ({ page, api }) => {
        new LeadServer(api, some(3));
        const late = held(() => recorded('post-login/rate-limited'));
        api.on(MOVE, () => late.answer());
        await page.goto(`${TABLE}&stage=active`);
        await expect(page.getByRole('heading', { name: 'No lead is in this stage' })).toBeVisible();
        await goInApp(page, `${TABLE}&stage=pitched`);
        await moveTo(page, 2, 'Active');
        await goInApp(page, `${TABLE}&stage=active`);
        await expect(names(page)).toHaveText(['Lead 2']);
        late.release();
        await expect(message(page)).toContainText('Lead 2 was not moved');
        await expect(page.getByRole('heading', { name: 'No lead is in this stage' })).toBeVisible();
        await expectCount(page, 'Active', 0);
        await expectCount(page, 'Pitched', 3);
        await page.goBack();
        await expect(names(page)).toHaveText(['Lead 1', 'Lead 2', 'Lead 3']);
    });

    test('an open menu does not hold the rows of the list before', async ({ page, api }) => {
        new LeadServer(api, [...some(2), { ...some(1)[0]!, ...lead(3, { stage: 'active' }) }]);
        await page.goto(`${TABLE}&stage=active`);
        await expect(names(page)).toHaveText(['Lead 3']);
        await goInApp(page, `${TABLE}&stage=pitched`);
        await expect(names(page)).toHaveText(['Lead 1', 'Lead 2']);
        await moveButton(page, 1).click();
        await expect(page.getByRole('menu')).toBeVisible();
        await page.goBack();
        await expect(names(page)).toHaveText(['Lead 3']);
        await page.goForward();
        await expect(names(page)).toHaveText(['Lead 1', 'Lead 2']);
    });

    test('nothing is said about a list that was left before the answer', async ({ page, api }) => {
        const server = new LeadServer(api, some(3));
        const late = held(() => recorded('post-pipeline-entry-stage/success'));
        api.on(MOVE, async (request) => {
            await late.answer();
            return server.move(request);
        });
        await page.goto(`${TABLE}&stage=pitched`);
        await moveTo(page, 2, 'Active');
        await goInApp(page, TABLE);
        await expect(names(page)).toHaveCount(0);
        late.release();
        await expect(message(page)).toContainText('Lead 2 moved to Active.');
        await expect(names(page)).toHaveCount(3);
        await expect(message(page)).not.toContainText('no longer shown');
    });

    test('a move on the page of a lead says nothing about a list', async ({ page, api }) => {
        new LeadServer(api, some(3));
        await page.goto(`${TABLE}&stage=pitched`);
        await page.getByRole('link', { name: 'Lead 2' }).click();
        await page.getByRole('button', { name: /^Stage: / }).click();
        await page.getByRole('menuitemradio', { name: 'Active' }).click();
        await expect(message(page)).toContainText('Lead 2 moved to Active.');
        await expect(message(page)).not.toContainText('no longer shown');
        await page.getByRole('button', { name: 'Move back: Lead 2' }).click();
        await expect(message(page)).toContainText('Lead 2 moved to Pitched.');
        await expect(message(page)).not.toContainText('no longer shown');
    });

    test('a row that comes back takes the focus again, unless the person went on', async ({ page, api }) => {
        new LeadServer(api, some(3));
        let late = held(() => recorded('post-login/rate-limited'));
        api.on(MOVE, () => late.answer());
        await page.goto(`${TABLE}&stage=pitched`);
        await moveTo(page, 2, 'Active');
        await expect(page.getByRole('link', { name: 'Lead 3' })).toBeFocused();
        late.release();
        await expect(names(page)).toHaveText(['Lead 1', 'Lead 2', 'Lead 3']);
        await expect(moveButton(page, 2)).toBeFocused();

        late = held(() => recorded('post-login/rate-limited'));
        await moveTo(page, 2, 'Active');
        await expect(page.getByRole('link', { name: 'Lead 3' })).toBeFocused();
        await page.getByRole('searchbox').focus();
        late.release();
        await expect(names(page)).toHaveText(['Lead 1', 'Lead 2', 'Lead 3']);
        await expect(page.getByRole('searchbox')).toBeFocused();
    });

    for (const how of ['a conflict', 'an unclear answer'] as const) {
        test(`the row and the focus after ${how}, while the list loads again`, async ({ page, api }) => {
            const server = new LeadServer(api, some(3));
            await page.goto(`${TABLE}&stage=onboarded`);
            await expect(page.getByRole('heading', { name: 'No lead is in this stage' })).toBeVisible();
            await goInApp(page, `${TABLE}&stage=pitched`);
            await expect(names(page)).toHaveCount(3);
            server.change(leadId(2), { stage: 'onboarded' });
            if (how === 'an unclear answer') {
                api.on(MOVE, () => ({ status: 504, headers: { 'content-type': 'text/html' }, body: '' }));
            }
            const late = held(() => recorded('get-pipeline/success'));
            api.on(READ, async (request) => {
                await late.answer();
                return server.list(request);
            });
            await moveTo(page, 2, 'Active');
            await expect(message(page)).toContainText('Its stage is now Onboarded.');
            await expect(names(page)).toHaveText(['Lead 1', 'Lead 3']);
            await expect(page.getByRole('link', { name: 'Lead 3' })).toBeFocused();
            await expectCount(page, 'Onboarded', 1);
            // The list of the stage it is in now knows it before Laravel answers.
            await goInApp(page, `${TABLE}&stage=onboarded`);
            await expect(names(page)).toHaveText(['Lead 2']);
            late.release();
        });
    }

    test('the only row leaves the title with the focus, and comes back when it is refused', async ({ page, api }) => {
        new LeadServer(api, some(1));
        const late = held(() => recorded('post-login/rate-limited'));
        api.on(MOVE, late.answer);
        await page.goto(`${TABLE}&stage=pitched`);
        await moveTo(page, 1, 'Active');
        await expect(page.getByRole('heading', { name: 'No lead is in this stage' })).toBeVisible();
        await expect(heading(page, 'Leads')).toBeFocused();
        late.release();
        await expect(message(page)).toContainText('Lead 1 was not moved');
        await expect(names(page)).toHaveText(['Lead 1']);
        await expect(rowOf(page, 1)).toContainText('Pitched');
        await expect(moveButton(page, 1)).toBeFocused();
        await expect(summary(page)).toHaveText('1 lead matches, worth ₱100.');
    });
});

test.describe('the order of the rows', () => {
    for (const [direction, before, laravel] of [
        ['desc', ['Lead 1', 'Lead 2', 'Lead 3'], ['Lead 2', 'Lead 1', 'Lead 3']],
        ['asc', ['Lead 3', 'Lead 2', 'Lead 1'], ['Lead 3', 'Lead 1', 'Lead 2']],
    ] as const) {
        test(`stays after a move here, until the list is read for another reason (${direction})`, async ({
            page,
            api,
        }) => {
            const server = new LeadServer(api, some(3));
            await page.goto(`${TABLE}${direction === 'asc' ? '&direction=asc' : ''}`);
            await expect(names(page)).toHaveText([...before]);
            server.rename(leadId(1), 'Read again');
            await moveTo(page, 2, 'Active');
            await expect(message(page)).toContainText('Lead 2 moved to Active.');
            await expect(rowOf(page, 1)).toContainText('Read again');
            await expect(names(page)).toHaveText([...before]);
            await expect(moveButton(page, 2)).toBeFocused();
            await refresh(page);
            await expect(names(page)).toHaveText([...laravel]);
            await expect(moveButton(page, 2)).toBeFocused();
        });
    }

    test.describe('on a device that draws only after the answer is there', () => {
        /** Lets the moves end and the list be read again before anything is drawn. */
        async function endUndrawn(page: Page, api: FakeApi, release: () => void) {
            const reads = api.sent(READ).length;
            const drawing = await holdDrawing(page);
            const answered = page.waitForResponse((response) => response.url().endsWith('/pipeline'));
            release();
            await answered;
            expect(api.sent(READ).length).toBeGreaterThan(reads);
            await drawing.draw();
        }
        /** Moves that wait for `release`. */
        function slowMoves(api: FakeApi, server: LeadServer) {
            const late = held(() => recorded('post-pipeline-entry-stage/success'));
            api.on(MOVE, async (request) => {
                await late.answer();
                return server.move(request);
            });
            return late;
        }

        test('a move here moves no row', async ({ page, api }) => {
            const server = new LeadServer(api, some(3));
            const late = slowMoves(api, server);
            await page.goto(TABLE);
            await expect(names(page)).toHaveCount(3);
            server.rename(leadId(1), 'Read again');
            await moveTo(page, 2, 'Active');
            await expect(rowOf(page, 2)).toContainText('Active');
            await endUndrawn(page, api, late.release);
            await expect(message(page)).toContainText('Lead 2 moved to Active.');
            await expect(rowOf(page, 1)).toContainText('Read again');
            await expect(names(page)).toHaveText(['Lead 1', 'Lead 2', 'Lead 3']);
            // Any other reason still brings the order of Laravel.
            await refresh(page);
            await expect(names(page)).toHaveText(['Lead 2', 'Lead 1', 'Lead 3']);
        });

        test('two moves with one read after them move no row', async ({ page, api }) => {
            const server = new LeadServer(api, some(4));
            const late = slowMoves(api, server);
            await page.goto(TABLE);
            await expect(names(page)).toHaveCount(4);
            server.rename(leadId(1), 'Read again');
            await moveTo(page, 2, 'Active');
            await moveTo(page, 3, 'Lost');
            await expect(rowOf(page, 3)).toContainText('Lost');
            await endUndrawn(page, api, late.release);
            await expect(message(page)).toContainText(/Lead [23] moved to/);
            await expect(rowOf(page, 1)).toContainText('Read again');
            await expect(names(page)).toHaveText(['Lead 1', 'Lead 2', 'Lead 3', 'Lead 4']);
            await refresh(page);
            await expect(names(page).last()).toHaveText('Lead 4');
            await expect(names(page).nth(2)).toHaveText('Lead 1');
        });

        test('a move during a refresh for another reason moves no row', async ({ page, api }) => {
            const server = new LeadServer(api, some(3));
            const late = slowMoves(api, server);
            await page.goto(TABLE);
            await expect(names(page)).toHaveCount(3);
            server.rename(leadId(1), 'Read again');
            const read = held(() => recorded('get-pipeline/success'));
            api.on(READ, async (request) => {
                await read.answer();
                return server.list(request);
            });
            await refresh(page);
            await expect.poll(() => api.sent(READ).length).toBe(2);
            await moveTo(page, 2, 'Active');
            await expect(rowOf(page, 2)).toContainText('Active');
            const drawing = await holdDrawing(page);
            late.release();
            // The refresh is given up for the read after the move.
            await expect.poll(() => api.sent(READ).length).toBe(3);
            const answered = page.waitForResponse((response) => response.url().endsWith('/pipeline'));
            read.release();
            await answered;
            await drawing.draw();
            await expect(rowOf(page, 1)).toContainText('Read again');
            await expect(message(page)).toContainText('Lead 2 moved to Active.');
            await expect(names(page)).toHaveText(['Lead 1', 'Lead 2', 'Lead 3']);
        });

        test('a move on the page of a lead moves no row after Back', async ({ page, api }) => {
            const server = new LeadServer(api, some(3));
            await page.goto(TABLE);
            await expect(names(page)).toHaveCount(3);
            server.rename(leadId(1), 'Read again');
            await page.getByRole('link', { name: 'Lead 2' }).click();
            await page.getByRole('button', { name: /^Stage: / }).click();
            await page.getByRole('menuitemradio', { name: 'Active' }).click();
            await expect(message(page)).toContainText('Lead 2 moved to Active.');
            const read = held(() => recorded('get-pipeline/success'));
            api.on(READ, async (request) => {
                await read.answer();
                return server.list(request);
            });
            await page.goBack();
            await expect(names(page)).toHaveText(['Lead 1', 'Lead 2', 'Lead 3']);
            await expect.poll(() => api.sent(READ).length).toBe(2);
            const drawing = await holdDrawing(page);
            const answered = page.waitForResponse((response) => response.url().endsWith('/pipeline'));
            read.release();
            await answered;
            await drawing.draw();
            await expect(rowOf(page, 1)).toContainText('Read again');
            await expect(names(page)).toHaveText(['Lead 1', 'Lead 2', 'Lead 3']);
        });

        test('"Show more" straight after a move misses no lead', async ({ page, api }) => {
            const server = new LeadServer(api, some(57));
            const late = slowMoves(api, server);
            await page.goto(TABLE);
            // The last one of the page, where the next page begins.
            await moveTo(page, 25, 'Active');
            await expect(rowOf(page, 25)).toContainText('Active');
            const read = held(() => recorded('get-pipeline/success'));
            api.on(READ, async (request) => {
                await read.answer();
                return server.list(request);
            });
            const drawing = await holdDrawing(page);
            late.release();
            await expect.poll(() => api.sent(READ).length).toBe(2);
            // The screen does not know yet that the list is being read.
            await page.getByRole('button', { name: 'Show more' }).click();
            await page.waitForTimeout(300);
            read.release();
            await drawing.draw();
            await expect(names(page)).toHaveText(Array.from({ length: 50 }, (_, index) => `Lead ${index + 1}`));
        });
    });

    test('stays when the read after a move works only at the second try', async ({ page, api }) => {
        const server = new LeadServer(api, some(3));
        await page.goto(TABLE);
        await expect(names(page)).toHaveCount(3);
        server.rename(leadId(1), 'Read again');
        let works = false;
        api.on(READ, (request) => (works ? server.list(request) : recorded('post-login/rate-limited')));
        await moveTo(page, 2, 'Active');
        await expect(page.getByText('The list could not be updated')).toBeVisible();
        works = true;
        await page.getByRole('button', { name: 'Try again' }).click();
        await expect(page.getByText('The list could not be updated')).toHaveCount(0);
        await expect(rowOf(page, 1)).toContainText('Read again');
        await expect(names(page)).toHaveText(['Lead 1', 'Lead 2', 'Lead 3']);
    });

    test('is that of Laravel again after another filter', async ({ page, api }) => {
        const server = new LeadServer(api, some(3));
        await page.goto(TABLE);
        await expect(names(page)).toHaveCount(3);
        server.rename(leadId(1), 'Read again');
        await moveTo(page, 2, 'Active');
        await expect(rowOf(page, 1)).toContainText('Read again');
        await expect(names(page)).toHaveText(['Lead 1', 'Lead 2', 'Lead 3']);
        await goInApp(page, `${TABLE}&sort=brand&direction=desc`);
        await expect(names(page)).toHaveText(['Lead 3', 'Lead 2', 'Lead 1']);
        await page.goBack();
        await expect(names(page)).toHaveText(['Lead 2', 'Lead 1', 'Lead 3']);
    });

    test('has the leads of others where Laravel puts them, and loses none on the next page', async ({ page, api }) => {
        const server = new LeadServer(api, some(27));
        await page.goto(TABLE);
        await expect(names(page)).toHaveCount(25);
        server.leads = [...server.leads, { ...some(1)[0]!, ...lead(28, { stage: 'pitched', version: 1 }) }];
        server.change(leadId(28), {});
        await moveTo(page, 9, 'Active');
        // The new one is at the second place: only the moved one had an activity after it.
        await expect(names(page).nth(1)).toHaveText('Lead 28');
        await expect(names(page)).toHaveCount(25);
        await expect(names(page).nth(9)).toHaveText('Lead 9');
        await page.getByRole('button', { name: 'Show more' }).click();
        await expect(names(page)).toHaveCount(28);
        expect(new Set(await names(page).allTextContents()).size).toBe(28);
        await expect(names(page).nth(9)).toHaveText('Lead 9');
    });

    test('stays when "Show more" is pressed while the list is still read after a move', async ({ page, api }) => {
        const server = new LeadServer(api, some(57));
        await page.goto(TABLE);
        await expect(names(page)).toHaveCount(25);
        const late = held(() => recorded('get-pipeline/success'));
        api.on(READ, async (request) => {
            await late.answer();
            return server.list(request);
        });
        // The second one is the last of the page, where the next page begins.
        await moveTo(page, 4, 'Active');
        await expect(message(page)).toContainText('Lead 4 moved to Active.');
        await moveTo(page, 25, 'Active');
        await expect(message(page)).toContainText('Lead 25 moved to Active.');
        await page.getByRole('button', { name: 'Show more' }).click();
        late.release();
        await expect(names(page)).toHaveText(Array.from({ length: 50 }, (_, index) => `Lead ${index + 1}`));
    });

    test('gives a lead that left the loaded page its place at the end when the next page comes', async ({
        page,
        api,
    }) => {
        new LeadServer(api, some(27));
        await page.goto(`${TABLE}&direction=asc`);
        await expect(names(page)).toHaveCount(25);
        await expect(names(page).nth(1)).toHaveText('Lead 26');
        await moveTo(page, 25, 'Active');
        // It has the latest activity now, so it is on the second page.
        await expect(rowOf(page, 25)).toHaveCount(0);
        await expect(names(page)).toHaveCount(25);
        await page.getByRole('button', { name: 'Show more' }).click();
        await expect(names(page)).toHaveCount(27);
        await expect(names(page).last()).toHaveText('Lead 25');
        expect(new Set(await names(page).allTextContents()).size).toBe(27);
    });

    for (const last of [26, 27]) {
        test(`stays when the list of ${last} has to start from the first page again`, async ({ page, api }) => {
            const server = new LeadServer(api, some(last));
            await page.goto(TABLE);
            await moveTo(page, 9, 'Active');
            await expect.poll(() => api.sent(READ).length).toBe(2);
            let isRefused = false;
            api.on(READ, (request) => {
                if (isRefused || !request.url().includes('cursor')) return server.list(request);
                isRefused = true;
                // The lead of the cursor is gone.
                server.leads = server.leads.filter(({ id }) => id !== leadId(25));
                return recorded('get-pipeline/cursor-not-found');
            });
            await page.getByRole('button', { name: 'Show more' }).click();
            await expect(names(page)).toHaveCount(last - 1);
            await expect(names(page).last()).toHaveText(`Lead ${last}`);
            await expect(names(page).first()).toHaveText('Lead 1');
            await expect(names(page).nth(8)).toHaveText('Lead 9');
        });
    }

    test('does not keep a place that was only guessed', async ({ page, api }) => {
        const [first] = some(1);
        const server = new LeadServer(
            api,
            [2, 4, 5, 6, 8].map((n) => ({
                ...first!,
                ...lead(n, { stage: n === 5 ? 'pitched' : 'active', version: 1 }),
            })),
        );
        await page.goto(`${TABLE}&stage=active&sort=brand`);
        await expect(names(page)).toHaveText(['Lead 2', 'Lead 4', 'Lead 6', 'Lead 8']);
        await goInApp(page, `${TABLE}&stage=pitched`);
        await moveTo(page, 5, 'Active');
        await expect(message(page)).toContainText('Lead 5 moved to Active.');
        const late = held(() => recorded('get-pipeline/success'));
        api.on(READ, async (request) => {
            await late.answer();
            return server.list(request);
        });
        await page.goBack();
        // Nobody knows its place until Laravel says it, but it is there.
        await expect(names(page)).toHaveCount(5);
        late.release();
        await expect(names(page)).toHaveText(['Lead 2', 'Lead 4', 'Lead 5', 'Lead 6', 'Lead 8']);
    });

    test('is that of Laravel when a refresh works at the second try', async ({ page, api }) => {
        const server = new LeadServer(api, some(3));
        await page.goto(TABLE);
        await expect(names(page)).toHaveCount(3);
        server.change(leadId(3), {});
        let works = false;
        api.on(READ, (request) => (works ? server.list(request) : recorded('post-login/rate-limited')));
        await refresh(page);
        await expect(page.getByText('The list could not be updated')).toBeVisible();
        works = true;
        await page.getByRole('button', { name: 'Try again' }).click();
        await expect(names(page)).toHaveText(['Lead 3', 'Lead 1', 'Lead 2']);
    });

    test('changes without the page scrolling', async ({ page, api }) => {
        const server = new LeadServer(api, some(25));
        await page.goto(TABLE);
        await expect(names(page)).toHaveCount(25);
        server.rename(leadId(1), 'Read again');
        await rowOf(page, 14).scrollIntoViewIfNeeded();
        await moveButton(page, 9).click();
        await expect(page.getByRole('menu')).toBeVisible();
        const at = () => page.evaluate(() => Math.round(window.scrollY));
        const place = await at();
        expect(place).toBeGreaterThan(0);
        await page.getByRole('menuitemradio', { name: 'Active' }).click();
        await expect(message(page)).toContainText('Lead 9 moved to Active.');
        await expect(rowOf(page, 1)).toContainText('Read again');
        await expect(names(page).first()).toHaveText('Lead 1');
        expect(await at()).toBe(place);
        await refresh(page);
        await expect(names(page).first()).toHaveText('Lead 9');
        await page.waitForTimeout(300);
        expect(await at()).toBe(place);
    });

    test('changes without the page scrolling while the menu still fades out', async ({ page, api }) => {
        const server = new LeadServer(api, some(25));
        await page.goto(TABLE);
        await expect(names(page)).toHaveCount(25);
        server.rename(leadId(1), 'Read again');
        await rowOf(page, 14).scrollIntoViewIfNeeded();
        await moveButton(page, 9).click();
        await expectStill(page);
        const place = await page.evaluate(() => window.scrollY);
        expect(place).toBeGreaterThan(0);
        // A slow moment: it stops there. The button gets the focus back when the menu is gone.
        const slow = await page.addStyleTag({
            content: '[role=menu][data-state=closed] { animation-play-state: paused !important }',
        });
        await page.getByRole('menuitemradio', { name: 'Active' }).click();
        await expect(message(page)).toContainText('Lead 9 moved to Active.');
        await expect(rowOf(page, 1)).toContainText('Read again');
        await refresh(page);
        await expect(names(page).first()).toHaveText('Lead 9');
        await expect(page.locator('[role=menu]')).toBeAttached();
        await slow.evaluate((style) => (style as HTMLElement).remove());
        await expect(moveButton(page, 9)).toBeFocused();
        expect(await page.evaluate(() => window.scrollY)).toBe(place);
    });

    for (const [view, address] of [
        ['board', LIST],
        ['table', TABLE],
    ] as const)
        test(`changes on the ${view} when a menu closes, without the page scrolling`, async ({ page, api }) => {
            const server = new LeadServer(api, some(25));
            await page.goto(address);
            await rowOf(page, 14).scrollIntoViewIfNeeded();
            await moveButton(page, 9).click();
            await expectStill(page);
            const place = await page.evaluate(() => window.scrollY);
            expect(place).toBeGreaterThan(0);
            server.change(leadId(9), { contact_name: 'Changed by another' });
            const answered = page.waitForResponse((response) => response.url().includes('/pipeline'));
            await refresh(page);
            await answered;
            // Nothing moves under the open menu.
            await page.waitForTimeout(300);
            await expect(names(page).first()).toHaveText('Lead 1');
            await page.keyboard.press('Escape');
            await expect(names(page).first()).toHaveText('Lead 9');
            await expect(moveButton(page, 9)).toBeFocused();
            expect(await page.evaluate(() => window.scrollY)).toBe(place);
        });
});

test.describe('while the list is being read', () => {
    test('a page asked for with "Show more" still comes, with the move in it', async ({ page, api }) => {
        const server = new LeadServer(api, some(27));
        await page.goto(TABLE);
        await expect(names(page)).toHaveCount(25);
        const late = held(() => recorded('get-pipeline/success'));
        api.on(READ, async (request) => {
            const answer = server.list(request);
            await late.answer();
            return answer;
        });
        await page.getByRole('button', { name: 'Show more' }).click();
        await expect.poll(() => api.sent(READ).length).toBe(2);
        await moveTo(page, 2, 'Lost');
        await expect(message(page)).toContainText('Lead 2 moved to Lost.');
        await expect(summary(page)).toHaveText(/^26 open leads worth ₱2,600\. 1 lost\./);
        late.release();
        await expect(names(page)).toHaveCount(27);
        await expect(rowOf(page, 2)).toContainText('Lost');
        await expect(summary(page)).toHaveText('26 open leads worth ₱2,600. 1 lost.');
        await expect(page.getByRole('button', { name: 'Show more' })).toHaveCount(0);
        expect(api.sent(MOVE)).toHaveLength(1);
    });

    test('"Show more" during a move waits for its end and counts the lead once', async ({ page, api }) => {
        const server = new LeadServer(api, some(27));
        const late = held(() => recorded('post-login/rate-limited'));
        api.on(MOVE, async (request) => {
            // Saved, but the answer is on its way: another page would already count it.
            server.move(request);
            await late.answer();
            return recorded('post-pipeline-entry-stage/success');
        });
        await page.goto(TABLE);
        await moveTo(page, 2, 'Lost');
        await expect(rowOf(page, 2)).toContainText('Lost');
        await page.getByRole('button', { name: 'Show more' }).click();
        await page.waitForTimeout(300);
        await expect(summary(page)).toHaveText(/^26 open leads worth ₱2,600\. 1 lost\./);
        late.release();
        await expect(names(page)).toHaveCount(27);
        await expect(summary(page)).toHaveText('26 open leads worth ₱2,600. 1 lost.');
    });

    test('a page that was asked for before the move and already counts it is read again', async ({ page, api }) => {
        const server = new LeadServer(api, some(27));
        await page.goto(TABLE);
        await expect(names(page)).toHaveCount(25);
        const more = held(() => recorded('get-pipeline/success'));
        const late = held(() => recorded('post-pipeline-entry-stage/success'));
        api.on(READ, async (request) => {
            await more.answer();
            return server.list(request);
        });
        api.on(MOVE, async (request) => {
            server.move(request);
            return late.answer();
        });
        await page.getByRole('button', { name: 'Show more' }).click();
        await expect.poll(() => api.sent(READ).length).toBe(2);
        await moveTo(page, 2, 'Lost');
        await expect.poll(() => api.sent(MOVE).length).toBe(1);
        const answered = page.waitForResponse((response) => response.url().includes('cursor='));
        more.release();
        await answered;
        // Time for the answer to do harm.
        await page.waitForTimeout(300);
        await expect(summary(page)).toHaveText(/^26 open leads worth ₱2,600\. 1 lost\./);
        late.release();
        await expect(names(page)).toHaveCount(27);
        await expect(summary(page)).toHaveText('26 open leads worth ₱2,600. 1 lost.');
    });

    test('an answer from before the move is not shown', async ({ page, api }) => {
        const server = new LeadServer(api, some(3));
        await page.goto(TABLE);
        await expect(names(page)).toHaveCount(3);
        const late = held(() => recorded('get-pipeline/success'));
        api.on(READ, async (request) => {
            const answer = server.list(request);
            await late.answer();
            return answer;
        });
        await refresh(page);
        await expect.poll(() => api.sent(READ).length).toBe(2);
        await moveTo(page, 2, 'Lost');
        await expect(message(page)).toContainText('Lead 2 moved to Lost.');
        // The old read was given up for a new one.
        await expect.poll(() => api.sent(READ).length).toBe(3);
        // Every stage that the row ever shows from here on.
        const seen = await watch(page, `[data-row="${leadId(2)}"]`);
        const answered = page.waitForResponse((response) => response.url().endsWith('/pipeline'));
        late.release();
        await answered;
        await page.waitForTimeout(300);
        await expect(names(page)).toHaveText(['Lead 1', 'Lead 2', 'Lead 3']);
        expect((await seen()).filter((text) => !text.includes('Lost'))).toEqual([]);
        await expect(summary(page)).toHaveText('2 open leads worth ₱200. 1 lost.');
    });

    test('nothing moves under an open menu, and an older version is not overwritten unseen', async ({ page, api }) => {
        const server = new LeadServer(api, some(3));
        await page.goto(TABLE);
        await moveButton(page, 2).click();
        const active = page.getByRole('menuitemradio', { name: 'Active' });
        await expectStill(page);
        const place = await active.boundingBox();
        server.change(leadId(3), {});
        server.change(leadId(2), { stage: 'onboarded', version: 5 });
        await refresh(page);
        await expect.poll(() => api.sent(READ).length).toBe(2);
        await page.waitForTimeout(400);
        expect(await active.boundingBox()).toEqual(place);
        await expect(names(page)).toHaveText(['Lead 1', 'Lead 2', 'Lead 3']);
        await expect(page.getByRole('menuitemradio', { name: 'Pitched' })).toBeChecked();
        await active.click();
        await expect(message(page)).toContainText('It was changed in the meantime. Its stage is now Onboarded.');
        await expect(rowOf(page, 2)).toContainText('Onboarded');
        // What waited comes when the menu is closed.
        await expect(names(page)).toHaveText(['Lead 2', 'Lead 3', 'Lead 1']);
        expect(bodyOf(api.sent(MOVE)[0])).toEqual({ stage: 'active', version: 1 });
    });

    test('nothing moves when one menu opens straight after another', async ({ page, api, hasTouch }) => {
        // Room for the menu below its button, so that it does not cover the row above.
        await page.setViewportSize({ ...page.viewportSize()!, height: 1600 });
        const server = new LeadServer(api, some(4));
        await page.goto(TABLE);
        const press = (number: number) =>
            hasTouch ? moveButton(page, number).tap() : moveButton(page, number).click();
        await press(3);
        await expect(page.getByText('Move Lead 3 to')).toBeVisible();
        // What came while the first menu was open waits for the end of the second one, too.
        server.change(leadId(4), {});
        await refresh(page);
        await expect.poll(() => api.sent(READ).length).toBe(2);
        await press(2);
        await expect(page.getByText('Move Lead 2 to')).toBeVisible();
        await expect(page.getByRole('menu')).toHaveCount(1);
        await expectStill(page);
        const place = await page.getByRole('menuitemradio', { name: 'Active' }).boundingBox();
        await page.waitForTimeout(400);
        await expect(names(page)).toHaveText(['Lead 1', 'Lead 2', 'Lead 3', 'Lead 4']);
        expect(await page.getByRole('menuitemradio', { name: 'Active' }).boundingBox()).toEqual(place);
        await page.keyboard.press('Escape');
        await expect(names(page)).toHaveText(['Lead 4', 'Lead 1', 'Lead 2', 'Lead 3']);
    });

    test('an open menu holds the rows, but not what is said about the list', async ({ page, api }) => {
        const server = new LeadServer(api, some(3));
        const late = held(() => recorded('post-pipeline-entry-stage/success'));
        api.on(MOVE, async (request) => {
            await late.answer();
            return server.move(request);
        });
        await page.goto(TABLE);
        await moveTo(page, 1, 'Lost');
        await expect(page.locator('main p').filter({ hasText: 'Saving…' })).toBeVisible();
        await page.getByRole('menu').waitFor({ state: 'detached' });
        await moveButton(page, 2).click();
        await expectStill(page);
        const active = page.getByRole('menuitemradio', { name: 'Active' });
        const place = await active.boundingBox();
        late.release();
        await expect(message(page)).toContainText('Lead 1 moved to Lost.');
        await expect(page.getByText('Saving…').filter({ visible: true })).toHaveCount(0);
        await expect(page.getByRole('status').filter({ hasText: 'Saving…' })).toHaveCount(0);

        // A notice comes where it moves no row, and stands above them once the menu is closed.
        await expect.poll(() => api.sent(READ).length).toBe(2);
        api.on(READ, 'post-login/rate-limited');
        await refresh(page);
        const notice = page.getByText('The list could not be updated');
        await expect(notice).toBeVisible();
        expect(await active.boundingBox()).toEqual(place);
        await page.keyboard.press('Escape');
        await expect(page.getByRole('menu')).toHaveCount(0);
        const top = async (part: Locator) => (await part.boundingBox())!.y;
        expect(await top(notice)).toBeLessThan(await top(rowOf(page, 1)));
    });

    test('a lead that is gone stays until its menu is closed, and then the focus goes on', async ({ page, api }) => {
        const server = new LeadServer(api, some(3));
        await page.goto(TABLE);
        await moveButton(page, 2).click();
        await expect(page.getByRole('menu')).toBeVisible();
        server.leads = server.leads.filter(({ id }) => id !== leadId(2));
        await refresh(page);
        await expect.poll(() => api.sent(READ).length).toBe(2);
        await page.waitForTimeout(300);
        await expect(names(page)).toHaveCount(3);
        await page.keyboard.press('Escape');
        await expect(names(page)).toHaveText(['Lead 1', 'Lead 3']);
        await expect(page.getByRole('link', { name: 'Lead 3' })).toBeFocused();
        expect(api.sent(MOVE)).toHaveLength(0);
    });
});

for (const [where, address] of [
    ['the whole list', TABLE],
    ['the list of one stage', `${TABLE}&stage=pitched`],
] as const) {
    test(`an open menu stays in place when another move ends, in ${where}`, async ({ page, api }) => {
        const server = new LeadServer(api, some(3));
        const late = held(() => recorded('post-login/rate-limited'));
        api.on(MOVE, (request) => (request.url().includes(leadId(1)) ? late.answer() : server.move(request)));
        await page.goto(address);
        await moveTo(page, 1, 'Lost');
        await expect(page.getByRole('menu')).toHaveCount(0);
        await moveButton(page, 2).click();
        const active = page.getByRole('menuitemradio', { name: 'Active' });
        await expectStill(page);
        const place = await active.boundingBox();
        late.release();
        await expect(message(page)).toContainText('Lead 1 was not moved');
        await page.waitForTimeout(400);
        expect(await active.boundingBox()).toEqual(place);

        // The reason for lead 1 is still there while lead 2 moves and afterwards.
        await active.click();
        await expect(message(page)).toContainText('Lead 2 moved to Active.');
        await expect(message(page)).toContainText('Lead 1 was not moved');
        await expect(message(page)).toContainText('Too many attempts');
        // Only the newest success has a button, and it names its lead.
        await expect(message(page).getByRole('button')).toHaveText(['Move Lead 2 back', '']);
        await expect(rowOf(page, 1)).toContainText('Pitched');
    });
}

test('the button names the lead only beside other results', async ({ page, api }) => {
    const server = new LeadServer(api, some(3));
    await page.goto(TABLE);
    await moveTo(page, 1, 'Active');
    const button = message(page).getByRole('button').first();
    await expect(button).toHaveAccessibleName('Move back: Lead 1');
    await expect(button).toHaveText('Move back');
    api.on(MOVE, (request) =>
        request.url().includes(leadId(2)) ? recorded('post-login/rate-limited') : server.move(request),
    );
    await moveTo(page, 2, 'Active');
    await expect(message(page)).toContainText('Lead 2 was not moved');
    await expect(button).toHaveAccessibleName('Try again: Lead 2');
    await moveTo(page, 3, 'Active');
    await expect(button).toHaveText('Move Lead 3 back');
});

test('a new move takes away only what was said about the same lead', async ({ page, api }) => {
    const server = new LeadServer(api, some(3));
    let works = false;
    api.on(MOVE, (request) => (works ? server.move(request) : recorded('post-login/rate-limited')));
    await page.goto(TABLE);
    await moveTo(page, 1, 'Lost');
    await expect(message(page)).toContainText('Lead 1 was not moved');
    await moveTo(page, 2, 'Lost');
    await expect(message(page)).toContainText('Lead 2 was not moved');
    await expect(message(page)).toContainText('Lead 1 was not moved');
    works = true;
    await moveTo(page, 1, 'Lost');
    await expect(message(page)).toContainText('Lead 1 moved to Lost.');
    await expect(message(page)).not.toContainText('Lead 1 was not moved');
    await expect(message(page)).toContainText('Lead 2 was not moved');
});

test('the newest success stands beside the reasons of failures, and can be undone', async ({ page, api }) => {
    const server = new LeadServer(api, some(4));
    api.on(MOVE, (request) =>
        request.url().includes(leadId(1)) ? recorded('post-login/rate-limited') : server.move(request),
    );
    await page.goto(TABLE);
    await moveTo(page, 1, 'Lost');
    await expect(message(page)).toContainText('Lead 1 was not moved');
    for (const number of [2, 3, 4]) {
        await moveTo(page, number, 'Active');
        await expect(message(page)).toContainText(`Lead ${number} moved to Active.`);
        await expect(message(page)).toContainText('Lead 1 was not moved');
        await expect(message(page)).toContainText('Too many attempts');
    }
    await expect(message(page)).not.toContainText('Lead 3 moved');
    await message(page).getByRole('button', { name: 'Move Lead 4 back' }).click();
    await expect(message(page)).toContainText('Lead 4 moved to Pitched.');
    // The undo takes away only its own result.
    await expect(message(page)).toContainText('Lead 1 was not moved');
    await expect(rowOf(page, 4)).toContainText('Pitched');
});

test('many refusals have one reason, and say how many more there are', async ({ page, api }) => {
    const server = new LeadServer(api, some(5));
    let works = false;
    api.on(MOVE, (request) => (works ? server.move(request) : recorded('post-login/rate-limited')));
    await page.goto(TABLE);
    for (const number of [1, 2, 3, 4, 5]) {
        await moveTo(page, number, 'Lost');
        await expect(message(page)).toContainText(`Lead ${number} was not moved`);
    }
    await expect(message(page).getByRole('alert')).toHaveText(
        /^Lead 3 was not moved\.Lead 4 was not moved\. Lead 5 was not moved\. Too many attempts\.[^.]*\. 2 more changes had a problem\.$/,
    );
    await expect(message(page).getByRole('button')).toHaveCount(1);
    // One that works now is no problem any more.
    works = true;
    await moveTo(page, 1, 'Lost');
    await expect(message(page)).toContainText('Lead 1 moved to Lost.');
    await expect(message(page)).toContainText('Lead 5 was not moved. Too many attempts.');
    await expect(message(page)).toContainText('2 more changes had a problem.');
});

test('what is said about another lead names it, also on its own page', async ({ page, api }) => {
    const server = new LeadServer(api, some(3, { next_action_due: '2026-01-09T09:00:00+00:00' }));
    const refusal = held(() => recorded('post-login/rate-limited'));
    api.on(MOVE, () => refusal.answer());
    await page.goto(TABLE);
    await moveTo(page, 1, 'Lost');
    await page.getByRole('link', { name: 'Lead 2' }).click();
    await expect(heading(page, 'Lead 2')).toBeVisible();
    const saved = held(() => recorded('patch-pipeline-entry/success'));
    api.on('PATCH /pipeline/*', async () => {
        server.change(leadId(2), { next_action_due: '2026-01-11T09:00:00+00:00' });
        return saved.answer();
    });
    await page.getByRole('button', { name: 'Change the next action' }).click();
    await page.getByRole('menuitem', { name: /^Tomorrow/ }).click();
    refusal.release();
    await expect(message(page)).toContainText('Lead 1 was not moved');
    saved.release();
    await expect(message(page)).toContainText('Lead 2: Next action set for');
    await expect(message(page)).toContainText('Lead 1 was not moved');
});

test('a very long name leaves room on a phone', async ({ page, api }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const name = `Aster ${'Coffee '.repeat(22)}`.trim().slice(0, 160);
    new LeadServer(api, some(1, { brand_name: name }));
    await page.goto(TABLE);
    await page.getByRole('button', { name: /^Move Aster/ }).click();
    await page.getByRole('menuitemradio', { name: 'Lost' }).click();
    await expect(message(page)).toContainText('… moved to Lost.');
    await expect(message(page).getByRole('button', { name: /^Move back: Aster .*…$/ })).toBeInViewport({ ratio: 1 });
    expect((await message(page).boundingBox())!.height).toBeLessThan(170);
});

test('a second move of the same lead waits for the first one', async ({ page, api }) => {
    const server = new LeadServer(api, some(3));
    const late = held(() => recorded('post-pipeline-entry-stage/success'));
    api.on(MOVE, async (request) => {
        await late.answer();
        return server.move(request);
    });
    await page.goto(TABLE);
    await moveTo(page, 2, 'Active');
    const button = moveButton(page, 2);
    await expect(button).toHaveAttribute('aria-busy', 'true');
    await expect(page.getByRole('menu')).toHaveCount(0);
    await button.focus();
    await page.keyboard.press('Enter');
    // Without waiting until the button takes a press again.
    await button.click({ force: true });
    await expect(page.getByRole('menu')).toHaveCount(0);
    late.release();
    await expect(button).not.toHaveAttribute('aria-busy');
    await expect(page.getByRole('menu')).toHaveCount(0);
    expect(api.sent(MOVE)).toHaveLength(1);
    await moveTo(page, 2, 'Lost');
    await expect(message(page)).toContainText('Lead 2 moved to Lost.');
    expect(bodyOf(api.sent(MOVE)[1])).toEqual({ stage: 'lost', version: 2 });
});

test.describe('two leads moved at once, one of them refused', () => {
    for (const first of ['refused', 'saved'] as const) {
        test(`only that one goes back, and its reason is not lost (${first} first)`, async ({ page, api }) => {
            const server = new LeadServer(api, some(3));
            const one = held(() => recorded('post-login/rate-limited'));
            const two = held(() => recorded('post-pipeline-entry-stage/success'));
            api.on(MOVE, async (request) => {
                if (request.url().includes(leadId(1))) return one.answer();
                await two.answer();
                return server.move(request);
            });
            await page.goto(TABLE);
            await moveTo(page, 1, 'Lost');
            await moveTo(page, 2, 'Lost');
            await expect(summary(page)).toHaveText(/^1 open lead worth ₱100\. 2 lost\./);
            (first === 'refused' ? one : two).release();
            if (first === 'refused') {
                await expect(rowOf(page, 1)).toContainText('Pitched');
                await expect(rowOf(page, 2)).toContainText('Lost');
                await expect(moveButton(page, 2)).toHaveAttribute('aria-busy', 'true');
                await expect(summary(page)).toHaveText(/^2 open leads worth ₱200\. 1 lost\./);
                await expect(message(page)).toContainText('Lead 1 was not moved');
            } else {
                await expect(moveButton(page, 2)).not.toHaveAttribute('aria-busy');
                await expect(rowOf(page, 1)).toContainText('Lost');
                await expect(message(page)).toContainText('Lead 2 moved to Lost.');
            }
            (first === 'refused' ? two : one).release();
            await expect(page.locator('[aria-busy=true]')).toHaveCount(0);
            await expect(rowOf(page, 1)).toContainText('Pitched');
            await expect(rowOf(page, 2)).toContainText('Lost');
            await expect(summary(page)).toHaveText('2 open leads worth ₱200. 1 lost.');
            await expect(message(page).getByRole('alert')).toContainText('Lead 1 was not moved');
            await expect(message(page)).toContainText(/Too many attempts/);
            if (first === 'refused') {
                await expect(message(page)).toContainText('Lead 2 moved to Lost.');
                await expect(message(page).getByRole('button')).toHaveText(['Move Lead 2 back', '']);
            }
            expect(api.sent(MOVE)).toHaveLength(2);
            await expect.poll(() => api.sent(READ).length).toBe(2);
        });
    }
});

test.describe('from the list to a lead and back', () => {
    test('"← Leads" is the way back to the same place, with the focus on the lead', async ({ page, api }) => {
        new LeadServer(api, some(40));
        await page.goto(`${LIST}/${leadId(2)}`);
        await expect(heading(page, 'Lead 2')).toBeVisible();
        await goInApp(page, `${TABLE}&stage=pitched`);
        await page.getByRole('button', { name: 'Show more' }).click();
        await expect(names(page)).toHaveCount(40);
        await page.getByRole('link', { name: 'Lead 33' }).scrollIntoViewIfNeeded();
        const at = () => page.evaluate(() => Math.round(window.scrollY));
        const before = await at();
        const steps = await page.evaluate(() => history.length);
        await page.getByRole('link', { name: 'Lead 33' }).click();
        await expect(heading(page, 'Lead 33')).toBeVisible();
        const back = page.getByRole('main').getByRole('link', { name: 'Leads', exact: true });
        await expect(back).toHaveAttribute('href', `${TABLE}&stage=pitched`);
        await back.click();
        await expect(page).toHaveURL(`${TABLE}&stage=pitched`);
        await expect(names(page)).toHaveCount(40);
        await expect(page.getByRole('link', { name: 'Lead 33' })).toBeFocused();
        await expect(page.getByRole('link', { name: 'Lead 33' })).toBeInViewport({ ratio: 1 });
        await expect.poll(async () => Math.abs((await at()) - before)).toBeLessThanOrEqual(1);
        // The same entry of the history: the page before it is the one from before the list.
        expect(await page.evaluate(() => history.length)).toBe(steps + 1);
        await page.goBack();
        await expect(heading(page, 'Lead 2')).toBeVisible();
        // And Back of the browser does the same.
        await page.goForward();
        await page.getByRole('link', { name: 'Lead 33' }).click();
        await expect(heading(page, 'Lead 33')).toBeVisible();
        await page.goBack();
        await expect(page.getByRole('link', { name: 'Lead 33' })).toBeFocused();
    });

    test('a lead that was opened by its address has a plain link to the list', async ({ page, api }) => {
        new LeadServer(api, some(3));
        await page.goto(`${LIST}/${leadId(2)}`);
        await page.getByRole('main').getByRole('link', { name: 'Leads', exact: true }).click();
        await expect(page).toHaveURL(LIST);
        await expect(heading(page, 'Leads')).toBeFocused();
        await page.goBack();
        await expect(heading(page, 'Lead 2')).toBeVisible();
    });

    test('a move on its page is there at once, in every list', async ({ page, api }) => {
        const server = new LeadServer(api, some(3));
        await page.goto(TABLE);
        await expect(names(page)).toHaveCount(3);
        await goInApp(page, `${TABLE}&stage=pitched`);
        await expect(summary(page)).toHaveText('3 leads match, worth ₱300.');
        await page.getByRole('link', { name: 'Lead 2' }).click();
        await page.getByRole('button', { name: 'Stage: Pitched. Change it' }).click();
        await page.getByRole('menuitemradio', { name: 'Lost' }).click();
        await expect(message(page)).toContainText('Lead 2 moved to Lost.');

        // The lists are read again, but nothing old is shown until then.
        const late = held(() => recorded('get-pipeline/success'));
        api.on(READ, async (request) => {
            await late.answer();
            return server.list(request);
        });
        await page.goBack();
        await expect(names(page)).toHaveText(['Lead 1', 'Lead 3']);
        await expect(summary(page)).toHaveText(/^2 leads match, worth ₱200\./);
        await page.goBack();
        await expect(names(page)).toHaveText(['Lead 1', 'Lead 2', 'Lead 3']);
        await expect(rowOf(page, 2)).toContainText('Lost');
        await expect(summary(page)).toHaveText(/^2 open leads worth ₱200\. 1 lost\./);
        const answered = page.waitForResponse((response) => response.url().endsWith('/pipeline'));
        late.release();
        await answered;
        // The read that follows the change moves no row.
        await page.waitForTimeout(300);
        await expect(names(page)).toHaveText(['Lead 1', 'Lead 2', 'Lead 3']);
    });

    test('changed details are there at once', async ({ page, api }) => {
        new LeadServer(api, some(3));
        await page.goto(TABLE);
        await page.getByRole('link', { name: 'Lead 2' }).click();
        await page.getByRole('button', { name: 'Edit' }).click();
        await page.getByLabel('Brand name').fill('Lead 2 renamed');
        await page.getByLabel('Value').fill('500');
        await page.getByRole('button', { name: 'Save' }).click();
        await expect(heading(page, 'Lead 2 renamed')).toBeVisible();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        api.on(READ, () => null);
        await page.goBack();
        await expect(names(page)).toHaveText(['Lead 1', 'Lead 2 renamed', 'Lead 3']);
        await expect(summary(page)).toHaveText(/^3 open leads worth ₱700\./);
    });

    test('a lead opened while it moves shows the new stage, and the old one if that is refused', async ({
        page,
        api,
    }) => {
        new LeadServer(api, some(3));
        const late = held(() => recorded('post-login/rate-limited'));
        api.on(MOVE, late.answer);
        await page.goto(TABLE);
        await moveTo(page, 2, 'Lost');
        await expect(rowOf(page, 2)).toContainText('Lost');
        await page.getByRole('link', { name: 'Lead 2' }).click();
        const button = page.getByRole('button', { name: /^Stage: / });
        await expect(button).toHaveAccessibleName('Stage: Lost. Change it');
        await expect(button).toHaveAttribute('aria-busy', 'true');
        late.release();
        await expect(message(page)).toContainText('Lead 2 was not moved');
        await expect(button).toHaveAccessibleName('Stage: Pitched. Change it');
    });

    test('a list opened while a lead moves shows the new stage', async ({ page, api }) => {
        const server = new LeadServer(api, some(3));
        const late = held(() => recorded('post-pipeline-entry-stage/success'));
        api.on(MOVE, async (request) => {
            await late.answer();
            return server.move(request);
        });
        await page.goto(TABLE);
        await page.getByRole('link', { name: 'Lead 2' }).click();
        await page.getByRole('button', { name: 'Stage: Pitched. Change it' }).click();
        await page.getByRole('menuitemradio', { name: 'Lost' }).click();
        await expect(page.getByRole('button', { name: 'Stage: Lost. Change it' })).toBeVisible();
        await page.goBack();
        await expect(rowOf(page, 2)).toContainText('Lost');
        await expect(moveButton(page, 2)).toHaveAttribute('aria-busy', 'true');
        late.release();
        await expect(moveButton(page, 2)).not.toHaveAttribute('aria-busy');
        await expect(rowOf(page, 2)).toContainText('Lost');
        await expect(message(page)).toContainText('Lead 2 moved to Lost.');
    });
});

/** Which queries a write reads again: exactly the lead and the lists, each once. */
test.describe('what a write reads again', () => {
    test.beforeEach(async ({ page, api }) => {
        new LeadServer(api, some(3));
        api.on('POST /pipeline', 'post-pipeline/success');
        await page.goto(TABLE);
        await expect(names(page)).toHaveCount(3);
        // The same three leads stand there before and after, so only the answer says that the other list was read.
        const pitched = page.waitForResponse((response) => response.url().includes('stage=pitched'));
        await goInApp(page, `${TABLE}&stage=pitched`);
        await pitched;
        await expect(page.locator('[data-row]:not([inert] *)')).toHaveCount(3);
        await goInApp(page, TABLE);
        await expect(summary(page)).toHaveText('3 open leads worth ₱300.');
    });

    /** Every list once when it is shown again, and nothing for the dialog, which knows from them who may add. */
    async function expectListsRead(page: Page, traffic: () => string[]) {
        const before = traffic().length;
        await goInApp(page, `${TABLE}&sort=brand`);
        await expect.poll(() => traffic().slice(before)).toEqual(['GET ?sort=brand']);
        await goInApp(page, `${TABLE}&stage=pitched`);
        await expect.poll(() => traffic().slice(before)).toEqual(['GET ?sort=brand', 'GET ?stage=pitched']);
        await page.getByRole('main').getByRole('link', { name: 'Add a lead' }).click();
        await expect(page.getByLabel('Brand name')).toBeVisible();
        await page.waitForTimeout(300);
        expect(traffic().slice(before)).toEqual(['GET ?sort=brand', 'GET ?stage=pitched']);
    }

    test('a move from the list', async ({ page, api }) => {
        const from = api.requests.length;
        const traffic = () => trafficOf(api, from);
        await moveTo(page, 2, 'Active');
        await expect(message(page)).toContainText('Lead 2 moved to Active.');
        await expect.poll(traffic).toEqual(['POST 2/stage', 'GET 2', 'GET list']);
        await page.getByRole('link', { name: 'Lead 2' }).click();
        await expect(page.getByRole('button', { name: 'Stage: Active. Change it' })).toBeVisible();
        await page.goBack();
        await expect(names(page)).toHaveCount(3);
        await expectListsRead(page, traffic);
        expect(traffic().slice(0, 3)).toEqual(['POST 2/stage', 'GET 2', 'GET list']);
    });

    for (const [what, sent, change] of [
        [
            'a move',
            'POST 2/stage',
            async (page: Page) => {
                await page.getByRole('button', { name: /^Stage: / }).click();
                await page.getByRole('menuitemradio', { name: 'Active' }).click();
            },
        ],
        [
            'an edit',
            'PATCH 2',
            async (page: Page) => {
                await page.getByRole('button', { name: 'Edit' }).click();
                await page.getByLabel('Value').fill('500');
                await page.getByRole('button', { name: 'Save' }).click();
                await expect(page.getByRole('dialog')).toHaveCount(0);
            },
        ],
        [
            'another next action',
            'PATCH 2',
            async (page: Page) => {
                await page.getByRole('button', { name: 'Change the next action' }).click();
                await page.getByRole('menuitem', { name: 'Tomorrow' }).click();
            },
        ],
    ] as const) {
        test(`${what} on the page of a lead`, async ({ page, api }) => {
            await page.getByRole('link', { name: 'Lead 2' }).click();
            await expect(heading(page, 'Lead 2')).toBeVisible();
            const from = api.requests.length;
            const traffic = () => trafficOf(api, from);
            await change(page);
            await expect(message(page)).toBeVisible();
            await expect.poll(traffic).toEqual([sent, 'GET 2']);
            await page.goBack();
            await expect.poll(traffic).toEqual([sent, 'GET 2', 'GET list']);
            await expectListsRead(page, traffic);
        });
    }

    test('a new lead', async ({ page, api }) => {
        const NEW_LEAD = '00000000-0000-4000-8000-000000000002';
        api.on(`GET /pipeline/${NEW_LEAD}`, 'get-pipeline-entry/success');
        await page.getByRole('main').getByRole('link', { name: 'Add a lead' }).click();
        await page.getByLabel('Brand name').fill('Dune Studio');
        const from = api.requests.length;
        const traffic = () => trafficOf(api, from);
        await page.getByLabel('Brand name').press('Enter');
        await expect(page).toHaveURL(new RegExp(`${NEW_LEAD}$`));
        // The list stands behind the dialog, so it is read at once. If the page of the lead comes before the answer,
        // that read ends, and the list is read when it is shown again.
        const others = () => traffic().filter((request) => request !== 'GET list');
        await expect.poll(others).toEqual(['POST list', 'GET 2']);
        await goInApp(page, TABLE);
        await expect(names(page).first()).toBeVisible();
        await page.waitForTimeout(300);
        expect(others()).toHaveLength(2);
        expect([1, 2]).toContain(traffic().length - 2);
        await expectListsRead(page, traffic);
    });
});
