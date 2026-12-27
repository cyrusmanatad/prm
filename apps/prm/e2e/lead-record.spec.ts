import { recorded, WORKSPACE } from '../test/support/recorded';
import { expect, test } from './support/api';
import {
    bodyOf,
    expectAccessible,
    expectFits,
    held,
    LEAD,
    LEAD_PAGE,
    LEADS_PAGE,
    leadWith,
    LONG,
    serveLead,
    sessionAs,
} from './support/lead';

// Nine hours ahead of UTC, so that a time in the wrong zone cannot go unnoticed.
test.use({ timezoneId: 'Asia/Tokyo' });
test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2026-01-20T03:00:00Z')));

const STAGE = `POST /pipeline/${LEAD}/stage`;
const UPDATE = `PATCH /pipeline/${LEAD}`;
const stageButton = /^Stage: /;

test('shows everything that is known about a lead', async ({ page, api }) => {
    api.on('GET /pipeline/*', 'get-pipeline-entry/success');
    await page.goto(LEAD_PAGE);
    await expect(page.getByRole('heading', { level: 1, name: 'Aster Coffee' })).toBeVisible();
    const main = page.getByRole('main');
    for (const text of [
        'Ana Cruz',
        '₱25,000',
        'Met at a fair.',
        'Asked for rates.',
        'Invited',
        'Campaign: Spring launch',
    ]) {
        await expect(main.getByText(text)).toBeVisible();
    }
    await expect(page.getByRole('link', { name: 'ana@example.test' })).toHaveAttribute(
        'href',
        'mailto:ana@example.test',
    );
    await expect(page.getByRole('button', { name: 'Stage: Negotiating. Change it' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'What comes next' })).toContainText('Sun 1 Feb 18:00');
    await expectAccessible(page);

    await page.getByRole('button', { name: 'Conversations' }).click();
    await expect(main.getByText('Added')).toHaveCount(0);
    await expect(main.getByText('Asked for rates.')).toBeVisible();
});

test('a lead with only a name says what is missing', async ({ page, api }) => {
    api.on('GET /pipeline/*', 'get-pipeline-entry/minimal');
    await page.goto(LEAD_PAGE);
    for (const text of ['No value yet', 'Nothing is planned.', 'Nothing is recorded yet.', 'Not started.']) {
        await expect(page.getByText(text)).toBeVisible();
    }
    await expectAccessible(page);
});

test('very long texts do not make the page scroll sideways', async ({ page, api }) => {
    api.on('GET /pipeline/*', () =>
        leadWith({
            brand_name: LONG.word,
            contact_name: LONG.word.slice(0, 120),
            contact_email: `${LONG.word}@example.test`,
            value_minor: '999999999999999999',
            notes: LONG.word + LONG.text,
            activities: [{ id: LEAD, kind: 'note', body: LONG.word, occurred_at: '2026-01-10T10:01:00+00:00' }],
            sharing: [
                {
                    brand_name: LONG.word,
                    paused: false,
                    registered_at: '2026-01-09T08:00:00+00:00',
                    campaign: { id: LEAD, title: LONG.word },
                },
            ],
        }),
    );
    await page.goto(LEAD_PAGE);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectFits(page);
    await page.getByRole('button', { name: stageButton }).click();
    await expect(page.getByRole('menu')).toBeVisible();
    await expectFits(page);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Edit' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expectFits(page);
});

test('missing, foreign and malformed IDs look the same', async ({ page, api }) => {
    const seen: string[] = [];
    for (const [answer, address] of [
        ['not-found', LEAD_PAGE],
        ['not-found-foreign', LEAD_PAGE],
        ['not-found', `${LEADS_PAGE}/not-an-id`],
        ['not-found', `${LEADS_PAGE}/%2E%2E%2Flogout`],
    ] as const) {
        api.on('GET /pipeline/*', `get-pipeline-entry/${answer}`);
        await page.goto(address);
        await expect(page.getByRole('heading', { level: 1, name: 'We could not find this lead' })).toBeVisible();
        seen.push(await page.getByRole('main').innerHTML());
    }
    expect(new Set(seen).size).toBe(1);
    expect(api.sent('GET /pipeline/*')).toHaveLength(2);
    await expectAccessible(page);
});

test('a viewer sees the lead without any action', async ({ page, api }) => {
    api.on('GET /pipeline/*', 'get-pipeline-entry/read-only');
    await page.goto(LEAD_PAGE);
    await expect(page.getByText('You can look at leads, but not change them')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Aster Coffee' })).toBeVisible();
    for (const name of [stageButton, /Edit/, /next action/i]) {
        await expect(page.getByRole('button', { name })).toHaveCount(0);
    }
    await expectAccessible(page);
});

test('moves a lead with the keyboard, and back with the new version', async ({ page, api }) => {
    const lead = serveLead(api);
    let version = 1;
    api.on(STAGE, (request) => {
        const { stage } = bodyOf(request) as { stage: 'active' };
        lead.set({ stage, version: (version += 1) });
        return recorded('post-pipeline-entry-stage/success');
    });
    await page.goto(LEAD_PAGE);
    await page.getByRole('button', { name: stageButton }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menuitemradio', { name: 'Negotiating' })).toBeChecked();
    await page.keyboard.press('o');
    await expect(page.getByRole('menuitemradio', { name: 'Onboarded' })).toBeFocused();
    await page.keyboard.press('Enter');

    const moved = page.getByRole('button', { name: 'Stage: Onboarded. Change it' });
    await expect(moved).toBeFocused();
    expect(bodyOf(api.sent(STAGE)[0])).toEqual({ stage: 'onboarded', version: 1 });
    await expect(page.getByText('This does not send the onboarding form.', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Move back' }).click();
    await expect(page.getByRole('button', { name: 'Stage: Negotiating. Change it' })).toBeVisible();
    expect(bodyOf(api.sent(STAGE)[1])).toEqual({ stage: 'negotiating', version: 2 });
    // One read when the page opened, and one after each write.
    expect(api.sent('GET /pipeline/*')).toHaveLength(3);
});

test('a move that comes too late changes nothing until the person decides', async ({ page, api }) => {
    const lead = serveLead(api);
    api.on(STAGE, 'post-pipeline-entry-stage/version-conflict');
    await page.goto(LEAD_PAGE);
    lead.set({ stage: 'lost', version: 7 });
    await page.getByRole('button', { name: stageButton }).click();
    await page.getByRole('menuitemradio', { name: 'Active' }).click();

    await expect(page.getByText('Someone else changed it first. Its stage is now Lost.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Stage: Lost. Change it' })).toBeVisible();
    expect(api.sent(STAGE)).toHaveLength(1);
    await expectAccessible(page);
    api.on(STAGE, 'post-pipeline-entry-stage/success');
    await page.getByRole('button', { name: 'Move to Active' }).click();
    await expect(page.getByText('Aster Coffee moved to Active.', { exact: true }).last()).toBeVisible();
    expect(bodyOf(api.sent(STAGE)[1])).toEqual({ stage: 'active', version: 7 });
});

test('a move without an answer is checked and never repeated', async ({ page, api }) => {
    const lead = serveLead(api);
    api.on(STAGE, () => {
        lead.set({ stage: 'active', version: 2 });
        // What a web server says when the application behind it does not answer in time.
        return { status: 504, headers: { 'content-type': 'text/html' }, body: '' };
    });
    await page.goto(LEAD_PAGE);
    await page.getByRole('button', { name: stageButton }).click();
    await page.getByRole('menuitemradio', { name: 'Active' }).click();
    await expect(page.getByText('We do not know whether Aster Coffee was moved')).toBeVisible();
    await expect(page.getByText('Its stage is now Active.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Stage: Active. Change it' })).toBeVisible();
    expect(api.sent(STAGE)).toHaveLength(1);
});

test('changes only the next action, in the local time zone', async ({ page, api }) => {
    const lead = serveLead(api);
    api.on(UPDATE, (request) => {
        lead.set({ next_action_due: bodyOf(request).next_action_due as string | null, version: 2 });
        return recorded('patch-pipeline-entry/success');
    });
    await page.goto(LEAD_PAGE);
    const menu = page.getByRole('button', { name: 'Change the next action' });
    await menu.click();
    await page.getByRole('menuitem', { name: 'Tomorrow' }).click();
    await expect(page.getByText('Next action set for Wed 21 Jan, 09:00.', { exact: true }).last()).toBeVisible();
    expect(bodyOf(api.sent(UPDATE)[0])).toEqual({
        brand_name: 'Aster Coffee',
        contact_name: 'Ana Cruz',
        contact_email: 'ana@example.test',
        notes: 'Met at a fair.',
        value_minor: '2500000',
        currency: 'PHP',
        next_action_due: '2026-01-21T00:00:00.000Z',
        version: 1,
    });

    await menu.click();
    await page.getByRole('menuitem', { name: 'Clear the next action' }).click();
    await expect(page.getByText('Nothing is planned.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'What comes next' })).toBeFocused();

    await page.getByRole('button', { name: 'Set the next action' }).click();
    const dialog = page.getByRole('dialog', { name: 'Set the next action' });
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog.getByLabel('Day and time')).toBeFocused();
    await expect(dialog.getByText('Choose a day and a time.')).toBeVisible();
    await dialog.getByLabel('Day and time').fill('2026-02-03T07:30');
    await expectAccessible(page);
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog).toHaveCount(0);
    expect(bodyOf(api.sent(UPDATE)[2]).next_action_due).toBe('2026-02-02T22:30:00.000Z');
});

test('a chosen day stays when someone else was first', async ({ page, api }) => {
    const lead = serveLead(api);
    api.on(UPDATE, 'patch-pipeline-entry/version-conflict');
    await page.goto(LEAD_PAGE);
    await page.getByRole('button', { name: 'Change the next action' }).click();
    await page.getByRole('menuitem', { name: 'Choose a day' }).click();
    const dialog = page.getByRole('dialog', { name: 'Change the next action' });
    await dialog.getByLabel('Day and time').fill('2026-02-03T07:30');
    lead.set({ notes: 'New notes', next_action_due: null, version: 5 });
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog.getByText('It has no next action now.')).toBeVisible();
    await expect(dialog.getByLabel('Day and time')).toHaveValue('2026-02-03T07:30');
    expect(api.sent(UPDATE)).toHaveLength(1);
    api.on(UPDATE, 'patch-pipeline-entry/success');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog).toHaveCount(0);
    expect(bodyOf(api.sent(UPDATE)[1])).toMatchObject({ notes: 'New notes', version: 5 });
});

test('a lead that could not be loaded can be tried again', async ({ page, api }) => {
    api.on('GET /pipeline/*', 'post-login/rate-limited');
    await page.goto(LEAD_PAGE);
    await expect(page.getByRole('heading', { level: 1, name: 'This lead could not be loaded' })).toBeVisible();
    await expect(page.getByText(/^Reference: /)).toBeVisible();
    await expectAccessible(page);
    api.on('GET /pipeline/*', 'get-pipeline-entry/success');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Aster Coffee' })).toBeVisible();
});

test('an answer from before a change of access changes nothing on the screen', async ({ page, api }) => {
    serveLead(api);
    const late = held(recorded('post-pipeline-entry-stage/success'));
    api.on(STAGE, late.answer);
    await page.goto(LEAD_PAGE);
    await page.getByRole('button', { name: stageButton }).click();
    await page.getByRole('menuitemradio', { name: 'Active' }).click();
    await expect.poll(() => api.sent(STAGE).length).toBe(1);

    // The session finds another role, which opens the workspace anew.
    api.on('GET /pipeline/*', 'get-pipeline-entry/read-only');
    api.on('GET /session/context', () => sessionAs('viewer'));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));
    await expect(page.getByText('You can look at leads, but not change them')).toBeVisible();
    const reads = api.sent('GET /pipeline/*').length;
    const answered = page.waitForResponse((response) => response.url().endsWith('/stage'));
    late.release();
    await answered;
    await page.evaluate(() => new Promise((next) => setTimeout(next, 300)));
    await expect(page.locator('[data-message]')).toHaveCount(0);
    expect(api.sent('GET /pipeline/*')).toHaveLength(reads);
    expect(api.sent(STAGE)[0]?.headers()['x-workspace-id']).toBe(WORKSPACE);
});
