import type { Page } from '@playwright/test';
import type { Lead } from '../src/features/leads/api/schemas';
import { lead, leadId } from '../test/support/lead-lists';
import { recorded, WORKSPACE } from '../test/support/recorded';
import { expect, held, test, type FakeApi } from './support/api';
import { addDialog, bodyOf, expectAccessible, expectFits, goInApp, LONG, sessionAs } from './support/lead';
import { holdDrawing, LeadServer, moveButton, moveTo, rowOf, trafficOf } from './support/leads';
import { expectSound, heading, refocus } from './support/page';

const LEADS = `/w/${WORKSPACE}/leads`;
const NOW = new Date('2026-01-10T12:00:00Z');
const MOVE = 'POST /pipeline/*/stage';
const READ = 'GET /pipeline';

/** Lead 1 has the latest activity. Each is worth ₱100. */
const make = (number: number, stage: Lead['stage'], changes: Partial<Lead> = {}) =>
    lead(number, {
        stage,
        version: 1,
        value_minor: '10000',
        currency: 'PHP',
        next_action_due: null,
        last_activity_at: new Date(Date.UTC(2026, 0, 10, 10, 0, -number)).toISOString(),
        ...changes,
    });
/** Lead 1 to 3 are pitched, 4 is in negotiation, 5 is active, 6 is lost. No one is a lead or onboarded. */
const some = () => [
    ...[1, 2, 3].map((number) => make(number, 'pitched')),
    make(4, 'negotiating', { currency: 'EUR' }),
    make(5, 'active', { value_minor: '0' }),
    make(6, 'lost'),
];

const column = (page: Page, stage: string) => page.getByRole('region', { name: new RegExp(`^${stage}, \\d+$`) });
const cards = (page: Page, stage: string) => column(page, stage).locator('[data-row] a');
const message = (page: Page) => page.locator('[data-message]');
const summary = (page: Page) => page.getByRole('main').locator('header').first().locator('p');
const said = (page: Page, text: string) => page.getByRole('status').filter({ hasText: text });
const grip = (page: Page, number: number) => page.getByRole('button', { name: `Drag Lead ${number}`, exact: true });
const reads = (api: FakeApi, from = 0) => trafficOf(api, from).filter((entry) => entry.startsWith('GET'));

/** A tablet or a computer: all columns have room. Phones have one stage at a time, which has its own tests. */
const wide = (page: Page) => page.setViewportSize({ width: 1440, height: 900 });

async function openBoard(page: Page, address = LEADS) {
    await wide(page);
    await page.goto(address);
    await expect(page.locator('[data-row]').first()).toBeVisible();
}

/** Picks a card up with the mouse. */
async function pick(page: Page, number: number) {
    const box = (await rowOf(page, number).boundingBox())!;
    await page.mouse.move(box.x + 20, box.y + 15);
    await page.mouse.down();
    await page.mouse.move(box.x + 40, box.y + 40, { steps: 4 });
    await expect(said(page, `Lead ${number} is over`)).toBeAttached();
}
/** The same with the keyboard, from the handle that has the focus. */
async function pickWithKey(page: Page, number: number) {
    await page.keyboard.press('Space');
    await expect(said(page, `Lead ${number} is over`)).toBeAttached();
    // The library listens for arrows from its next timer on, and a test can be faster than that.
    await page.evaluate(() => new Promise((next) => setTimeout(next)));
}
async function carryTo(page: Page, number: number, stage: string) {
    const target = ['Repeat Client', 'Lost'].includes(stage)
        ? page.locator('[data-dock]').getByText(stage)
        : column(page, stage);
    const box = (await target.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + Math.min(box.height / 2, 120), { steps: 8 });
    await expect(said(page, `Lead ${number} is over ${stage}.`)).toBeAttached();
}
async function drag(page: Page, number: number, stage: string) {
    await pick(page, number);
    await carryTo(page, number, stage);
    await page.mouse.up();
}

/** One finger. Only Chromium can be told where it is; elsewhere the page gets the events that it would make. */
async function fingerOn(page: Page, browserName: string) {
    type Kind = 'touchStart' | 'touchMove' | 'touchEnd';
    if (browserName === 'chromium') {
        const session = await page.context().newCDPSession(page);
        return (type: Kind, x = 0, y = 0) =>
            session.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    }
    return (type: Kind, x = 0, y = 0) =>
        page.evaluate(
            ([type, x, y]) => {
                const own = window as unknown as { touched?: Element };
                if (type === 'touchStart') own.touched = document.elementFromPoint(x, y)!;
                const target = own.touched!;
                const event = new TouchEvent(type.toLowerCase(), { bubbles: true, cancelable: true });
                const touch = { identifier: 1, target, clientX: x, clientY: y };
                // WebKit lets no script make a touch, so the event gets plain objects.
                Object.defineProperties(event, {
                    touches: { value: type === 'touchEnd' ? [] : [touch] },
                    changedTouches: { value: [touch] },
                });
                target.dispatchEvent(event);
            },
            [type, x, y] as const,
        );
}

/** The leads get the focus again when they are older than 30 seconds, so they are read again. */
async function refresh(page: Page) {
    await page.clock.setFixedTime(new Date(NOW.getTime() + 60_000));
    await refocus(page);
}

/** The same for a page that is not left. Whoever leaves it drops nothing: the drag ends where it began. */
async function reconnect(page: Page) {
    await page.clock.setFixedTime(new Date(NOW.getTime() + 60_000));
    await page.evaluate(() => ['offline', 'online'].forEach((name) => window.dispatchEvent(new Event(name))));
}

/** Moves that wait for `release`. */
function slowMoves(api: FakeApi, server: LeadServer, answer?: string) {
    const late = held(() => recorded(answer ?? 'post-pipeline-entry-stage/success'));
    api.on(MOVE, async (request) => {
        const refusal = await late.answer();
        return answer ? refusal : server.move(request);
    });
    return late;
}

test.beforeEach(({ page }) => page.clock.setFixedTime(NOW));

test('the page opens on the board: five columns with the numbers of the whole stage, and two ends', async ({
    page,
    api,
}) => {
    new LeadServer(api, [
        ...some(),
        make(7, 'negotiating', { value_minor: '20000' }),
        make(8, 'repeat-client'),
        make(9, 'pitched', { next_action_due: '2026-01-08T09:00:00+00:00' }),
    ]);
    await openBoard(page);
    await expect(page).toHaveURL(LEADS);
    await expect(summary(page)).toHaveText('8 open leads worth €100 and ₱700. 1 lost.');
    for (const [stage, count, worth] of [
        ['Lead', 0, ''],
        ['Pitched', 4, '₱400'],
        ['Negotiating', 2, '€100 · ₱200'],
        ['Onboarded', 0, ''],
        ['Active', 1, 'No value yet'],
    ] as const) {
        await expect(column(page, stage).getByRole('heading')).toHaveText(`${stage}${count}`);
        await expect(column(page, stage).locator('header p')).toHaveText(worth);
        await expect(cards(page, stage)).toHaveCount(count);
    }
    await expect(rowOf(page, 9)).toContainText('2 days late');
    await expect(page.getByRole('link', { name: 'Repeat Client 1' })).toHaveAttribute(
        'href',
        `${LEADS}?stage=repeat-client`,
    );
    await expect(page.getByRole('link', { name: 'Lost 1' })).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Order' })).toHaveCount(0);
    // One request for the whole list, and one for each column.
    expect(reads(api).sort()).toEqual([
        'GET ?stage=active',
        'GET ?stage=lead',
        'GET ?stage=negotiating',
        'GET ?stage=onboarded',
        'GET ?stage=pitched',
        'GET list',
    ]);
    await expectSound(page);
});

test('all five columns fit, or there is one stage at a time', async ({ page, api }) => {
    new LeadServer(api, some());
    await openBoard(page);
    for (const width of [1440, 1280, 1180, 1024]) {
        await page.setViewportSize({ width, height: 900 });
        const box = (await column(page, 'Active').boundingBox())!;
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        await expectSound(page);
    }
    await page.setViewportSize({ width: 900, height: 900 });
    await expect(column(page, 'Active')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Next stage: Negotiating' })).toBeVisible();
    await expect(grip(page, 1)).toHaveCount(0);
});

test.describe('the view', () => {
    test('is in the address, and stays with reload, Back and another tab', async ({ page, api }) => {
        new LeadServer(api, some());
        await openBoard(page);
        await page.getByRole('link', { name: 'Table', exact: true }).click();
        await expect(page).toHaveURL(`${LEADS}?view=table`);
        await expect(page.getByRole('table')).toBeVisible();
        await expect(page.getByRole('combobox', { name: 'Order' })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Table', exact: true })).toHaveAttribute('aria-current', 'page');
        await expect(page.getByRole('link', { name: 'Board', exact: true })).not.toHaveAttribute('aria-current');
        // The whole list was there already.
        expect(reads(api)).toHaveLength(6);
        await page.reload();
        await expect(page.getByRole('table')).toBeVisible();
        await page.goBack();
        await expect(page).toHaveURL(LEADS);
        await expect(column(page, 'Pitched')).toBeVisible();
        await expect(page.getByRole('link', { name: 'Board', exact: true })).toHaveAttribute('aria-current', 'page');
        await expect(page.getByRole('link', { name: 'Table', exact: true })).not.toHaveAttribute('aria-current');
        await page.goto(`${LEADS}?view=nonsense`);
        await expect(column(page, 'Pitched')).toBeVisible();
    });

    test('keeps the filters, and the order for the table', async ({ page, api }) => {
        const server = new LeadServer(api, some());
        server.leads = server.leads.map((lead) =>
            lead.id === leadId(2) ? { ...lead, next_action_due: '2026-01-08T09:00:00+00:00' } : lead,
        );
        await openBoard(page, `${LEADS}?view=table&sort=brand&direction=desc`);
        await page.getByRole('searchbox').fill('Lead');
        await expect(page).toHaveURL(/q=Lead/);
        await page.getByRole('button', { name: 'Next action due' }).click();
        await expect(page.locator('[data-row]')).toHaveCount(1);
        await page.getByRole('link', { name: 'Board', exact: true }).click();
        await expect(cards(page, 'Pitched')).toHaveText(['Lead 2']);
        await expect(column(page, 'Negotiating').getByRole('heading')).toHaveText('Negotiating0');
        await expect(page.getByRole('searchbox')).toHaveValue('Lead');
        await expect(page.getByRole('button', { name: 'Next action due' })).toHaveAttribute('aria-pressed', 'true');
        const last = api.sent(READ).at(-1)!.url();
        expect(last).toContain('q=Lead');
        expect(last).not.toContain('sort');
        expect(last).not.toContain('view');
        await page.getByRole('button', { name: 'Clear', exact: true }).click();
        await expect(heading(page, 'Leads')).toBeFocused();
        await expect(cards(page, 'Pitched')).toHaveCount(3);
        await page.getByRole('link', { name: 'Table', exact: true }).click();
        await expect(page.locator('[data-row] a').first()).toHaveText('Lead 6');
        // One stage of the board has the order of its column.
        await goInApp(page, `${LEADS}?stage=pitched&sort=brand&direction=desc`);
        await expect(page.getByRole('combobox', { name: 'Stage' })).toContainText('Pitched (3)');
        await expect(page.locator('[data-row] a')).toHaveText(['Lead 1', 'Lead 2', 'Lead 3']);
    });

    test('and the filters are there again after a lead, with "← Leads" and with Back', async ({ page, api }) => {
        new LeadServer(api, some());
        await openBoard(page, `${LEADS}?view=table&q=Lead`);
        const back = page.getByRole('main').getByRole('link', { name: 'Leads', exact: true });
        await page.getByRole('link', { name: 'Lead 2' }).click();
        await back.click();
        await expect(page).toHaveURL(`${LEADS}?view=table&q=Lead`);
        await page.getByRole('link', { name: 'Board', exact: true }).click();
        await cards(page, 'Pitched').first().click();
        await expect(heading(page, 'Lead 1')).toBeVisible();
        await back.click();
        await expect(page).toHaveURL(`${LEADS}?q=Lead`);
        await expect(cards(page, 'Pitched')).toHaveCount(3);
        await cards(page, 'Pitched').first().click();
        await expect(heading(page, 'Lead 1')).toBeVisible();
        await page.goBack();
        await expect(page).toHaveURL(`${LEADS}?q=Lead`);
        await expect(cards(page, 'Pitched')).toHaveCount(3);
    });
});

test('a search without a result, and a workspace without leads', async ({ page, api }) => {
    const server = new LeadServer(api, some());
    await openBoard(page);
    await page.getByRole('searchbox').fill('zebra');
    await expect(page.getByRole('heading', { name: 'No lead matches' })).toBeVisible();
    await page.getByRole('button', { name: 'Show all leads' }).click();
    await expect(cards(page, 'Pitched')).toHaveCount(3);
    server.leads = [];
    await page.reload();
    await expect(page.getByRole('heading', { name: 'No leads yet' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Table', exact: true })).toHaveCount(0);
});

test('an end opens as one stage, with the way back to all', async ({ page, api }) => {
    new LeadServer(api, some());
    await openBoard(page);
    await page.getByRole('link', { name: 'Lost 1' }).click();
    await expect(page).toHaveURL(`${LEADS}?stage=lost`);
    await expect(heading(page, 'Leads')).toBeFocused();
    await expect(page.locator('[data-row] a')).toHaveText(['Lead 6']);
    await expect(page.getByRole('button', { name: 'Next stage', exact: true })).toHaveAttribute(
        'aria-disabled',
        'true',
    );
    await expectSound(page);
    await page.getByRole('button', { name: 'All stages' }).click();
    await expect(page).toHaveURL(LEADS);
    await expect(heading(page, 'Leads')).toBeFocused();
    await expect(cards(page, 'Pitched')).toHaveCount(3);
});

test('a long column says how many there are and shows more of itself', async ({ page, api }) => {
    new LeadServer(api, [
        ...Array.from({ length: 60 }, (_, index) => make(index + 1, 'pitched')),
        make(61, 'active'),
        make(62, 'active'),
    ]);
    await openBoard(page);
    await expect(column(page, 'Pitched').getByRole('heading')).toHaveText('Pitched60');
    await expect(column(page, 'Pitched').locator('header p')).toHaveText('₱6,000');
    await expect(cards(page, 'Pitched')).toHaveCount(25);
    await expect(column(page, 'Pitched')).toContainText('25 of 60');
    await expect(column(page, 'Active').getByRole('button', { name: /^Show/ })).toHaveCount(0);
    const from = api.requests.length;
    await column(page, 'Pitched').getByRole('button', { name: 'Show 25 more in Pitched' }).click();
    await expect(cards(page, 'Pitched')).toHaveCount(50);
    await expect(page.getByRole('link', { name: 'Lead 26', exact: true })).toBeFocused();
    await column(page, 'Pitched').getByRole('button', { name: 'Show 10 more in Pitched' }).click();
    await expect(cards(page, 'Pitched')).toHaveCount(60);
    await expect(page.getByRole('link', { name: 'Lead 51', exact: true })).toBeFocused();
    expect(reads(api, from).every((entry) => entry.includes('stage=pitched'))).toBe(true);
    expect(reads(api, from)).toHaveLength(2);
});

test.describe('dragging with the mouse', () => {
    test('moves the card and the numbers at once, and is no click', async ({ page, api }) => {
        const server = new LeadServer(api, some());
        const late = slowMoves(api, server);
        await openBoard(page);
        await drag(page, 2, 'Active');
        // Laravel has not answered.
        await expect(cards(page, 'Active')).toHaveText(['Lead 2', 'Lead 5']);
        await expect(cards(page, 'Pitched')).toHaveText(['Lead 1', 'Lead 3']);
        await expect(column(page, 'Active').getByRole('heading')).toHaveText('Active2');
        await expect(column(page, 'Active').locator('header p')).toHaveText('₱100');
        await expect(column(page, 'Pitched').getByRole('heading')).toHaveText('Pitched2');
        await expect(column(page, 'Pitched').locator('header p')).toHaveText('₱200');
        await expect(page).toHaveURL(LEADS);
        await expect(page.getByRole('link', { name: 'Lead 2', exact: true })).toBeFocused();
        await expect(moveButton(page, 2)).toHaveAttribute('aria-busy', 'true');
        await expect.poll(() => api.sent(MOVE).length).toBe(1);
        expect(bodyOf(api.sent(MOVE)[0])).toEqual({ stage: 'active', version: 1 });
        const from = api.requests.length;
        late.release();
        await expect(message(page)).toContainText('Lead 2 moved to Active.');
        // The lead, the whole list and the five columns, each once.
        await expect.poll(() => reads(api, from).length).toBe(7);
        await expect(moveButton(page, 2)).not.toHaveAttribute('aria-busy');
        await page.getByRole('button', { name: 'Move back: Lead 2' }).click();
        await expect(cards(page, 'Pitched')).toHaveText(['Lead 1', 'Lead 2', 'Lead 3']);
        await expect(message(page)).toContainText('Lead 2 moved to Pitched.');
        expect(bodyOf(api.sent(MOVE)[1])).toEqual({ stage: 'pitched', version: 2 });
        await expect.poll(() => reads(api, from).length).toBe(14);
        await expectSound(page);
    });

    test('reaches the stages without a column', async ({ page, api }) => {
        // The columns are so long that they lie behind the dock.
        new LeadServer(api, [...some(), ...Array.from({ length: 20 }, (_, index) => make(10 + index, 'onboarded'))]);
        await openBoard(page);
        await pick(page, 2);
        await carryTo(page, 2, 'Repeat Client');
        // The place that the card leaves is dimmed, and the card itself is under the pointer.
        await expectSound(page, { except: `[data-row="${leadId(2)}"]` });
        await carryTo(page, 2, 'Lost');
        // The dock lies where a card scrolls the page. The page stays while the card is over it.
        const at = await page.evaluate(() => window.scrollY);
        await page.waitForTimeout(500);
        expect(await page.evaluate(() => window.scrollY)).toBe(at);
        const bottom = (box: { y: number; height: number } | null) => box!.y + box!.height;
        expect(bottom(await column(page, 'Pitched').boundingBox())).toBeGreaterThan(900);
        await page.mouse.up();
        await expect(cards(page, 'Pitched')).toHaveText(['Lead 1', 'Lead 3']);
        await expect(page.getByRole('link', { name: 'Lost 2' })).toBeVisible();
        await expect(message(page)).toContainText('Its value no longer counts in your totals.');
        await expect(summary(page)).toHaveText('24 open leads worth €100 and ₱2,200. 2 lost.');
        await expect(page.locator('[data-dock]')).toHaveCount(0);
        // The card left the board, so the focus goes to the next one.
        await expect(page.getByRole('link', { name: 'Lead 3', exact: true })).toBeFocused();
    });

    test('leaves everything as it is on the same column, on nothing and with Escape', async ({ page, api }) => {
        new LeadServer(api, some());
        await openBoard(page);
        await pick(page, 2);
        await carryTo(page, 2, 'Active');
        await carryTo(page, 2, 'Pitched');
        await page.mouse.up();
        await expect(said(page, 'Lead 2 stays where it was.')).toBeAttached();

        await pick(page, 2);
        await page.mouse.move(700, 5, { steps: 5 });
        await expect(said(page, 'Lead 2 is over no stage.')).toBeAttached();
        await page.mouse.up();
        await expect(said(page, 'Lead 2 stays where it was.')).toBeAttached();

        await pick(page, 2);
        await carryTo(page, 2, 'Active');
        await page.keyboard.press('Escape');
        await expect(said(page, 'Lead 2 stays where it was.')).toBeAttached();
        await page.mouse.up();
        await expect(page.locator('[data-dock]')).toHaveCount(0);
        await expect(cards(page, 'Pitched')).toHaveText(['Lead 1', 'Lead 2', 'Lead 3']);
        await expect(page).toHaveURL(LEADS);
        expect(api.sent(MOVE)).toHaveLength(0);
        expect(reads(api)).toHaveLength(6);
    });

    test('opens nothing when the mouse is let go after Escape', async ({ page, api }) => {
        new LeadServer(api, some());
        await openBoard(page);
        await pick(page, 2);
        await page.keyboard.press('Escape');
        await expect(page.locator('[data-dock]')).toHaveCount(0);
        // A hand is slower than the short time for which the library itself ignores the click.
        await page.waitForTimeout(200);
        await page.mouse.up();
        // The next click counts again. An opened lead would have no such button.
        await page.getByRole('button', { name: 'Next action due' }).click();
        await expect(page).toHaveURL(`${LEADS}?due=true`);
        await page.getByRole('button', { name: 'Next action due' }).click();
        await rowOf(page, 2).getByRole('link').click();
        await expect(page).toHaveURL(`${LEADS}/${leadId(2)}`);
    });

    test('never shows the card in its old column again after the drop, on a slow device', async ({ page, api }) => {
        const server = new LeadServer(api, some());
        await openBoard(page);
        const late = slowMoves(api, server);
        await pick(page, 2);
        await carryTo(page, 2, 'Active');
        // Every column that the card stands in from the drop on, at each drawing.
        await page.evaluate((id) => {
            const seen: string[] = [];
            Object.assign(window, { seen });
            document.addEventListener(
                'mouseup',
                () => {
                    const look = () => {
                        const place = document.querySelector(`[data-row="${id}"]`)?.closest('section');
                        seen.push(place?.getAttribute('aria-label')?.split(',')[0] ?? 'none');
                        requestAnimationFrame(look);
                    };
                    requestAnimationFrame(look);
                },
                { once: true },
            );
        }, leadId(2));
        const drawing = await holdDrawing(page);
        await page.mouse.up();
        await page.waitForTimeout(300);
        late.release();
        await expect.poll(() => api.sent('GET /pipeline/*').length).toBe(1);
        await drawing.draw();
        await expect(message(page)).toContainText('Lead 2 moved to Active.');
        const seen = await page.evaluate(() => (window as unknown as { seen: string[] }).seen);
        expect(new Set(seen)).toEqual(new Set(['Active']));
    });
});

test.describe('with a finger', () => {
    test.use({ hasTouch: true });

    test('a card moves with a long press, and a short one scrolls or opens', async ({ page, api, browserName }) => {
        new LeadServer(api, [...some(), ...Array.from({ length: 20 }, (_, index) => make(20 + index, 'pitched'))]);
        await page.setViewportSize({ width: 1180, height: 820 });
        await page.goto(LEADS);
        await expect(rowOf(page, 1)).toBeVisible();
        const touch = await fingerOn(page, browserName);
        // A finger that moves on scrolls the page.
        const far = (await rowOf(page, 3).boundingBox())!;
        await touch('touchStart', far.x + 30, far.y + 20);
        for (let step = 1; step <= 8; step += 1) await touch('touchMove', far.x + 30, far.y + 20 - step * 20);
        await touch('touchEnd');
        // Events that a test makes itself scroll nothing.
        if (browserName === 'chromium') {
            await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(50);
        }
        await expect(page.locator('[data-dock]')).toHaveCount(0);
        // The page goes on by itself for a moment, and a press then only stops it.
        await page.goto(LEADS);
        await expect(rowOf(page, 1)).toBeVisible();

        const from = (await rowOf(page, 1).boundingBox())!;
        const to = (await column(page, 'Active').boundingBox())!;
        await touch('touchStart', from.x + 30, from.y + 20);
        await expect(said(page, 'Lead 1 is over Pitched.')).toBeAttached();
        for (let step = 1; step <= 6; step += 1) {
            await touch('touchMove', from.x + 30 + ((to.x + 60 - from.x - 30) * step) / 6, from.y + 20 + step * 4);
        }
        await expect(said(page, 'Lead 1 is over Active.')).toBeAttached();
        await touch('touchEnd');
        await expect(cards(page, 'Active')).toHaveText(['Lead 1', 'Lead 5']);
        await expect(message(page)).toContainText('Lead 1 moved to Active.');

        // A slow press on the menu opens the menu and picks nothing up.
        const button = (await moveButton(page, 2).boundingBox())!;
        await touch('touchStart', button.x + 15, button.y + 15);
        await page.waitForTimeout(400);
        await expect(page.locator('[data-dock]')).toHaveCount(0);
        await touch('touchEnd');
    });
});

test('a card moves with the keyboard, and each step is said', async ({ page, api, hasTouch }) => {
    new LeadServer(api, some());
    await openBoard(page);
    if (hasTouch) {
        // A finger has the long press and the menu, so the handle is not there.
        await expect(rowOf(page, 2)).toBeVisible();
        await expect(rowOf(page, 2).locator('[data-grip]')).toBeHidden();
        return;
    }
    await grip(page, 2).focus();
    await expect(grip(page, 2)).toHaveAccessibleDescription(/Press Space to pick up the card\./);
    await pickWithKey(page, 2);
    await page.keyboard.press('ArrowRight');
    await expect(said(page, 'Lead 2 is over Negotiating.')).toBeAttached();
    await page.keyboard.press('Escape');
    await expect(said(page, 'Lead 2 stays where it was.')).toBeAttached();
    await expect(grip(page, 2)).toBeFocused();
    // Going on with Tab drops nothing.
    await pickWithKey(page, 2);
    await page.keyboard.press('ArrowRight');
    await expect(said(page, 'Lead 2 is over Negotiating.')).toBeAttached();
    await page.keyboard.press('Tab');
    await expect(said(page, 'Lead 2 stays where it was.')).toBeAttached();
    expect(api.sent(MOVE)).toHaveLength(0);

    await grip(page, 2).focus();
    await pickWithKey(page, 2);
    for (const stage of ['Negotiating', 'Onboarded', 'Active', 'Repeat Client', 'Lost']) {
        await page.keyboard.press('ArrowRight');
        await expect(said(page, `Lead 2 is over ${stage}.`)).toBeAttached();
    }
    // There is nothing behind the last one.
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowLeft');
    await expect(said(page, 'Lead 2 is over Repeat Client.')).toBeAttached();
    await page.keyboard.press('ArrowLeft');
    await expect(said(page, 'Lead 2 is over Active.')).toBeAttached();
    await page.keyboard.press('Space');
    await expect(cards(page, 'Active')).toHaveText(['Lead 2', 'Lead 5']);
    await expect(grip(page, 2)).toBeFocused();
    await expect(message(page)).toContainText('Lead 2 moved to Active.');
    await expect(grip(page, 2)).toBeFocused();
    expect(api.sent(MOVE)).toHaveLength(1);
});

test('a card moves with its menu, and keeps the focus on the button', async ({ page, api }) => {
    new LeadServer(api, some());
    await openBoard(page);
    await moveButton(page, 2).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menuitemradio', { name: 'Pitched' })).toBeChecked();
    await expectSound(page, { menu: true });
    await page.getByRole('menuitemradio', { name: 'Onboarded' }).press('Enter');
    await expect(cards(page, 'Onboarded')).toHaveText(['Lead 2']);
    await expect(moveButton(page, 2)).toBeFocused();
    await expect(message(page)).toContainText('This does not send the onboarding form.');
    await expect(moveButton(page, 2)).toBeFocused();
    // The mouse on an open menu picks nothing up.
    await page.getByRole('menu').waitFor({ state: 'detached' });
    await moveButton(page, 3).click();
    const item = (await page.getByRole('menuitemradio', { name: 'Lost' }).boundingBox())!;
    await page.mouse.move(item.x + 10, item.y + 5);
    await page.mouse.down();
    await page.mouse.move(item.x + 60, item.y + 15, { steps: 5 });
    await expect(page.locator('[data-dock]')).toHaveCount(0);
    await page.mouse.up();
});

test.describe('a drop that Laravel refuses', () => {
    test('goes back to its place with the reason, and is not sent again', async ({ page, api }) => {
        const server = new LeadServer(api, some());
        const late = slowMoves(api, server, 'post-login/rate-limited');
        await openBoard(page);
        await drag(page, 2, 'Active');
        await expect(cards(page, 'Active')).toHaveText(['Lead 2', 'Lead 5']);
        late.release();
        await expect(message(page).getByRole('alert')).toContainText('Lead 2 was not moved');
        await expect(message(page)).toContainText('Too many attempts');
        await expect(cards(page, 'Pitched')).toHaveText(['Lead 1', 'Lead 2', 'Lead 3']);
        await expect(cards(page, 'Active')).toHaveText(['Lead 5']);
        await expect(column(page, 'Active').getByRole('heading')).toHaveText('Active1');
        await expect(column(page, 'Pitched').locator('header p')).toHaveText('₱300');
        await expect(page.getByRole('link', { name: 'Lead 2', exact: true })).toBeFocused();
        await page.waitForTimeout(300);
        expect(api.sent(MOVE)).toHaveLength(1);
        expect(reads(api)).toHaveLength(6);
    });

    test('because someone was faster: the card stands where it is now, and the person decides', async ({
        page,
        api,
    }) => {
        const server = new LeadServer(api, some());
        await openBoard(page);
        server.change(leadId(2), { stage: 'negotiating', version: 7 });
        await drag(page, 2, 'Active');
        await expect(message(page)).toContainText('It was changed in the meantime. Its stage is now Negotiating.');
        await expect(cards(page, 'Negotiating')).toHaveText(['Lead 2', 'Lead 4']);
        await expect(column(page, 'Pitched').getByRole('heading')).toHaveText('Pitched2');
        expect(api.sent(MOVE)).toHaveLength(1);
        await page.getByRole('button', { name: 'Move to Active: Lead 2' }).click();
        await expect(cards(page, 'Active')).toHaveText(['Lead 2', 'Lead 5']);
        await expect(message(page)).toContainText('Lead 2 moved to Active.');
        expect(bodyOf(api.sent(MOVE)[1])).toEqual({ stage: 'active', version: 7 });
    });

    test('offline: nothing is sent, also not later', async ({ page, api, context }) => {
        new LeadServer(api, some());
        await openBoard(page);
        await page.route('**/api/app/pipeline/**', (route) => route.abort('internetdisconnected'));
        await context.setOffline(true);
        await drag(page, 2, 'Active');
        await expect(message(page)).toContainText('You are offline, so nothing was sent.');
        await expect(cards(page, 'Pitched')).toHaveText(['Lead 1', 'Lead 2', 'Lead 3']);
        await context.setOffline(false);
        await page.waitForTimeout(300);
        expect(api.sent(MOVE)).toHaveLength(0);
    });

    test('without a clear answer: the lead is read, and nothing is sent again', async ({ page, api }) => {
        const server = new LeadServer(api, some());
        api.on(MOVE, (request) => {
            server.move(request);
            return { status: 504, headers: { 'content-type': 'text/html' }, body: '' };
        });
        await openBoard(page);
        await drag(page, 2, 'Active');
        await expect(message(page)).toContainText('We do not know whether Lead 2 was moved');
        await expect(message(page)).toContainText('Its stage is now Active.');
        await expect(cards(page, 'Active')).toHaveText(['Lead 2', 'Lead 5']);
        await page.waitForTimeout(300);
        expect(api.sent(MOVE)).toHaveLength(1);
    });

    test('because the role allows it no more: handles and menus go away', async ({ page, api }) => {
        const server = new LeadServer(api, some());
        await openBoard(page);
        server.canWrite = false;
        await drag(page, 2, 'Active');
        await expect(message(page)).toContainText('Lead 2 was not moved');
        await expect(page.getByRole('note')).toContainText('You are a viewer here.');
        await expect(page.getByRole('button', { name: /^(Move|Drag) / })).toHaveCount(0);
        await expect(cards(page, 'Pitched')).toHaveText(['Lead 1', 'Lead 2', 'Lead 3']);
        await expect(page.getByRole('link', { name: 'Lead 2', exact: true })).toBeFocused();
    });

    test('because the session has another role now: the board opens anew for a viewer', async ({ page, api }) => {
        const server = new LeadServer(api, some());
        await openBoard(page);
        server.canWrite = false;
        api.on('GET /session/context', () => sessionAs('viewer'));
        await drag(page, 2, 'Active');
        await expect(page.getByRole('note')).toContainText('You are a viewer here.');
        await expect(cards(page, 'Pitched')).toHaveText(['Lead 1', 'Lead 2', 'Lead 3']);
        await expect(page.getByRole('button', { name: /^(Move|Drag) / })).toHaveCount(0);
        expect(api.sent(MOVE)).toHaveLength(1);
    });
});

test('a viewer reads the board and can pick nothing up', async ({ page, api }) => {
    new LeadServer(api, some()).canWrite = false;
    await openBoard(page);
    await expect(page.getByRole('note')).toContainText('You are a viewer here.');
    await expect(page.getByRole('button', { name: /^(Move|Drag) / })).toHaveCount(0);
    const from = (await rowOf(page, 2).boundingBox())!;
    const to = (await column(page, 'Active').boundingBox())!;
    await page.mouse.move(from.x + from.width - 10, from.y + from.height - 8);
    await page.mouse.down();
    await page.mouse.move(to.x + 60, to.y + 100, { steps: 8 });
    await expect(page.locator('[data-dock]')).toHaveCount(0);
    await page.mouse.up();
    await expect(cards(page, 'Pitched')).toHaveCount(3);
    expect(api.sent(MOVE)).toHaveLength(0);
    await expectSound(page);
});

test('a card that is being saved cannot be moved again, and others can', async ({ page, api }) => {
    const server = new LeadServer(api, some());
    const late = slowMoves(api, server);
    await openBoard(page);
    await drag(page, 2, 'Active');
    await expect(moveButton(page, 2)).toHaveAttribute('aria-busy', 'true');
    const from = (await rowOf(page, 2).boundingBox())!;
    await page.mouse.move(from.x + 20, from.y + 15);
    await page.mouse.down();
    await page.mouse.move(from.x - 200, from.y + 60, { steps: 5 });
    await expect(page.locator('[data-dock]')).toHaveCount(0);
    await page.mouse.up();
    await drag(page, 3, 'Active');
    await expect(cards(page, 'Active')).toHaveText(['Lead 3', 'Lead 2', 'Lead 5']);
    late.release();
    await expect(moveButton(page, 2)).not.toHaveAttribute('aria-busy');
    await expect(moveButton(page, 3)).not.toHaveAttribute('aria-busy');
    await expect(cards(page, 'Active')).toHaveCount(3);
    await expect(column(page, 'Active').getByRole('heading')).toHaveText('Active3');
    expect(api.sent(MOVE)).toHaveLength(2);
});

test.describe('while a card is dragged', () => {
    test('a refresh moves no card and no number, and comes after the drop', async ({ page, api }) => {
        const server = new LeadServer(api, some());
        await openBoard(page);
        await pick(page, 2);
        server.change(leadId(3), {});
        server.leads = [...server.leads, make(9, 'pitched', { last_activity_at: '2026-01-10T11:59:00+00:00' })];
        const from = api.requests.length;
        await reconnect(page);
        await expect.poll(() => reads(api, from).length).toBe(6);
        await page.waitForTimeout(400);
        await expect(cards(page, 'Pitched')).toHaveText(['Lead 1', 'Lead 2', 'Lead 3']);
        await expect(column(page, 'Pitched').getByRole('heading')).toHaveText('Pitched3');
        await page.keyboard.press('Escape');
        await page.mouse.up();
        await expect(cards(page, 'Pitched')).toHaveText(['Lead 9', 'Lead 3', 'Lead 1', 'Lead 2']);
        await expect(column(page, 'Pitched').getByRole('heading')).toHaveText('Pitched4');
    });

    test('a column that was still loading comes in', async ({ page, api }) => {
        const server = new LeadServer(api, some());
        const late = held(() => recorded('get-pipeline/success'));
        api.on(READ, async (request) => {
            if (request.url().includes('stage=active')) await late.answer();
            return server.list(request);
        });
        await openBoard(page);
        await expect(cards(page, 'Pitched')).toHaveCount(3);
        await pick(page, 2);
        await expect(column(page, 'Active')).toHaveCount(0);
        late.release();
        await expect(cards(page, 'Active')).toHaveText(['Lead 5']);
        await expect(page.locator('[data-dock]')).toBeVisible();
        await carryTo(page, 2, 'Active');
        await page.mouse.up();
        await expect(cards(page, 'Active')).toHaveText(['Lead 2', 'Lead 5']);
    });

    test('a refusal for another card waits with its place, and says so', async ({ page, api }) => {
        const server = new LeadServer(api, some());
        const late = held(() => recorded('post-login/rate-limited'));
        api.on(MOVE, (request) => (request.url().includes(leadId(1)) ? late.answer() : server.move(request)));
        await openBoard(page);
        await drag(page, 1, 'Active');
        await expect(cards(page, 'Active')).toHaveText(['Lead 1', 'Lead 5']);
        await pick(page, 2);
        late.release();
        await expect(message(page)).toContainText('Lead 1 was not moved');
        await page.waitForTimeout(300);
        await expect(cards(page, 'Active')).toHaveText(['Lead 1', 'Lead 5']);
        await carryTo(page, 2, 'Negotiating');
        await page.mouse.up();
        await expect(cards(page, 'Pitched')).toHaveText(['Lead 1', 'Lead 3']);
        await expect(cards(page, 'Negotiating')).toHaveText(['Lead 2', 'Lead 4']);
        await expect(message(page)).toContainText('Lead 2 moved to Negotiating.');
        await expect(message(page)).toContainText('Lead 1 was not moved');
    });

    test('that someone else changed: it is sent with the version that was seen', async ({ page, api }) => {
        const server = new LeadServer(api, some());
        await openBoard(page);
        await pick(page, 2);
        server.change(leadId(2), { stage: 'onboarded', version: 5 });
        const from = api.requests.length;
        await reconnect(page);
        await expect.poll(() => reads(api, from).length).toBe(6);
        await carryTo(page, 2, 'Active');
        await page.mouse.up();
        await expect(message(page)).toContainText('It was changed in the meantime. Its stage is now Onboarded.');
        await expect(cards(page, 'Onboarded')).toHaveText(['Lead 2']);
        expect(bodyOf(api.sent(MOVE)[0])).toEqual({ stage: 'active', version: 1 });
    });

    test('that someone else deleted: it stays until the drop, and then the focus goes on', async ({ page, api }) => {
        const server = new LeadServer(api, some());
        await openBoard(page);
        await pick(page, 2);
        server.leads = server.leads.filter(({ id }) => id !== leadId(2));
        const from = api.requests.length;
        await reconnect(page);
        await expect.poll(() => reads(api, from).length).toBe(6);
        await carryTo(page, 2, 'Active');
        await page.mouse.up();
        await expect(message(page)).toContainText('It is no longer here. Someone may have deleted it.');
        await expect(cards(page, 'Pitched')).toHaveText(['Lead 1', 'Lead 3']);
        await expect(cards(page, 'Active')).toHaveText(['Lead 5']);
        // The next card where it stood last, which is the column that it was dropped on.
        await expect(page.getByRole('link', { name: 'Lead 5', exact: true })).toBeFocused();
    });

    test('Back leaves the drag, and nothing is sent', async ({ page, api }) => {
        new LeadServer(api, some());
        await openBoard(page);
        await goInApp(page, `${LEADS}?q=Lead`);
        await expect(page.getByRole('searchbox')).toHaveValue('Lead');
        await expect(cards(page, 'Pitched')).toHaveCount(3);
        await pick(page, 2);
        await page.goBack();
        await expect(page).toHaveURL(LEADS);
        await expect(page.locator('[data-dock]')).toHaveCount(0);
        const box = (await column(page, 'Active').boundingBox())!;
        await page.mouse.move(box.x + 50, box.y + 100, { steps: 4 });
        await page.mouse.up();
        await expect(cards(page, 'Pitched')).toHaveText(['Lead 1', 'Lead 2', 'Lead 3']);
        expect(api.sent(MOVE)).toHaveLength(0);
    });
});

test.describe('after a move', () => {
    /** Leads 1 to 24 are pitched, and the page has to scroll. */
    const many = () => [
        ...Array.from({ length: 24 }, (_, index) => make(index + 1, 'pitched')),
        make(40, 'active'),
        make(41, 'onboarded'),
    ];

    for (const how of ['mouse', 'menu'] as const) {
        test(`the page follows the card, with the ${how}`, async ({ page, api }) => {
            new LeadServer(api, many());
            await openBoard(page);
            await rowOf(page, 22).scrollIntoViewIfNeeded();
            await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(400);
            if (how === 'menu') {
                await moveTo(page, 22, 'Active');
            } else {
                await pick(page, 22);
                const box = (await column(page, 'Active').boundingBox())!;
                await page.mouse.move(box.x + 60, 450, { steps: 8 });
                await expect(said(page, 'Lead 22 is over Active.')).toBeAttached();
                await page.mouse.up();
            }
            const card = page.getByRole('link', { name: 'Lead 22', exact: true });
            await expect(cards(page, 'Active')).toHaveText(['Lead 22', 'Lead 40']);
            await expect(card).toBeInViewport({ ratio: 1 });
            await expect(how === 'menu' ? moveButton(page, 22) : card).toBeFocused();
        });
    }

    for (const how of ['a conflict', 'an unclear answer'] as const) {
        test(`the card stands where it is now after ${how}, while the columns load again`, async ({ page, api }) => {
            const server = new LeadServer(api, some());
            await openBoard(page);
            server.change(leadId(2), { stage: 'onboarded' });
            if (how === 'an unclear answer') {
                api.on(MOVE, () => ({ status: 504, headers: { 'content-type': 'text/html' }, body: '' }));
            }
            const late = held(() => recorded('get-pipeline/success'));
            api.on(READ, async (request) => {
                await late.answer();
                return server.list(request);
            });
            await drag(page, 2, 'Active');
            await expect(message(page)).toContainText('Its stage is now Onboarded.');
            await expect(cards(page, 'Onboarded')).toHaveText(['Lead 2']);
            await expect(column(page, 'Onboarded').getByRole('heading')).toHaveText('Onboarded1');
            await expect(cards(page, 'Active')).toHaveText(['Lead 5']);
            await expect(cards(page, 'Pitched')).toHaveText(['Lead 1', 'Lead 3']);
            const card = page.getByRole('link', { name: 'Lead 2', exact: true });
            await expect(card).toBeFocused();
            const from = reads(api).length;
            late.release();
            await expect.poll(() => page.getByRole('main').getByText('Updating…').count()).toBe(0);
            expect(reads(api).length).toBe(from);
            await expect(cards(page, 'Onboarded')).toHaveText(['Lead 2']);
            await expect(card).toBeFocused();
        });
    }

    test('a message that comes during a drag stands above the two ends', async ({ page, api }) => {
        const server = new LeadServer(api, some());
        const late = slowMoves(api, server);
        await openBoard(page);
        await moveTo(page, 1, 'Active');
        await expect(page.getByRole('menu')).toHaveCount(0);
        await pick(page, 3);
        late.release();
        await expect(message(page)).toContainText('Lead 1 moved to Active.');
        const top = (await page.locator('[data-dock]').boundingBox())!.y;
        await expect
            .poll(async () => {
                const box = (await message(page).boundingBox())!;
                return box.y + box.height;
            })
            .toBeLessThanOrEqual(top);
        await page.keyboard.press('Escape');
        await page.mouse.up();
    });
});

test('a large amount is not broken in the middle at 1024 px', async ({ page, api }) => {
    new LeadServer(api, [
        make(1, 'pitched', { value_minor: '123456789000' }),
        make(2, 'pitched', { value_minor: '999999999999999999' }),
    ]);
    await openBoard(page);
    await page.setViewportSize({ width: 1024, height: 800 });
    const amount = rowOf(page, 1).getByText('₱1,234,567,890');
    const lines = () =>
        amount.evaluate((element) => {
            const range = document.createRange();
            range.selectNodeContents(element);
            return new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size;
        });
    // Until the letters of the app are there, others stand for them, and those can be wider.
    await page.evaluate(() => document.fonts.ready);
    await expect.poll(lines).toBe(1);
    // One that has no room even in a line of its own stays in its card.
    const huge = rowOf(page, 2).getByText('₱9,999');
    const over = await huge.evaluate(
        (element) => element.scrollWidth - element.clientWidth + element.getBoundingClientRect().right,
    );
    const card = (await rowOf(page, 2).boundingBox())!;
    expect(over).toBeLessThanOrEqual(card.x + card.width);
    expect((await huge.boundingBox())!.x).toBeGreaterThan(card.x);
    await expectFits(page);
    await expectSound(page);
});

test('nothing moves under an open menu on the board', async ({ page, api }) => {
    const server = new LeadServer(api, some());
    await openBoard(page);
    await moveButton(page, 2).click();
    await expect(page.getByRole('menu')).toBeVisible();
    server.change(leadId(3), {});
    const from = api.requests.length;
    await refresh(page);
    await expect.poll(() => reads(api, from).length).toBe(6);
    await page.waitForTimeout(400);
    await expect(cards(page, 'Pitched')).toHaveText(['Lead 1', 'Lead 2', 'Lead 3']);
    await page.keyboard.press('Escape');
    await expect(cards(page, 'Pitched')).toHaveText(['Lead 3', 'Lead 1', 'Lead 2']);
});

test('after a move here the cards keep their places, and any other refresh brings the order of Laravel', async ({
    page,
    api,
}) => {
    const server = new LeadServer(api, some());
    await openBoard(page);
    // A new activity that nobody here has seen, and a new fact that proves the read.
    server.change(leadId(3), {});
    server.leads = server.leads.map((lead) =>
        lead.id === leadId(1) ? { ...lead, next_action_due: '2026-01-08T09:00:00+00:00' } : lead,
    );
    await drag(page, 2, 'Active');
    await expect(message(page)).toContainText('Lead 2 moved to Active.');
    await expect(rowOf(page, 1)).toContainText('2 days late');
    await expect(cards(page, 'Pitched')).toHaveText(['Lead 1', 'Lead 3']);
    await expect(cards(page, 'Active')).toHaveText(['Lead 2', 'Lead 5']);
    await refresh(page);
    await expect(cards(page, 'Pitched')).toHaveText(['Lead 3', 'Lead 1']);
});

test('a lead that two columns know stands only where it is now', async ({ page, api }) => {
    const server = new LeadServer(api, [
        make(1, 'negotiating'),
        ...Array.from({ length: 26 }, (_, index) => make(index + 2, 'pitched')),
    ]);
    await openBoard(page);
    await expect(cards(page, 'Negotiating')).toHaveText(['Lead 1']);
    // Someone moved it. Only the next page of the other column has it.
    server.change(leadId(1), { stage: 'pitched', last_activity_at: '2026-01-10T09:00:00+00:00' });
    await page.getByRole('button', { name: /more in Pitched$/ }).click();
    await expect(cards(page, 'Pitched')).toHaveCount(27);
    await expect(rowOf(page, 1)).toHaveCount(1);
    await expect(cards(page, 'Negotiating')).toHaveCount(0);
    await expect(column(page, 'Negotiating').getByRole('heading')).toHaveText('Negotiating0');
});

test('says so if the code of the board does not load, and offers to load the page again', async ({ page, api }) => {
    new LeadServer(api, some());
    api.expectedErrors = /./;
    await page.route(/assets\/board-[^/]*\.js$/, (route) => route.abort());
    await wide(page);
    await page.goto(LEADS);
    await expect(heading(page, 'This page could not be shown')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reload page' })).toBeVisible();
});

test('a column that does not load says so, and the others stay', async ({ page, api }) => {
    const server = new LeadServer(api, some());
    let works = false;
    api.on(READ, (request) =>
        !works && request.url().includes('stage=negotiating')
            ? recorded('post-login/rate-limited')
            : server.list(request),
    );
    await openBoard(page);
    const region = page.getByRole('region', { name: 'Negotiating', exact: true });
    await expect(region.getByRole('alert')).toContainText('Not loaded');
    await expect(cards(page, 'Pitched')).toHaveCount(3);
    await expectSound(page);
    works = true;
    await region.getByRole('button', { name: 'Try again' }).click();
    await expect(cards(page, 'Negotiating')).toHaveText(['Lead 4']);
    await expect(heading(page, 'Leads')).toBeFocused();

    // An update that fails keeps the cards.
    works = false;
    await refresh(page);
    await expect(page.getByText('The list could not be updated')).toBeVisible();
    await expect(cards(page, 'Negotiating')).toHaveText(['Lead 4']);
    works = true;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByText('The list could not be updated')).toHaveCount(0);
});

test.describe('adding a lead over the board', () => {
    /** The id that the recorded answer to a new lead has. */
    const NEW = '00000000-0000-4000-8000-000000000002';
    const addLink = (page: Page) => page.getByRole('main').getByRole('link', { name: 'Add a lead' });

    function start(api: FakeApi) {
        const server = new LeadServer(api, some());
        api.on('POST /pipeline', (request) => {
            const { brand_name } = bodyOf(request) as { brand_name: string };
            const last_activity_at = '2026-01-10T11:30:00+00:00';
            server.leads = [...server.leads, make(9, 'lead', { id: NEW, brand_name, last_activity_at })];
            return recorded('post-pipeline/success');
        });
    }

    for (const from of ['the board', 'the page of a lead'] as const) {
        test(`from ${from}: the new lead stands in its column, and "← Leads" leads to it`, async ({ page, api }) => {
            start(api);
            await openBoard(page);
            await expect(column(page, 'Lead')).toHaveAccessibleName('Lead, 0');
            if (from === 'the board') {
                await addLink(page).click();
            } else {
                await page.getByRole('link', { name: 'Lead 4' }).click();
                await expect(heading(page, 'Lead 4')).toBeVisible();
                await page.getByRole('button', { name: 'New' }).click();
                await page.getByRole('menuitem', { name: 'Add a lead' }).click();
            }
            await addDialog(page).getByLabel('Brand name').fill('Dune Studio');
            // The check of the name has been asked, so it is not counted below.
            await expect.poll(() => reads(api)).toContain('GET ?q=Dune+Studio&sort=added');
            const before = api.requests.length;
            await page.keyboard.press('Enter');
            await expect(heading(page, 'Dune Studio')).toBeFocused();
            await expect(message(page)).toContainText('Dune Studio is added.');
            const back = page.getByRole('main').getByRole('link', { name: 'Leads', exact: true });
            await expect(back).toHaveAttribute('href', LEADS);
            await back.click();
            await expect(page).toHaveURL(LEADS);
            await expect(cards(page, 'Lead')).toHaveText(['Dune Studio']);
            await expect(column(page, 'Lead')).toHaveAccessibleName('Lead, 1');
            await expect(cards(page, 'Lead')).toBeFocused();
            await expect(message(page)).toHaveCount(0);

            // A board is six lists: all leads for the numbers, and one for each column. Behind the dialog they are read
            // at once. Those that the page of the lead breaks off are read when the board is shown again.
            await page.waitForTimeout(300);
            const traffic = trafficOf(api, before);
            const lists = [
                'list',
                ...['lead', 'pitched', 'negotiating', 'onboarded', 'active'].map((s) => `?stage=${s}`),
            ];
            for (const list of lists) {
                const count = traffic.filter((entry) => entry === `GET ${list}`).length;
                expect(count, list).toBeGreaterThanOrEqual(1);
                expect(count, list).toBeLessThanOrEqual(from === 'the board' ? 2 : 1);
            }
            expect(traffic.filter((entry) => !lists.includes(entry.replace('GET ', '')))).toEqual([
                'POST list',
                'GET 2',
            ]);
        });
    }

    test('nothing can be picked up through the dialog, and the focus returns to the button', async ({ page, api }) => {
        start(api);
        await openBoard(page);
        // This one stands beside the dialog.
        const box = (await rowOf(page, 5).boundingBox())!;
        await addLink(page).click();
        const name = addDialog(page).getByLabel('Brand name');
        await expect(name).toBeFocused();
        await expectAccessible(page);
        // Keys belong to the form.
        for (const key of ['Space', 'ArrowRight', 'Space']) await page.keyboard.press(key);
        // A press outside counts once it cannot be the second one of a double click.
        await page.waitForTimeout(600);
        await page.mouse.move(box.x + 20, box.y + 15);
        await page.mouse.down();
        await page.mouse.move(box.x - 50, box.y + 60, { steps: 8 });
        await page.mouse.move(box.x - 100, box.y + 60, { steps: 4 });
        await expect(page.locator('[data-dock]')).toHaveCount(0);
        await expect(said(page, 'picked up')).toHaveCount(0);
        await page.mouse.up();
        await page.keyboard.press('Escape');
        await expect(addDialog(page)).toHaveCount(0);
        await expect(addLink(page)).toBeFocused();
        await expect(page).toHaveURL(LEADS);
        expect(api.sent(MOVE)).toEqual([]);

        // And afterwards the board works as before.
        await drag(page, 1, 'Negotiating');
        await expect(cards(page, 'Negotiating').first()).toHaveText('Lead 1');
        await expect.poll(() => api.sent(MOVE).length).toBe(1);
    });
});

test.describe('one stage at a time on a narrow screen', () => {
    test.beforeEach(({ page }) => page.setViewportSize({ width: 390, height: 844 }));

    test('starts with the first stage that has a lead, and steps to its neighbours', async ({ page, api }) => {
        new LeadServer(api, some());
        await page.goto(LEADS);
        await expect(page.locator('[data-row] a')).toHaveText(['Lead 1', 'Lead 2', 'Lead 3']);
        await expect(page).toHaveURL(LEADS);
        // Not the other columns, and not what drags.
        expect(reads(api)).toEqual(['GET list', 'GET ?stage=pitched']);
        await expect(summary(page)).toHaveText('5 open leads worth €100 and ₱300. 1 lost.');
        await expect(page.getByRole('combobox', { name: 'Stage' })).toHaveText('Pitched (3)');
        await expect(page.getByRole('combobox', { name: 'Order' })).toHaveCount(0);
        await expect(grip(page, 1)).toHaveCount(0);
        await expectSound(page);

        const next = page.getByRole('button', { name: /^Next stage/ });
        await page.getByRole('button', { name: 'Next stage: Negotiating' }).click();
        await expect(page).toHaveURL(`${LEADS}?stage=negotiating`);
        await expect(page.locator('[data-row] a')).toHaveText(['Lead 4']);
        await expect(next).toBeFocused();
        await next.click();
        await expect(page.getByText('Leads that you move to Onboarded appear here.')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Clear', exact: true })).toHaveCount(0);
        await expectAccessible(page);
        await page.getByRole('combobox', { name: 'Stage' }).click();
        await page.getByRole('option', { name: 'Lost (1)' }).click();
        await expect(page.locator('[data-row] a')).toHaveText(['Lead 6']);
        await expect(next).toHaveAttribute('aria-disabled', 'true');
    });

    test('shows the name, the value and the next action, and no activity', async ({ page, api }) => {
        new LeadServer(api, [make(1, 'pitched', { next_action_due: '2026-01-08T09:00:00+00:00' })]);
        await page.goto(LEADS);
        await expect(rowOf(page, 1)).toContainText('2 days late');
        await expect(rowOf(page, 1)).toContainText('₱100');
        await expect(page.getByRole('main')).not.toContainText('Last activity');
        await page.getByRole('link', { name: 'Table', exact: true }).click();
        await expect(rowOf(page, 1)).toContainText('Last activity');
    });

    test('has the new lead when the person comes back from it', async ({ page, api }) => {
        const NEW = '00000000-0000-4000-8000-000000000002';
        const server = new LeadServer(api, some());
        api.on('POST /pipeline', () => {
            const last_activity_at = '2026-01-10T11:30:00+00:00';
            server.leads = [...server.leads, make(9, 'lead', { id: NEW, brand_name: 'Dune Studio', last_activity_at })];
            return recorded('post-pipeline/success');
        });
        await page.goto(LEADS);
        await expect(page.locator('[data-row] a')).toHaveText(['Lead 1', 'Lead 2', 'Lead 3']);
        await page.getByRole('main').getByRole('link', { name: 'Add a lead' }).click();
        await addDialog(page).getByLabel('Brand name').fill('Dune Studio');
        await page.keyboard.press('Enter');
        await expect(heading(page, 'Dune Studio')).toBeFocused();
        await page.getByRole('main').getByRole('link', { name: 'Leads', exact: true }).click();
        await expect(page.getByRole('combobox', { name: 'Stage' })).toHaveText('Lead (1)');
        await expect(page.locator('[data-row] a')).toHaveText(['Dune Studio']);
        await expect(page.locator('[data-row] a')).toBeFocused();
        await expect(page).toHaveURL(LEADS);
    });

    test('keeps its stage when someone else added a lead meanwhile', async ({ page, api }) => {
        const server = new LeadServer(api, some());
        await page.goto(LEADS);
        await page.getByRole('link', { name: 'Lead 2' }).click();
        await expect(heading(page, 'Lead 2')).toBeVisible();
        server.leads = [...server.leads, make(9, 'lead')];
        // The numbers are old now, so they are read again.
        await page.clock.setFixedTime(Date.now() + 120_000);
        await page.getByRole('main').getByRole('link', { name: 'Leads', exact: true }).click();
        await expect(page.getByText('6 open leads')).toBeVisible();
        await expect(page.getByRole('combobox', { name: 'Stage' })).toHaveText('Pitched (3)');
        await expect(page.getByRole('link', { name: 'Lead 2' })).toBeFocused();
    });

    test('says nothing about a list that the lead left', async ({ page, api }) => {
        new LeadServer(api, some());
        await page.goto(`${LEADS}?stage=pitched`);
        await moveTo(page, 2, 'Active');
        await expect(message(page)).toContainText('Lead 2 moved to Active.');
        await expect(message(page)).not.toContainText('no longer shown');
    });

    test('moves with the menu, and stays at the stage that got empty', async ({ page, api }) => {
        const server = new LeadServer(api, [make(1, 'pitched'), make(2, 'active')]);
        const late = slowMoves(api, server);
        await page.goto(LEADS);
        await moveTo(page, 1, 'Active');
        await expect(page.getByText('Leads that you move to Pitched appear here.')).toBeVisible();
        await expect(heading(page, 'Leads')).toBeFocused();
        await expect(page.getByRole('combobox', { name: 'Stage' })).toHaveText('Pitched (0)');
        late.release();
        await expect(message(page)).toContainText('Lead 1 moved to Active.');
        await expect(page.getByText('Leads that you move to Pitched appear here.')).toBeVisible();
        await page.getByRole('button', { name: 'Move back: Lead 1' }).click();
        await expect(page.locator('[data-row] a')).toHaveText(['Lead 1']);
    });

    test('never shows the leads of all stages, also not faded', async ({ page, api }) => {
        const server = new LeadServer(api, some());
        // Every frame counts, also the first one.
        await page.addInitScript(() => {
            const drawn: string[] = [];
            Object.assign(window, { drawn });
            const look = () => {
                const now = [...document.querySelectorAll('[data-row] a')].map((name) => name.textContent).join(', ');
                if (now && now !== drawn.at(-1)) drawn.push(now);
                requestAnimationFrame(look);
            };
            look();
        });
        const drawn = () => page.evaluate(() => (window as unknown as { drawn: string[] }).drawn);
        const PITCHED = 'Lead 1, Lead 2, Lead 3';
        await page.goto(LEADS);
        await expect.poll(drawn).toEqual([PITCHED]);
        // The stage of the new filter is not known before the list of all stages has come.
        const late = held(() => recorded('get-pipeline/success'));
        api.on(READ, async (request) => {
            const answer = server.list(request);
            if (request.url().includes('stage=negotiating')) await late.answer();
            return answer;
        });
        await page.getByRole('searchbox').fill('Lead 4');
        await expect.poll(() => reads(api).at(-1)).toContain('stage=negotiating');
        late.release();
        await expect.poll(drawn).toEqual([PITCHED, 'Lead 4']);
        await page.getByRole('button', { name: 'Next stage: Onboarded' }).click();
        await expect(page).toHaveURL(/stage=onboarded/);
        await page.getByRole('searchbox').fill('');
        await expect(page).toHaveURL(`${LEADS}?stage=onboarded`);
        await page.getByRole('button', { name: 'Previous stage: Negotiating' }).click();
        await page.getByRole('button', { name: 'Previous stage: Pitched' }).click();
        await expect.poll(async () => (await drawn()).at(-1)).toBe(PITCHED);
        expect((await drawn()).filter((names) => ![PITCHED, 'Lead 4'].includes(names))).toEqual([]);
    });

    test('says when nothing matches, and keeps the search in the next stage', async ({ page, api }) => {
        new LeadServer(api, some());
        await page.goto(`${LEADS}?q=Lead 4`);
        await expect(page.locator('[data-row] a')).toHaveText(['Lead 4']);
        await page.getByRole('searchbox').fill('zebra');
        await expect(page.getByRole('heading', { name: 'No lead matches' })).toBeVisible();
    });
});

test('long names, large amounts and many currencies fit', async ({ page, api }) => {
    new LeadServer(
        api,
        some().map((lead, index) => ({
            ...lead,
            brand_name: index % 2 ? LONG.word.slice(0, 160) : LONG.text.slice(0, 160),
            value_minor: '999999999999999999',
            currency: ['USD', 'EUR', 'PHP'][index % 3]!,
        })),
    );
    await openBoard(page);
    await expectFits(page);
    await expect(page.getByRole('main')).toBeVisible();
});

test('forced colours keep the columns and the target visible', async ({ page, api }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    new LeadServer(api, some());
    await openBoard(page);
    await pick(page, 2);
    await carryTo(page, 2, 'Active');
    const outline = (stage: string) =>
        column(page, stage).evaluate((element) => {
            const { outlineColor, outlineStyle } = getComputedStyle(element);
            return `${outlineStyle} ${outlineColor}`;
        });
    expect(await outline('Active')).not.toBe(await outline('Lead'));
    await page.keyboard.press('Escape');
    await page.mouse.up();
});
