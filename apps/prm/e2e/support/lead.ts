import AxeBuilder from '@axe-core/playwright';
import type { Page, Request } from '@playwright/test';
import { leadRecord, type LeadDetail } from '../../src/features/leads/api/schemas';
import { sessionContext, type Workspace } from '../../src/lib/contracts/session';
import { recorded, WORKSPACE, type Recorded } from '../../test/support/recorded';
import { expect, type FakeApi } from './api';

/** The lead of `get-pipeline-entry/success`. */
export const LEAD = '00000000-0000-4000-8000-000000000001';
export const LEADS_PAGE = `/w/${WORKSPACE}/leads`;
export const NEW_PAGE = `${LEADS_PAGE}/new`;
export const LEAD_PAGE = `${LEADS_PAGE}/${LEAD}`;

/** A recorded lead with other values. The schema of the app checks that Laravel could have sent it. */
export function leadWith(changes: Partial<LeadDetail>, canWrite = true): Recorded {
    const answer = recorded('get-pipeline-entry/success');
    const body = leadRecord.parse(answer.body);
    return { ...answer, body: leadRecord.parse({ ...body, canWrite, entry: { ...body.entry, ...changes } }) };
}

/** Answers with the lead as it is at that moment. Change it with `set`. */
export function serveLead(api: FakeApi, start: Partial<LeadDetail> = {}) {
    let changes = start;
    api.on('GET /pipeline/*', () => leadWith(changes));
    return { set: (next: Partial<LeadDetail>) => (changes = { ...changes, ...next }) };
}

/** The recorded session with another role in the workspace. */
export function sessionAs(role: Workspace['role']): Recorded {
    const answer = recorded('get-session-context/success');
    const body = sessionContext.parse(answer.body);
    return { ...answer, body: { ...body, workspace: { ...body.workspace, role } } };
}

/** Holds an answer back until `release` is called. */
export function held(answer: Recorded) {
    let release = () => {};
    const open = new Promise<void>((resolve) => (release = resolve));
    return { answer: async () => (await open, answer), release: () => release() };
}

/** Goes to another address without loading the app anew, so that Back returns to this one. */
export const goInApp = (page: Page, address: string) =>
    page.evaluate((to) => {
        const index = (window.history.state as { __TSR_index: number }).__TSR_index + 1;
        window.history.pushState({ __TSR_index: index, __TSR_key: to, key: to }, '', to);
    }, address);

export const bodyOf = (request: Request | undefined) => request?.postDataJSON() as Record<string, unknown>;

export async function expectAccessible(page: Page) {
    // Colours are only right when a layer or a row has come in. A spinner never ends, and one that is cancelled is over.
    await page.evaluate(() => {
        const ending = document
            .getAnimations()
            .filter(({ effect }) => effect?.getComputedTiming().endTime !== Infinity);
        return Promise.all(ending.map((animation) => animation.finished.catch(() => {})));
    });
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)])).toEqual([]);
}

/** Nothing scrolls sideways, on this device and in a narrow window. */
export async function expectFits(page: Page) {
    const phone = (page.viewportSize()?.width ?? 0) < 600;
    for (const width of phone ? [390] : [1440, 1024, 390]) {
        await page.setViewportSize({ width, height: 844 });
        await page.evaluate(() => document.fonts.ready);
        await expect
            .poll(() => page.evaluate(() => document.documentElement.scrollWidth), `the page at ${width} px`)
            .toBeLessThanOrEqual(width);
    }
}

/** The dialog that adds a lead. */
export const addDialog = (page: Page) => page.getByRole('dialog', { name: /^Add a (lead|client)$/ });
export const addButton = (page: Page) => addDialog(page).getByRole('button', { name: /^Add (lead|client)$/ });

/** Opens the dialog through an old link, which leads to the list. */
export async function openAdd(page: Page) {
    await page.goto(NEW_PAGE);
    await expect(addDialog(page).getByRole('textbox').first()).toBeFocused();
    await expect(page).toHaveURL(LEADS_PAGE);
}

export async function unfold(page: Page) {
    const more = addDialog(page).getByRole('button', { name: 'Value, next action, contact and notes' });
    if ((await more.getAttribute('aria-expanded')) === 'false') await more.click();
}

/** A name without a place to break, a text with one, and more. */
export const LONG = {
    word: 'Donaudampfschifffahrtsgesellschaft'.repeat(4),
    text: 'A sentence that goes on and on. '.repeat(60),
};
