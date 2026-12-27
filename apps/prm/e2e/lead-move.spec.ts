import type { Page } from '@playwright/test';
import type { Lead } from '../src/features/leads/api/schemas';
import { lead, leadId } from '../test/support/lead-lists';
import { recorded, WORKSPACE } from '../test/support/recorded';
import { Account, OTHER } from './support/account';
import { expect, held, test } from './support/api';
import { bodyOf, goInApp, sessionAs } from './support/lead';
import { LeadServer, moveButton, moveTo, rowOf, trafficOf } from './support/leads';
import { expectSound, heading } from './support/page';

const LIST = `/w/${WORKSPACE}/leads`;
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

/** The window gets the focus again when the rows are older than 30 seconds, so they are read again. */
async function refresh(page: Page) {
    await page.clock.setFixedTime(new Date(NOW.getTime() + 60_000));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));
}

test.beforeEach(({ page }) => page.clock.setFixedTime(NOW));

test('a row shows the new stage at once, and the numbers with it', async ({ page, api }) => {
    const server = new LeadServer(api, some(3));
    const late = held(() => recorded('post-pipeline-entry-stage/success'));
    api.on(MOVE, async (request) => {
        await late.answer();
        return server.move(request);
    });
    await page.goto(LIST);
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
    await page.getByRole('button', { name: 'Move back' }).click();
    await expect(rowOf(page, 2)).toContainText('Pitched');
    await expect(message(page)).toContainText('Lead 2 moved to Pitched.');
    await expect(summary(page)).toHaveText('3 open leads worth ₱300.');
    expect(bodyOf(api.sent(MOVE)[1])).toEqual({ stage: 'pitched', version: 2 });
});

test('a viewer gets no menu', async ({ page, api }) => {
    new LeadServer(api, some(2)).canWrite = false;
    await page.goto(LIST);
    await expect(names(page)).toHaveCount(2);
    await expect(page.getByRole('button', { name: /^Move/ })).toHaveCount(0);
});

test.describe('a move that Laravel refuses', () => {
    for (const [how, answer, reason] of [
        ['a rate limit', 'post-login/rate-limited', /Too many attempts\. Try again in \d+ seconds?\./],
        ['a wrong value', 'post-pipeline-entry-stage/validation-failed', 'The version field must be at least 1.'],
        ['an old page', 'post-pipeline-entry-stage/csrf-expired', 'Your session was refreshed. Please try again.'],
    ] as const) {
        test(`is taken back and explained: ${how}`, async ({ page, api }) => {
            new LeadServer(api, some(3));
            const late = held(() => recorded(answer));
            api.on(MOVE, late.answer);
            await page.goto(LIST);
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
        });
    }

    test('offline, nothing is sent and the row goes back', async ({ page, api, context }) => {
        new LeadServer(api, some(3));
        await page.goto(LIST);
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
    });

    test('because someone was faster: shows the lead as it is now, and the person decides', async ({ page, api }) => {
        const server = new LeadServer(api, some(3));
        await page.goto(LIST);
        await expect(names(page)).toHaveCount(3);
        server.change(leadId(2), { stage: 'lost', value_minor: '99900', version: 7 });
        await moveTo(page, 2, 'Active');
        await expect(message(page).getByRole('alert')).toContainText('Lead 2 was not moved');
        await expect(message(page)).toContainText('Someone else changed it first. Its stage is now Lost.');
        await expect(rowOf(page, 2)).toContainText('Lost');
        await expect(rowOf(page, 2)).toContainText('₱999');
        await expect(summary(page)).toHaveText('2 open leads worth ₱200. 1 lost.');
        expect(api.sent(MOVE)).toHaveLength(1);
        await page.getByRole('button', { name: 'Move to Active' }).click();
        await expect(message(page)).toContainText('Lead 2 moved to Active.');
        await expect(rowOf(page, 2)).toContainText('Active');
        await expect(summary(page)).toHaveText('3 open leads worth ₱1,199.');
        expect(bodyOf(api.sent(MOVE)[1])).toEqual({ stage: 'active', version: 7 });
    });

    test('because the lead is gone: the row leaves and the focus goes on', async ({ page, api }) => {
        const server = new LeadServer(api, some(3));
        await page.goto(LIST);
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
        await page.goto(LIST);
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
        await page.goto(LIST);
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
            await page.goto(LIST);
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
        });
    }

    test('a saved move stays in the row although the lead cannot be loaded again', async ({ page, api }) => {
        new LeadServer(api, some(3));
        await page.goto(LIST);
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
    await page.goto(LIST);
    await moveTo(page, 2, 'Lost');
    await expect(rowOf(page, 2)).toContainText('Lost');
    await goInApp(page, `/w/${OTHER}/leads`);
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
        await page.goto(`${LIST}?stage=pitched`);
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
        await page.getByRole('button', { name: 'Move back' }).click();
        await expect(names(page)).toHaveText(['Lead 2', 'Lead 1', 'Lead 3']);
        await expect(message(page)).toContainText('Lead 2 moved to Pitched.');
        await expect(message(page)).not.toContainText('no longer shown');
    });

    test('the only row leaves the title with the focus, and comes back when it is refused', async ({ page, api }) => {
        new LeadServer(api, some(1));
        const late = held(() => recorded('post-login/rate-limited'));
        api.on(MOVE, late.answer);
        await page.goto(`${LIST}?stage=pitched`);
        await moveTo(page, 1, 'Active');
        await expect(page.getByRole('heading', { name: 'No lead is in this stage' })).toBeVisible();
        await expect(heading(page, 'Leads')).toBeFocused();
        late.release();
        await expect(message(page)).toContainText('Lead 1 was not moved');
        await expect(names(page)).toHaveText(['Lead 1']);
        await expect(rowOf(page, 1)).toContainText('Pitched');
        await expect(summary(page)).toHaveText('1 lead matches, worth ₱100.');
    });
});

test.describe('in the order of the last activity', () => {
    for (const [direction, before, after] of [
        ['desc', ['Lead 1', 'Lead 2', 'Lead 3'], ['Lead 2', 'Lead 1', 'Lead 3']],
        ['asc', ['Lead 3', 'Lead 2', 'Lead 1'], ['Lead 3', 'Lead 1', 'Lead 2']],
    ] as const) {
        test(`the row keeps its place until Laravel gives a new one (${direction})`, async ({ page, api }) => {
            const server = new LeadServer(api, some(3));
            await page.goto(`${LIST}${direction === 'asc' ? '?direction=asc' : ''}`);
            await expect(names(page)).toHaveText([...before]);
            const late = held(() => recorded('get-pipeline/success'));
            api.on(READ, async (request) => {
                await late.answer();
                return server.list(request);
            });
            await moveTo(page, 2, 'Active');
            await expect(message(page)).toContainText('Lead 2 moved to Active.');
            await expect(names(page)).toHaveText([...before]);
            await expect(rowOf(page, 2)).toContainText('Active');
            late.release();
            await expect(names(page)).toHaveText([...after]);
            await expect(moveButton(page, 2)).toBeFocused();
        });
    }
});

test.describe('while the list is being read', () => {
    test('a page asked for with "Show more" still comes, with the move in it', async ({ page, api }) => {
        const server = new LeadServer(api, some(27));
        await page.goto(LIST);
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
        await page.goto(LIST);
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
        await page.goto(LIST);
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
        await page.goto(LIST);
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
        await page.evaluate(
            (row) => {
                const seen: string[] = [];
                Object.assign(window, { seen });
                new MutationObserver(() => seen.push(document.querySelector(row)?.textContent ?? '')).observe(
                    document.body,
                    { subtree: true, childList: true, characterData: true },
                );
            },
            `[data-row="${leadId(2)}"]`,
        );
        late.release();
        await expect(names(page)).toHaveText(['Lead 2', 'Lead 1', 'Lead 3']);
        const seen = await page.evaluate(() => (window as unknown as { seen: string[] }).seen);
        expect(seen.filter((text) => !text.includes('Lost'))).toEqual([]);
        await expect(summary(page)).toHaveText('2 open leads worth ₱200. 1 lost.');
    });

    test('an open menu stays, shows the new stage and sends the new version', async ({ page, api }) => {
        // The row goes to the top and its menu follows and takes the new room. WebKit on a phone then says that it
        // measures the menu once more in the next frame, which harms nothing.
        api.expectedErrors = /^ResizeObserver loop completed with undelivered notifications\.$/;
        const server = new LeadServer(api, some(3));
        await page.goto(LIST);
        await moveButton(page, 2).click();
        await expect(page.getByRole('menuitemradio', { name: 'Pitched' })).toBeChecked();
        server.change(leadId(2), { stage: 'onboarded', version: 5 });
        await refresh(page);
        await expect(page.getByRole('menuitemradio', { name: 'Onboarded' })).toBeChecked();
        await page.getByRole('menuitemradio', { name: 'Active' }).click();
        await expect(message(page)).toContainText('Lead 2 moved to Active.');
        expect(bodyOf(api.sent(MOVE)[0])).toEqual({ stage: 'active', version: 5 });
    });

    test('a menu whose lead leaves gives the focus to the next row', async ({ page, api }) => {
        const server = new LeadServer(api, some(3));
        await page.goto(LIST);
        await moveButton(page, 2).click();
        await expect(page.getByRole('menu')).toBeVisible();
        server.leads = server.leads.filter(({ id }) => id !== leadId(2));
        await refresh(page);
        await expect(names(page)).toHaveText(['Lead 1', 'Lead 3']);
        await expect(page.getByRole('menu')).toHaveCount(0);
        await expect(page.getByRole('link', { name: 'Lead 3' })).toBeFocused();
        expect(api.sent(MOVE)).toHaveLength(0);
    });
});

test('a second move of the same lead waits for the first one', async ({ page, api }) => {
    const server = new LeadServer(api, some(3));
    const late = held(() => recorded('post-pipeline-entry-stage/success'));
    api.on(MOVE, async (request) => {
        await late.answer();
        return server.move(request);
    });
    await page.goto(LIST);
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
            await page.goto(LIST);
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
            if (first === 'refused') await expect(message(page)).toContainText('Lead 2 moved to Lost.');
            expect(api.sent(MOVE)).toHaveLength(2);
            await expect.poll(() => api.sent(READ).length).toBe(2);
        });
    }
});

test.describe('from the list to a lead and back', () => {
    test('a move on its page is there at once, in every list', async ({ page, api }) => {
        const server = new LeadServer(api, some(3));
        await page.goto(LIST);
        await expect(names(page)).toHaveCount(3);
        await goInApp(page, `${LIST}?stage=pitched`);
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
        late.release();
        await expect(names(page)).toHaveText(['Lead 2', 'Lead 1', 'Lead 3']);
    });

    test('changed details are there at once', async ({ page, api }) => {
        new LeadServer(api, some(3));
        await page.goto(LIST);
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
        await page.goto(LIST);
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
        await page.goto(LIST);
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
        // The add page asks who may add. No write touches that answer.
        await page.goto(`${LIST}/new`);
        await expect(page.getByLabel('Brand name')).toBeVisible();
        await goInApp(page, `${LIST}?stage=pitched`);
        await expect(names(page)).toHaveCount(3);
        await goInApp(page, LIST);
        await expect(summary(page)).toHaveText('3 open leads worth ₱300.');
    });

    /** Every list once when it is shown again, and nothing for the page that asks who may add. */
    async function expectListsRead(page: Page, traffic: () => string[]) {
        const before = traffic().length;
        await goInApp(page, `${LIST}?sort=brand`);
        await expect.poll(() => traffic().slice(before)).toEqual(['GET ?sort=brand']);
        await goInApp(page, `${LIST}?stage=pitched`);
        await expect.poll(() => traffic().slice(before)).toEqual(['GET ?sort=brand', 'GET ?stage=pitched']);
        await goInApp(page, `${LIST}/new`);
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
        await goInApp(page, `${LIST}/new`);
        await page.getByLabel('Brand name').fill('Dune Studio');
        const from = api.requests.length;
        const traffic = () => trafficOf(api, from);
        await page.getByLabel('Brand name').press('Enter');
        await expect(page).toHaveURL(new RegExp(`${NEW_LEAD}$`));
        await expect.poll(traffic).toEqual(['POST list', 'GET 2']);
        await goInApp(page, LIST);
        await expect.poll(traffic).toEqual(['POST list', 'GET 2', 'GET list']);
        await expectListsRead(page, traffic);
    });
});
