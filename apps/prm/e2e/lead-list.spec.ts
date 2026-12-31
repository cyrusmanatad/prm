import type { Page, Request } from '@playwright/test';
import type { Lead, LeadList } from '../src/features/leads/api/schemas';
import { changed, lead, leadId } from '../test/support/lead-lists';
import { recorded, WORKSPACE } from '../test/support/recorded';
import { expect, test, type FakeApi } from './support/api';
import { expectAccessible, goInApp } from './support/lead';
import { expectNoSidewaysScroll } from './support/page';

const LIST = `/w/${WORKSPACE}/leads`;
const TABLE = `${LIST}?view=table`;
const NOW = new Date('2026-01-10T12:00:00Z');

const asked = (request: Request) => Object.fromEntries(new URL(request.url()).searchParams);
const questions = (api: FakeApi) => api.sent('GET /pipeline').map(asked);
const answer = (entries: Lead[], changes: Partial<LeadList> = {}) =>
    changed('get-pipeline/first-page', () => ({ entries, nextCursor: null, ...changes }));
const counts = (count: number) => ({ counts: [{ stage: 'lead' as const, count }], totals: [] });
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => lead(from + index));
const names = (page: Page) => page.locator('[data-row] a');
const isPhone = (page: Page) => page.viewportSize()!.width < 768;

/** Answers a search with one lead of that name. */
const echo = (request: Request) => {
    const { q = '', due, stage = '' } = asked(request);
    return answer([lead(1, { brand_name: q ? `Result for ${q}` : 'Everything' })], {
        ...counts(1),
        filters: { q, due: due === '1', stage: stage as LeadList['filters']['stage'] },
    });
};

/** Holds answers back until it is opened. */
function gate() {
    let open = () => {};
    const opened = new Promise<void>((resolve) => (open = resolve));
    return { open, opened };
}

/** The window gets the focus again when the rows are older than 30 seconds, so they are read again. */
async function refresh(page: Page, minutes = 1) {
    await page.clock.setFixedTime(new Date(NOW.getTime() + minutes * 60_000));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));
}

/** Types and does the next step at once, inside the pause of the search. */
const typeAnd = (page: Page, text: string, next: string) =>
    page.evaluate(
        ([text, next]) => {
            const field = document.querySelector<HTMLInputElement>('input[type=search]')!;
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, text);
            field.dispatchEvent(new Event('input', { bubbles: true }));
            if (next === 'back') return history.back();
            const button = [...document.querySelectorAll('button')].find(
                ({ textContent }) => textContent.trim() === next,
            );
            if (!button) throw new Error(`No button "${next}"`);
            button.click();
        },
        [text, next] as const,
    );
const status = (page: Page, text: string) => page.getByRole('status').filter({ hasText: text });

test.beforeEach(({ page }) => page.clock.setFixedTime(NOW));

test('shows each lead with its facts, and links to its page', async ({ page, api }) => {
    api.on('GET /pipeline', 'get-pipeline/success');
    await page.goto(TABLE);
    await expect(page.getByText('2 open leads worth ₱25,000 and US$9,999,999,999,999,999.99. 1 lost.')).toBeVisible();

    const row = page.getByRole('row').filter({ hasText: 'Aster Coffee' });
    for (const text of ['Ana Cruz', 'Negotiating', '₱25,000', 'Sun 1 Feb', 'Today'])
        await expect(row).toContainText(text);
    const other = page.getByRole('row').filter({ hasText: 'Cedar Books' });
    for (const text of ['No value', 'No next action', 'Mon 5 Jan']) await expect(other).toContainText(text);
    await expect(page.getByRole('link', { name: 'Add a lead' })).toHaveAttribute('href', `${LIST}/new`);
    await expect(page.getByRole('note')).toHaveCount(0);
    await expectAccessible(page);

    // The whole row leads there, not only its name.
    api.on('GET /pipeline/*', 'get-pipeline-entry/success');
    const box = (await row.boundingBox())!;
    await page.mouse.click(box.x + box.width - 12, box.y + box.height / 2);
    await expect(page).toHaveURL(`${LIST}/00000000-0000-4000-8000-000000000002`);
});

test('a next action in the past is said to be late', async ({ page, api }) => {
    api.on('GET /pipeline', () => answer([lead(1, { next_action_due: '2026-01-08T09:00:00+00:00' })], counts(1)));
    await page.goto(TABLE);
    await expect(page.getByText('2 days late')).toBeVisible();
});

test('a Professional reads of clients', async ({ page, api }) => {
    api.on('GET /session/context', (request) => {
        const context = recorded('get-session-context/success', request.headers()['x-workspace-id']);
        const text = JSON.stringify(context.body).replaceAll('"partner"', '"professional"');
        return { ...context, body: JSON.parse(text) as unknown };
    });
    api.on('GET /pipeline', 'get-pipeline/empty');
    await page.goto(TABLE);
    await expect(page.getByRole('heading', { name: 'Clients', level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'No clients yet' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Add your first client' })).toBeVisible();
    await expect(page.locator('body')).not.toContainText(/lead/i);
});

test('someone who may only read sees no way to add', async ({ page, api }) => {
    api.on('GET /pipeline', 'get-pipeline/read-only');
    await page.goto(TABLE);
    await expect(names(page)).toHaveCount(3);
    await expect(page.getByRole('link', { name: /add/i })).toHaveCount(0);
    await expect(page.getByRole('note')).toContainText('You are a viewer here.');

    api.on('GET /pipeline', () => changed('get-pipeline/empty', () => ({ canWrite: false })));
    await page.reload();
    await expect(page.getByRole('heading', { name: 'No leads yet' })).toBeVisible();
    await expect(page.getByRole('link', { name: /add/i })).toHaveCount(0);
});

test.describe('filters and order', () => {
    const ELSEWHERE = `${LIST}/00000000-0000-4000-8000-000000000001`;

    test('live in the address, survive a reload, and Back leaves the list', async ({ page, api }) => {
        api.on('GET /pipeline', echo);
        api.on('GET /pipeline/*', 'get-pipeline-entry/success');
        await page.goto(ELSEWHERE);
        await expect(page.getByRole('heading', { level: 1, name: 'Aster Coffee' })).toBeVisible();
        await page.goto(TABLE);
        await page.getByRole('button', { name: 'Next action due' }).click();
        await expect(page).toHaveURL(`${TABLE}&due=true`);
        await page.getByRole('combobox', { name: 'Order' }).click();
        await page.getByRole('option', { name: 'Name, Z to A' }).click();
        await expect(page).toHaveURL(`${TABLE}&due=true&sort=brand&direction=desc`);
        await expect.poll(() => questions(api).at(-1)).toEqual({ due: '1', sort: 'brand', direction: 'desc' });

        await page.reload();
        await expect(page.getByRole('button', { name: 'Next action due' })).toHaveAttribute('aria-pressed', 'true');
        await expect(page.getByRole('combobox', { name: 'Order' })).toHaveText('Name, Z to A');
        expect(questions(api).at(-1)).toEqual({ due: '1', sort: 'brand', direction: 'desc' });

        // They are no steps of their own: Back leaves the list.
        await page.getByRole('button', { name: 'Clear', exact: true }).click();
        await page.goBack();
        await expect(page).toHaveURL(ELSEWHERE);
        await page.goForward();
        await expect(page).toHaveURL(`${TABLE}&sort=brand&direction=desc`);
    });

    test('a shared link with wrong values still opens the list', async ({ page, api }) => {
        api.on('GET /pipeline', echo);
        await page.goto(`${TABLE}&stage=unknown&q=aster&sort=value`);
        await expect(page.getByRole('searchbox')).toHaveValue('aster');
        await expect(names(page)).toHaveText(['Result for aster']);
        expect(questions(api)).toEqual([{ q: 'aster' }]);
    });

    test('a stage is chosen with its number', async ({ page, api }) => {
        api.on('GET /pipeline', 'get-pipeline/success');
        await page.goto(TABLE);
        await expect(names(page)).toHaveCount(3);
        if (isPhone(page)) {
            await page.getByRole('combobox', { name: 'Stage' }).click();
            await expect(page.getByRole('option', { name: 'All stages (3)' })).toBeVisible();
            await expect(page.getByRole('option', { name: 'Active (0)' })).toBeVisible();
            await page.getByRole('option', { name: 'Pitched (1)' }).click();
        } else {
            const stages = page.getByRole('group', { name: 'Stage' });
            await expect(stages.getByRole('button', { name: 'All 3' })).toHaveAttribute('aria-pressed', 'true');
            await stages.getByRole('button', { name: 'Pitched 1' }).click();
        }
        await expect(page).toHaveURL(`${TABLE}&stage=pitched`);
        await expect.poll(() => questions(api).at(-1)).toEqual({ stage: 'pitched' });
    });

    test('the titles of the columns order the list and keep the focus', async ({ page, api }) => {
        // A stacked list has no titles.
        await page.setViewportSize({ width: 1440, height: 900 });
        api.on('GET /pipeline', echo);
        await page.goto(TABLE);
        const title = page.getByRole('columnheader', { name: 'Name' });
        await title.getByRole('button').focus();
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(`${TABLE}&sort=brand`);
        await expect(title).toHaveAttribute('aria-sort', 'ascending');
        await expect(title.getByRole('button')).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(`${TABLE}&sort=brand&direction=desc`);
        await expect(title).toHaveAttribute('aria-sort', 'descending');
    });

    test('no result offers a way back that keeps the order', async ({ page, api }) => {
        api.on('GET /pipeline', (request) =>
            asked(request).q
                ? changed('get-pipeline/empty', () => ({ filters: { q: 'zzz', stage: '', due: false } }))
                : answer(range(1, 2), counts(2)),
        );
        await page.goto(`${TABLE}&q=zzz&sort=brand`);
        await expect(page.getByRole('heading', { name: 'No lead matches' })).toBeVisible();
        await expectNoSidewaysScroll(page);
        await expectAccessible(page);
        await page.getByRole('button', { name: 'Show all leads' }).click();
        await expect(names(page)).toHaveCount(2);
        await expect(page).toHaveURL(`${TABLE}&sort=brand`);
        await expect(page.getByRole('searchbox')).toHaveValue('');
        await expect(page.getByRole('heading', { name: 'Leads', level: 1 })).toBeFocused();
    });
});

test.describe('the search', () => {
    test('is no step in the history and asks once for what was typed', async ({ page, api }) => {
        api.on('GET /pipeline', echo);
        await page.goto(TABLE);
        await expect(names(page)).toHaveText(['Everything']);
        const before = await page.evaluate(() => history.length);
        const field = page.getByRole('searchbox', { name: 'Search leads by name' });
        await field.pressSequentially('aster ', { delay: 20 });
        await expect(names(page)).toHaveText(['Result for aster']);
        await field.pressSequentially('coffee', { delay: 20 });
        await expect(names(page)).toHaveText(['Result for aster coffee']);
        await expect(field).toHaveValue('aster coffee');
        await expect(field).toBeFocused();
        expect(questions(api)).toEqual([{}, { q: 'aster' }, { q: 'aster coffee' }]);
        expect(await page.evaluate(() => history.length)).toBe(before);
    });

    test('never shows the answer for an older text', async ({ page, api }) => {
        let release = () => {};
        const held = new Promise<void>((resolve) => (release = resolve));
        api.on('GET /pipeline', async (request) => {
            if (asked(request).q === 'as') await held;
            return echo(request);
        });
        await page.goto(TABLE);
        await expect(names(page)).toHaveText(['Everything']);
        const field = page.getByRole('searchbox');
        await field.fill('as');
        await expect.poll(() => questions(api).length).toBe(2);
        // The rows from before the search make room while it runs.
        await expect(names(page)).toHaveCount(0);
        await expect(field).toBeFocused();
        await field.fill('aster');
        await expect(names(page)).toHaveText(['Result for aster']);
        release();
        // Time for the late answer to do harm.
        await page.waitForTimeout(300);
        await expect(names(page)).toHaveText(['Result for aster']);
        await expect(field).toHaveValue('aster');
    });
});

test.describe('a search that still waits', () => {
    for (const [how, next, search] of [
        ['Back', 'back', ''],
        ['Clear', 'Clear', ''],
        ['another filter', 'Lost0', '&due=true&stage=lost'],
    ] as const) {
        test(`is cancelled by ${how}`, async ({ page, api }) => {
            // The stages are buttons only where there is room.
            await page.setViewportSize({ width: 1440, height: 900 });
            api.on('GET /pipeline', echo);
            await page.goto(TABLE);
            await expect(names(page)).toHaveText(['Everything']);
            // A step of its own, unlike a press on the filter.
            await goInApp(page, `${TABLE}&due=true`);
            await expect(page.getByRole('button', { name: 'Next action due' })).toHaveAttribute('aria-pressed', 'true');
            // The buttons have their counts again.
            await expect(page.getByRole('button', { name: /^Lost\s*0$/ })).toBeVisible();
            await typeAnd(page, 'aster', next);
            await expect(page).toHaveURL(TABLE + search);
            await expect(page.getByRole('searchbox')).toHaveValue('');
            // Longer than the pause.
            await page.waitForTimeout(500);
            await expect(page).toHaveURL(TABLE + search);
            expect(questions(api).filter(({ q }) => q)).toEqual([]);
        });
    }

    test('is cancelled by "Show all leads"', async ({ page, api }) => {
        api.on('GET /pipeline', (request) =>
            asked(request).stage ? changed('get-pipeline/empty', () => ({})) : echo(request),
        );
        await page.goto(`${TABLE}&stage=lost`);
        await expect(page.getByRole('heading', { name: 'No lead is in this stage' })).toBeVisible();
        await typeAnd(page, 'aster', 'Show all leads');
        await expect(names(page)).toHaveText(['Everything']);
        await page.waitForTimeout(500);
        await expect(page).toHaveURL(TABLE);
        await expect(page.getByRole('searchbox')).toHaveValue('');
    });
});

test('rows that fade keep their dates', async ({ page, api }) => {
    const { opened, open } = gate();
    api.on('GET /pipeline', async (request) => {
        if (asked(request).due) await opened;
        return echo(request);
    });
    await page.goto(TABLE);
    await expect(page.locator('[data-row]')).toContainText('Today');
    // Rows fade for a moment only, so every state of the page is recorded.
    await page.evaluate(() => {
        const seen: string[] = [];
        Object.assign(window, { seen });
        new MutationObserver(() => {
            const row = document.querySelector('[inert] [data-row]');
            if (row) seen.push(row.textContent);
        }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
    });
    await page.getByRole('button', { name: 'Next action due' }).click();
    await expect(names(page)).toHaveCount(0);
    const seen = await page.evaluate(() => (window as unknown as { seen: string[] }).seen);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.filter((text) => !text.includes('Today'))).toEqual([]);
    open();
});

test.describe('paging', () => {
    const cursor = 'opaque.cursor-1';
    const more = (page: Page) => page.getByRole('button', { name: 'Show more' });

    test('adds the next page, shows a repeated lead once and moves the focus to the first new one', async ({
        page,
        api,
    }) => {
        api.on('GET /pipeline', (request) =>
            asked(request).cursor
                ? answer([lead(24, { version: 2, brand_name: 'Lead 24 renamed' }), ...range(26, 27)], counts(27))
                : answer(range(1, 25), { nextCursor: cursor, ...counts(27) }),
        );
        await page.goto(TABLE);
        await expect(page.getByText('25 of 27')).toBeVisible();
        await more(page).focus();
        await page.keyboard.press('Enter');
        await expect(names(page)).toHaveCount(27);
        await expect(page.getByRole('link', { name: /^Lead 24/ })).toHaveText(['Lead 24 renamed']);
        await expect(page.getByRole('link', { name: 'Lead 26' })).toBeFocused();
        await expect(more(page)).toHaveCount(0);
        expect(questions(api)).toEqual([{}, { cursor }]);
    });

    test('starts again from the first page when the cursor is refused, and goes on from the same place', async ({
        page,
        api,
    }) => {
        // The last lead of the first page is removed after that page was read.
        let removed = false;
        api.on('GET /pipeline', (request) => {
            const { cursor: at } = asked(request);
            if (at === cursor) return recorded('get-pipeline/cursor-not-found');
            if (at) return answer(range(27, 30), counts(29));
            return removed
                ? answer([...range(1, 24), lead(26)], { nextCursor: 'opaque.cursor-2', ...counts(29) })
                : answer(range(1, 25), { nextCursor: cursor, ...counts(30) });
        });
        await page.goto(TABLE);
        await expect(names(page)).toHaveCount(25);
        removed = true;
        await more(page).click();
        await expect(names(page)).toHaveCount(29);
        await expect(page.getByRole('link', { name: 'Lead 25' })).toHaveCount(0);
        // Not shown before, although the page was read again.
        await expect(page.getByRole('link', { name: 'Lead 26' })).toBeFocused();
        await expect(page.getByRole('alert')).toHaveCount(0);
        expect(questions(api)).toEqual([{}, { cursor }, {}, { cursor: 'opaque.cursor-2' }]);
    });

    test('focuses the lead that a refused cursor brings, also when it is the last one', async ({ page, api }) => {
        let removed = false;
        api.on('GET /pipeline', (request) => {
            if (asked(request).cursor) return recorded('get-pipeline/cursor-not-found');
            return removed
                ? answer([...range(1, 24), lead(26)], counts(25))
                : answer(range(1, 25), { nextCursor: cursor, ...counts(26) });
        });
        await page.goto(TABLE);
        await expect(names(page)).toHaveCount(25);
        removed = true;
        await more(page).focus();
        await page.keyboard.press('Enter');
        await expect(page.getByRole('link', { name: 'Lead 26' })).toBeFocused();
        await expect(more(page)).toHaveCount(0);
    });

    test('says that all are shown when the last page only repeats leads', async ({ page, api }) => {
        api.on('GET /pipeline', (request) =>
            asked(request).cursor
                ? answer([lead(24)], counts(25))
                : answer(range(1, 25), { nextCursor: cursor, ...counts(25) }),
        );
        await page.goto(TABLE);
        await more(page).focus();
        await page.keyboard.press('Enter');
        await expect(more(page)).toHaveCount(0);
        await expect(names(page).last()).toBeFocused();
        await expect(status(page, 'All leads are shown.')).toHaveCount(1);
    });

    test('pressed during an update that finds no further page, stays at the end', async ({ page, api }) => {
        const { opened, open } = gate();
        let updating = false;
        api.on('GET /pipeline', async () => {
            if (!updating) return answer(range(1, 25), { nextCursor: cursor, ...counts(26) });
            await opened;
            return answer(range(1, 25), counts(25));
        });
        await page.goto(TABLE);
        await expect(names(page)).toHaveCount(25);
        updating = true;
        await refresh(page);
        await expect(page.getByText('Updating…')).toBeVisible();
        await more(page).focus();
        await page.keyboard.press('Enter');
        open();
        await expect(more(page)).toHaveCount(0);
        await expect(names(page).last()).toBeFocused();
        await expect(status(page, 'All leads are shown.')).toHaveCount(1);
        expect(questions(api)).toEqual([{}, {}]);
    });

    test('leaves the focus where the person moved it', async ({ page, api }) => {
        const { opened, open } = gate();
        api.on('GET /pipeline', async (request) => {
            if (!asked(request).cursor) return answer(range(1, 25), { nextCursor: cursor, ...counts(26) });
            await opened;
            return answer([lead(26)], counts(26));
        });
        await page.goto(TABLE);
        await more(page).click();
        await page.getByRole('searchbox').focus();
        open();
        await expect(names(page)).toHaveCount(26);
        await expect(page.getByRole('searchbox')).toBeFocused();
    });

    test('a filter chosen while more is loading gives only its own rows', async ({ page, api }) => {
        const { opened, open } = gate();
        api.on('GET /pipeline', async (request) => {
            const { cursor: at, due } = asked(request);
            if (at) await opened;
            if (at) return answer([lead(26)], counts(26));
            return due ? echo(request) : answer(range(1, 25), { nextCursor: cursor, ...counts(26) });
        });
        await page.goto(TABLE);
        await more(page).click();
        await expect.poll(() => questions(api).length).toBe(2);
        const due = page.getByRole('button', { name: 'Next action due' });
        await due.focus();
        await page.keyboard.press('Enter');
        await expect(names(page)).toHaveText(['Everything']);
        open();
        await page.waitForTimeout(300);
        await expect(names(page)).toHaveText(['Everything']);
        await expect(due).toBeFocused();
        expect(questions(api)).toEqual([{}, { cursor }, { due: '1' }]);
    });

    test('an update after a failed page is not called a failure', async ({ page, api }) => {
        let updating = false;
        api.on('GET /pipeline', (request) => {
            if (asked(request).cursor) return problem('server_error', 500);
            return updating ? null : answer(range(1, 25), { nextCursor: cursor, ...counts(26) });
        });
        await page.goto(TABLE);
        await more(page).click();
        await expect(page.getByRole('alert')).toContainText('More leads did not load');
        updating = true;
        await refresh(page);
        await expect(page.getByText('Updating…')).toBeVisible();
        await expect(page.getByText('The list could not be updated')).toHaveCount(0);
    });

    test('a cursor that stays refused ends in a plain message, not in a circle', async ({ page, api }) => {
        api.on('GET /pipeline', (request) =>
            asked(request).cursor
                ? recorded('get-pipeline/cursor-not-found')
                : answer(range(1, 25), { nextCursor: cursor, ...counts(30) }),
        );
        await page.goto(TABLE);
        await more(page).click();
        await expect(page.getByRole('alert')).toContainText('More leads did not load');
        await expect(page.getByRole('alert')).toContainText('The list changed in the meantime. Try again.');
        await expect(names(page)).toHaveCount(25);
        expect(questions(api)).toHaveLength(4);
    });

    test('a page that fails keeps the others and can be tried again', async ({ page, api }) => {
        let works = false;
        api.on('GET /pipeline', (request) => {
            if (!asked(request).cursor) return answer(range(1, 25), { nextCursor: cursor, ...counts(26) });
            return works ? answer([lead(26)], counts(26)) : problem('server_error', 500);
        });
        await page.goto(TABLE);
        await more(page).click();
        await expect(page.getByRole('alert')).toContainText('More leads did not load');
        await expect(names(page)).toHaveCount(25);
        works = true;
        await page.getByRole('button', { name: 'Try again' }).click();
        await expect(names(page)).toHaveCount(26);
        await expect(page.getByRole('alert')).toHaveCount(0);
    });

    test('Back from a lead shows the loaded pages at the same place', async ({ page, api }) => {
        api.on('GET /pipeline', (request) =>
            asked(request).cursor
                ? answer(range(26, 50), counts(50))
                : answer(range(1, 25), { nextCursor: cursor, ...counts(50) }),
        );
        api.on('GET /pipeline/*', 'get-pipeline-entry/success');
        await page.goto(TABLE);
        await more(page).click();
        await expect(names(page)).toHaveCount(50);
        await page.getByRole('link', { name: 'Lead 45' }).click();
        await expect(page).toHaveURL(`${LIST}/${leadId(45)}`);
        await page.goBack();
        await expect(names(page)).toHaveCount(50);
        await expect(page.getByRole('link', { name: 'Lead 45' })).toBeInViewport();
        expect(questions(api)).toHaveLength(2);
    });
});

const problem = (code: string, status: number, headers: Record<string, string> = {}) => {
    const refused = recorded('get-pipeline/cursor-not-found');
    return { status, headers: { ...refused.headers, ...headers }, body: { code, message: '' } };
};

test.describe('when there is nothing to show', () => {
    test('an empty workspace invites to add the first lead', async ({ page, api }) => {
        api.on('GET /pipeline', 'get-pipeline/empty');
        await page.goto(TABLE);
        await expect(page.getByRole('heading', { name: 'No leads yet' })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Add your first lead' })).toHaveAttribute('href', `${LIST}/new`);
        await expect(page.getByRole('searchbox')).toHaveCount(0);
        await expectAccessible(page);
        for (const width of [1024, 390]) {
            await page.setViewportSize({ width, height: 800 });
            await expectNoSidewaysScroll(page);
        }
    });

    test('loading is said, and the filters can be used already', async ({ page, api }) => {
        api.on('GET /pipeline', () => null);
        await page.goto(TABLE);
        await expect(page.getByRole('status').filter({ hasText: 'Loading leads' })).toHaveCount(1);
        await expect(page.getByRole('table', { name: 'Leads' })).toHaveAttribute('aria-busy', 'true');
        await expect(page.getByRole('searchbox')).toBeEnabled();
        await expectAccessible(page);
    });

    test('a failure can be tried again and keeps the filters', async ({ page, api }) => {
        api.on('GET /pipeline', () => problem('server_error', 500));
        await page.goto(`${TABLE}&q=aster`);
        await expect(page.getByRole('alert')).toContainText('Leads did not load');
        await expectAccessible(page);
        api.on('GET /pipeline', echo);
        await page.getByRole('button', { name: 'Try again' }).click();
        await expect(names(page)).toHaveText(['Result for aster']);
        await expect(page.getByRole('heading', { name: 'Leads', level: 1 })).toBeFocused();
    });

    test('a rate limit says how long to wait', async ({ page, api }) => {
        api.on('GET /pipeline', () => problem('rate_limited', 429, { 'Retry-After': '30' }));
        await page.goto(TABLE);
        await expect(page.getByRole('alert')).toContainText('Try again in 30 seconds.');
        expect(questions(api)).toHaveLength(1);
    });

    test('offline waits for the connection', async ({ page, api, context }) => {
        api.on('GET /pipeline', echo);
        await page.goto(TABLE);
        await expect(names(page)).toHaveText(['Everything']);
        await context.setOffline(true);
        await page.getByRole('searchbox').fill('aster');
        await expect(page.getByRole('heading', { name: 'You are offline' })).toBeVisible();
        await expect(status(page, 'You are offline. The leads load as soon as you are connected again.')).toHaveCount(
            1,
        );
        await context.setOffline(false);
        await expect(names(page)).toHaveText(['Result for aster']);
    });

    test('offline is said above old rows too', async ({ page, api, context }) => {
        api.on('GET /pipeline', echo);
        await page.goto(TABLE);
        await expect(names(page)).toHaveText(['Everything']);
        await context.setOffline(true);
        await refresh(page);
        await expect(status(page, 'You are offline. This list may be out of date.')).toHaveCount(1);
        await expect(names(page)).toHaveText(['Everything']);
    });
});

test('an update that fails keeps the old rows, and a slow one says so', async ({ page, api }) => {
    let mode: 'first' | 'fails' | 'slow' = 'first';
    api.on('GET /pipeline', (request) =>
        mode === 'first' ? echo(request) : mode === 'fails' ? problem('server_error', 500) : null,
    );
    await page.goto(TABLE);
    await expect(names(page)).toHaveText(['Everything']);
    mode = 'fails';
    await refresh(page);
    await expect(page.getByRole('alert')).toContainText('The list could not be updated');
    await expect(names(page)).toHaveText(['Everything']);
    mode = 'slow';
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByText('Updating…')).toBeVisible();
    await expect(names(page)).toHaveText(['Everything']);
});

test('the end of an announced load is announced once, without filters too', async ({ page, api }) => {
    const { opened, open } = gate();
    let total = 1;
    api.on('GET /pipeline', async (request) => {
        if (asked(request).sort) await opened;
        return answer([lead(1)], counts(total));
    });
    await page.goto(`${TABLE}&direction=asc`);
    await expect(names(page)).toHaveCount(1);
    await page.getByRole('combobox', { name: 'Order' }).click();
    await page.getByRole('option', { name: 'Name, A to Z' }).click();
    await expect(status(page, 'Loading leads')).toHaveCount(1);
    open();
    await expect(status(page, '1 open lead.')).toHaveCount(1);
    // An update by itself says nothing.
    total = 2;
    await refresh(page);
    await expect(page.getByText('2 open leads.')).toBeVisible();
    await expect(status(page, 'open lead')).toHaveCount(0);
});

test('a stacked row says the names of its facts', async ({ page, api }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    api.on('GET /pipeline', 'get-pipeline/success');
    await page.goto(TABLE);
    const row = page.getByRole('table', { name: 'Leads' }).getByRole('row').filter({ hasText: 'Aster Coffee' });
    await expect(row.getByRole('rowheader', { name: 'Aster Coffee Contact: Ana Cruz' })).toBeVisible();
    for (const name of ['Stage: Negotiating', 'Value: ₱25,000', /^Next: Sun 1 Feb/, 'Last activity: Today']) {
        await expect(row.getByRole('cell', { name })).toBeVisible();
    }
});

for (const width of [1024, 1280, 1440])
    test(`the order and the views stay in their rows when "Clear" comes, at ${width} px`, async ({ page, api }) => {
        api.on('GET /pipeline', 'get-pipeline/success');
        await page.setViewportSize({ width, height: 800 });
        await page.goto(TABLE);
        await expect(names(page)).toHaveCount(3);
        const places = () =>
            Promise.all(
                [
                    page.getByRole('navigation', { name: 'View' }),
                    page.getByRole('combobox', { name: 'Order' }),
                    page.getByRole('table'),
                ].map(async (part) => (await part.boundingBox())!.y),
            );
        const before = await places();
        expect(before[0]).toBe((await page.getByRole('searchbox').boundingBox())!.y);
        await page.getByRole('button', { name: 'Next action due' }).click();
        await expect(page.getByRole('button', { name: 'Clear', exact: true })).toBeVisible();
        expect(await places()).toEqual(before);
        if (width < 1440) return;
        // The stages have one row where the prototype gives them one.
        const stages = page.getByRole('group', { name: 'Stage' }).getByRole('button');
        const rows = await stages.evaluateAll((all) => all.map((stage) => Math.round(stage.getBoundingClientRect().y)));
        expect(new Set(rows).size).toBe(1);
    });

test('nothing makes the page scroll sideways', async ({ page, api }) => {
    const long = 'Unbrokennameofabrand'.repeat(8);
    const amount = '999999999999999999';
    api.on('GET /pipeline', () =>
        answer(
            [
                lead(1, { brand_name: long, contact_name: long, stage: 'repeat-client', value_minor: amount }),
                lead(2, { contact_name: null, contact_email: `${long}@example.test`, next_action_due: null }),
            ],
            {
                counts: [{ stage: 'lead', count: 1_234_567 }],
                stageCounts: [{ stage: 'lead', count: 1_234_567 }],
                totals: ['PHP', 'USD', 'EUR'].map((currency) => ({ currency, amount_minor: amount, count: 1 })),
            },
        ),
    );
    await page.goto(`${TABLE}&q=${long}`);
    await expect(names(page)).toHaveCount(2);
    for (const width of [1440, 1024, 800, 390, 320]) {
        await page.setViewportSize({ width, height: 844 });
        await expectNoSidewaysScroll(page);
        // The frame of the table would hide what does not fit.
        const table = page.getByRole('table');
        const cut = await table.evaluate((element) => element.scrollWidth - element.parentElement!.clientWidth);
        expect(cut, `hidden part of the table at ${width}`).toBeLessThanOrEqual(0);
    }
});

for (const [view, address] of [
    ['board', LIST],
    ['table', TABLE],
] as const)
    test(`the ${view} fits a narrower screen before the page has measured itself`, async ({ page, api }) => {
        const count = 1_234_567;
        api.on('GET /pipeline', () =>
            answer([lead(1)], { counts: [{ stage: 'lead', count }], stageCounts: [{ stage: 'lead', count }] }),
        );
        await page.addInitScript(() => {
            const Real = window.ResizeObserver;
            window.ResizeObserver = class extends Real {
                constructor(tell: ResizeObserverCallback) {
                    super((...news) => 'isHeld' in window || tell(...news));
                }
            };
        });
        for (const from of [1440, 800]) {
            await page.setViewportSize({ width: from, height: 844 });
            await page.goto(address);
            await expect(names(page).first()).toBeVisible();
            await page.evaluate(() => Object.assign(window, { isHeld: true }));
            for (const width of [390, 320]) {
                await page.setViewportSize({ width, height: 844 });
                await expectNoSidewaysScroll(page);
                // The stages do not reach into the order beside them.
                const stages = page.getByRole('group', { name: 'Stage', exact: true });
                if (!(await stages.count())) continue;
                expect(await stages.evaluate((row) => row.scrollWidth - row.clientWidth)).toBeLessThanOrEqual(0);
            }
        }
    });

for (const [view, address] of [
    ['board', LIST],
    ['table', TABLE],
] as const)
    test(`the leads of another filter have their full colour at once on the ${view}`, async ({ page, api }) => {
        const late = gate();
        api.on('GET /pipeline', async (request) => {
            if (asked(request).due) await late.opened;
            return answer([lead(asked(request).due ? 2 : 1)], counts(1));
        });
        await page.goto(address);
        await expect(names(page).first()).toBeVisible();
        // The faded rows stay until the new ones come, as with a quick answer.
        await page.evaluate(() => {
            const real = window.setTimeout.bind(window);
            window.setTimeout = ((run: () => void, delay = 0, ...rest: unknown[]) =>
                delay === 150 ? 0 : real(run, delay, ...rest)) as typeof window.setTimeout;
        });
        // The way back to the full colour stops at its beginning, as in a slow moment.
        await page.evaluate(() =>
            document.addEventListener('transitionrun', ({ target, propertyName }) => {
                if (propertyName !== 'opacity' || (target as HTMLElement).inert) return;
                for (const change of (target as Element).getAnimations()) {
                    change.pause();
                    change.currentTime = 1;
                }
            }),
        );
        const due = page.getByRole('button', { name: 'Next action due' });
        await due.click();
        await expect(due).toHaveAttribute('aria-pressed', 'true');
        await page.waitForFunction(() => {
            const rows = document.querySelector('#main [inert]');
            return rows !== null && Number(getComputedStyle(rows).opacity) < 0.9;
        });
        late.open();
        // In one step: the colour at the first moment in which the new row can be used.
        const opacity = await page.waitForFunction((id) => {
            const rows = document.querySelector(`[data-row="${id}"]`)?.closest('tbody, ul');
            return rows && !rows.closest('[inert]') && getComputedStyle(rows).opacity;
        }, leadId(2));
        expect(await opacity.jsonValue()).toBe('1');
    });
