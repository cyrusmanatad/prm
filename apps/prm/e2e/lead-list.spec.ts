import AxeBuilder from '@axe-core/playwright';
import type { Page, Request } from '@playwright/test';
import type { Lead, LeadList } from '../src/features/leads/api/schemas';
import { changed, lead, leadId } from '../test/support/lead-lists';
import { recorded, WORKSPACE } from '../test/support/recorded';
import { expect, test, type FakeApi } from './support/api';

const LIST = `/w/${WORKSPACE}/leads`;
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

async function expectNoSidewaysScroll(page: Page) {
    const widths = await page.evaluate(() => [
        document.documentElement.scrollWidth,
        document.documentElement.clientWidth,
    ]);
    expect(widths[0], 'width of the page').toBeLessThanOrEqual(widths[1]!);
}

async function expectAccessible(page: Page) {
    const { violations } = await new AxeBuilder({ page }).analyze();
    // The heading and landmarks of the placeholder frame belong to the page as well.
    expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ html }) => html).join(' ')}`)).toEqual([]);
}

test.beforeEach(({ page }) => page.clock.setFixedTime(NOW));

test('shows each lead with its facts, and links to its page', async ({ page, api }) => {
    api.on('GET /pipeline', 'get-pipeline/success');
    await page.goto(LIST);
    await expect(page.getByText('2 open leads worth ₱25,000 and US$9,999,999,999,999,999.99. 1 lost.')).toBeVisible();

    const row = page.getByRole('row').filter({ hasText: 'Aster Coffee' });
    for (const text of ['Ana Cruz', 'Negotiating', '₱25,000', 'Sun 1 Feb', 'Today'])
        await expect(row).toContainText(text);
    const other = page.getByRole('row').filter({ hasText: 'Cedar Books' });
    for (const text of ['No value', 'No next action', 'Mon 5 Jan']) await expect(other).toContainText(text);
    await expect(page.getByRole('link', { name: 'Add a lead' })).toHaveAttribute('href', `${LIST}/new`);
    await expectAccessible(page);

    // The whole row leads there, not only its name.
    api.on('GET /pipeline/*', 'get-pipeline-entry/success');
    const box = (await row.boundingBox())!;
    await page.mouse.click(box.x + box.width - 12, box.y + box.height / 2);
    await expect(page).toHaveURL(`${LIST}/00000000-0000-4000-8000-000000000002`);
});

test('a next action in the past is said to be late', async ({ page, api }) => {
    api.on('GET /pipeline', () => answer([lead(1, { next_action_due: '2026-01-08T09:00:00+00:00' })], counts(1)));
    await page.goto(LIST);
    await expect(page.getByText('2 days late')).toBeVisible();
});

test('a Professional reads of clients', async ({ page, api }) => {
    api.on('GET /session/context', (request) => {
        const context = recorded('get-session-context/success', request.headers()['x-workspace-id']);
        const text = JSON.stringify(context.body).replaceAll('"partner"', '"professional"');
        return { ...context, body: JSON.parse(text) as unknown };
    });
    api.on('GET /pipeline', 'get-pipeline/empty');
    await page.goto(LIST);
    await expect(page.getByRole('heading', { name: 'Clients', level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'No clients yet' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Add your first client' })).toBeVisible();
    await expect(page.locator('body')).not.toContainText(/lead/i);
});

test('someone who may only read sees no way to add', async ({ page, api }) => {
    api.on('GET /pipeline', 'get-pipeline/read-only');
    await page.goto(LIST);
    await expect(names(page)).toHaveCount(3);
    await expect(page.getByRole('link', { name: /add/i })).toHaveCount(0);

    api.on('GET /pipeline', () => changed('get-pipeline/empty', () => ({ canWrite: false })));
    await page.reload();
    await expect(page.getByRole('heading', { name: 'No leads yet' })).toBeVisible();
    await expect(page.getByRole('link', { name: /add/i })).toHaveCount(0);
});

test.describe('filters and order', () => {
    test('live in the address and survive reload, Back and forward', async ({ page, api }) => {
        api.on('GET /pipeline', echo);
        await page.goto(LIST);
        await page.getByRole('button', { name: 'Next action due' }).click();
        await expect(page).toHaveURL(`${LIST}?due=true`);
        await page.getByRole('combobox', { name: 'Order' }).click();
        await page.getByRole('option', { name: 'Name, Z to A' }).click();
        await expect(page).toHaveURL(`${LIST}?due=true&sort=brand&direction=desc`);
        await expect.poll(() => questions(api).at(-1)).toEqual({ due: '1', sort: 'brand', direction: 'desc' });

        await page.reload();
        await expect(page.getByRole('button', { name: 'Next action due' })).toHaveAttribute('aria-pressed', 'true');
        await expect(page.getByRole('combobox', { name: 'Order' })).toHaveText('Name, Z to A');
        expect(questions(api).at(-1)).toEqual({ due: '1', sort: 'brand', direction: 'desc' });

        await page.goBack();
        await expect(page.getByRole('combobox', { name: 'Order' })).toHaveText('Latest activity');
        await page.goBack();
        await expect(page.getByRole('button', { name: 'Next action due' })).toHaveAttribute('aria-pressed', 'false');
        await page.goForward();
        await expect(page.getByRole('button', { name: 'Next action due' })).toHaveAttribute('aria-pressed', 'true');
    });

    test('a shared link with wrong values still opens the list', async ({ page, api }) => {
        api.on('GET /pipeline', echo);
        await page.goto(`${LIST}?stage=unknown&q=aster&sort=value`);
        await expect(page.getByRole('searchbox')).toHaveValue('aster');
        await expect(names(page)).toHaveText(['Result for aster']);
        expect(questions(api)).toEqual([{ q: 'aster' }]);
    });

    test('a stage is chosen with its number', async ({ page, api }) => {
        api.on('GET /pipeline', 'get-pipeline/success');
        await page.goto(LIST);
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
        await expect(page).toHaveURL(`${LIST}?stage=pitched`);
        await expect.poll(() => questions(api).at(-1)).toEqual({ stage: 'pitched' });
    });

    test('the titles of the columns order the list and keep the focus', async ({ page, api }) => {
        // A stacked list has no titles.
        await page.setViewportSize({ width: 1440, height: 900 });
        api.on('GET /pipeline', echo);
        await page.goto(LIST);
        const title = page.getByRole('columnheader', { name: 'Name' });
        await title.getByRole('button').focus();
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(`${LIST}?sort=brand`);
        await expect(title).toHaveAttribute('aria-sort', 'ascending');
        await expect(title.getByRole('button')).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(`${LIST}?sort=brand&direction=desc`);
        await expect(title).toHaveAttribute('aria-sort', 'descending');
    });

    test('no result offers a way back that keeps the order', async ({ page, api }) => {
        api.on('GET /pipeline', (request) =>
            asked(request).q
                ? changed('get-pipeline/empty', () => ({ filters: { q: 'zzz', stage: '', due: false } }))
                : answer(range(1, 2), counts(2)),
        );
        await page.goto(`${LIST}?q=zzz&sort=brand`);
        await expect(page.getByRole('heading', { name: 'No lead matches' })).toBeVisible();
        await expectNoSidewaysScroll(page);
        await expectAccessible(page);
        await page.getByRole('button', { name: 'Show all leads' }).click();
        await expect(names(page)).toHaveCount(2);
        await expect(page).toHaveURL(`${LIST}?sort=brand`);
        await expect(page.getByRole('searchbox')).toHaveValue('');
        await expect(page.getByRole('heading', { name: 'Leads', level: 1 })).toBeFocused();
    });
});

test.describe('the search', () => {
    test('is one step in the history and asks once for what was typed', async ({ page, api }) => {
        api.on('GET /pipeline', echo);
        await page.goto(LIST);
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
        expect(await page.evaluate(() => history.length)).toBe(before + 1);

        await page.goBack();
        await expect(field).toHaveValue('');
        await expect(names(page)).toHaveText(['Everything']);
        await page.goForward();
        await expect(field).toHaveValue('aster coffee');
    });

    test('never shows the answer for an older text', async ({ page, api }) => {
        let release = () => {};
        const held = new Promise<void>((resolve) => (release = resolve));
        api.on('GET /pipeline', async (request) => {
            if (asked(request).q === 'as') await held;
            return echo(request);
        });
        await page.goto(LIST);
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
        await page.goto(LIST);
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
        await page.goto(LIST);
        await expect(names(page)).toHaveCount(25);
        removed = true;
        await more(page).click();
        await expect(names(page)).toHaveCount(29);
        await expect(page.getByRole('link', { name: 'Lead 25' })).toHaveCount(0);
        await expect(page.getByRole('link', { name: 'Lead 27' })).toBeFocused();
        await expect(page.getByRole('alert')).toHaveCount(0);
        expect(questions(api)).toEqual([{}, { cursor }, {}, { cursor: 'opaque.cursor-2' }]);
    });

    test('a cursor that stays refused ends in a plain message, not in a circle', async ({ page, api }) => {
        api.on('GET /pipeline', (request) =>
            asked(request).cursor
                ? recorded('get-pipeline/cursor-not-found')
                : answer(range(1, 25), { nextCursor: cursor, ...counts(30) }),
        );
        await page.goto(LIST);
        await more(page).click();
        await expect(page.getByRole('alert')).toContainText('More leads did not load');
        await expect(names(page)).toHaveCount(25);
        expect(questions(api)).toHaveLength(4);
    });

    test('a page that fails keeps the others and can be tried again', async ({ page, api }) => {
        let works = false;
        api.on('GET /pipeline', (request) => {
            if (!asked(request).cursor) return answer(range(1, 25), { nextCursor: cursor, ...counts(26) });
            return works ? answer([lead(26)], counts(26)) : problem('server_error', 500);
        });
        await page.goto(LIST);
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
        await page.goto(LIST);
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
        await page.goto(LIST);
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
        await page.goto(LIST);
        await expect(page.getByRole('status').filter({ hasText: 'Loading leads' })).toHaveCount(1);
        await expect(page.getByRole('table', { name: 'Leads' })).toHaveAttribute('aria-busy', 'true');
        await expect(page.getByRole('searchbox')).toBeEnabled();
        await expectAccessible(page);
    });

    test('a failure can be tried again and keeps the filters', async ({ page, api }) => {
        api.on('GET /pipeline', () => problem('server_error', 500));
        await page.goto(`${LIST}?q=aster`);
        await expect(page.getByRole('alert')).toContainText('Leads did not load');
        await expectAccessible(page);
        api.on('GET /pipeline', echo);
        await page.getByRole('button', { name: 'Try again' }).click();
        await expect(names(page)).toHaveText(['Result for aster']);
        await expect(page.getByRole('heading', { name: 'Leads', level: 1 })).toBeFocused();
    });

    test('a rate limit says how long to wait', async ({ page, api }) => {
        api.on('GET /pipeline', () => problem('rate_limited', 429, { 'Retry-After': '30' }));
        await page.goto(LIST);
        await expect(page.getByRole('alert')).toContainText('Try again in 30 seconds.');
        expect(questions(api)).toHaveLength(1);
    });

    test('offline waits for the connection', async ({ page, api, context }) => {
        api.on('GET /pipeline', echo);
        await page.goto(LIST);
        await expect(names(page)).toHaveText(['Everything']);
        await context.setOffline(true);
        await page.getByRole('searchbox').fill('aster');
        await expect(page.getByRole('heading', { name: 'You are offline' })).toBeVisible();
        await context.setOffline(false);
        await expect(names(page)).toHaveText(['Result for aster']);
    });
});

test('an update that fails keeps the old rows, and a slow one says so', async ({ page, api }) => {
    let mode: 'first' | 'fails' | 'slow' = 'first';
    api.on('GET /pipeline', (request) =>
        mode === 'first' ? echo(request) : mode === 'fails' ? problem('server_error', 500) : null,
    );
    await page.goto(LIST);
    await expect(names(page)).toHaveText(['Everything']);
    // Older than 30 seconds when the window gets the focus again.
    const refresh = async () => {
        await page.clock.setFixedTime(new Date(NOW.getTime() + 60_000));
        await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));
    };
    mode = 'fails';
    await refresh();
    await expect(page.getByRole('alert')).toContainText('The list could not be updated');
    await expect(names(page)).toHaveText(['Everything']);
    mode = 'slow';
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByText('Updating…')).toBeVisible();
    await expect(names(page)).toHaveText(['Everything']);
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
    await page.goto(`${LIST}?q=${long}`);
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
