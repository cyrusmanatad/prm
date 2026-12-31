// What a person does and sees in the browser. All of it goes through the user interface.
import { createHmac } from 'node:crypto';
import { expect as base } from '@playwright/test';
import { orgs, password, run, sql, totp, users } from './stack.mjs';

/** A real Laravel with several tabs needs longer than the five seconds that suit recorded answers. */
export const expect = base.configure({ timeout: 15_000 });

export const PORT = Number(process.env.PRM_TEST_PORT ?? 3154);
export const app = `http://localhost:${PORT}`;
/** The leads of a workspace, by its name in run.py or by its ID. */
export const leads = (org) => `${app}/w/${orgs[org] ?? org}/leads`;
/** The same list as a table. By itself it opens as a board. */
export const table = (org) => `${leads(org)}?view=table`;
export const isPhone = (page) => page.viewportSize().width < 768;

export function code(name) {
    sql(`UPDATE users SET admin_totp_counter=NULL WHERE id=${users[name]}`); // a code works once, and these come faster
    const bits = [...totp]
        .map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0'))
        .join('');
    const key = Buffer.from(bits.match(/.{8}/g).map((byte) => parseInt(byte, 2)));
    const time = Buffer.alloc(8);
    time.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
    const digest = createHmac('sha1', key).update(time).digest();
    const number = digest.readUInt32BE(digest[19] & 15) & 0x7fffffff;
    return String(number % 1_000_000).padStart(6, '0');
}

export const heading = (page, name) => page.getByRole('heading', { level: 1, name });
export const refocus = (page) =>
    page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));

export async function sendPassword(page, name, secret = password) {
    await page.getByLabel('Email address').fill(`${name}-${run}@example.test`);
    await page.getByLabel('Password').fill(secret);
    await page.getByRole('button', { name: 'Sign in' }).click();
}

export async function signIn(page, name, guarded = false) {
    await sendPassword(page, name);
    if (!guarded) return;
    await expect(heading(page, 'Authenticator check')).toBeVisible();
    await page.getByLabel('Authenticator code').fill(code(name));
    await page.getByRole('button', { name: 'Verify and continue' }).click();
}

/** Opens an address as someone who is not signed in yet. */
export async function enter(context, name, address) {
    const page = await context.newPage();
    await page.goto(address);
    await signIn(page, name);
    // The address of the form opens a dialog, which hides the header from assistive technology.
    const header = page.getByRole('button', { name: /^Workspace:/, includeHidden: true });
    await expect(header.filter({ visible: true })).toBeVisible();
    return page;
}

export async function signOut(page, name) {
    if (isPhone(page)) {
        await page.getByRole('button', { name: 'More' }).click();
        await page.getByRole('button', { name: 'Sign out' }).click();
    } else {
        await page.getByRole('button', { name: `Account: ${name}` }).click();
        await page.getByRole('menuitem', { name: 'Sign out' }).click();
    }
}

export async function expectOpen(page, org) {
    await expect(page).toHaveURL(leads(org));
    await expect(page).toHaveTitle(`Leads · Workspace ${org} · WeavDash`);
}

export async function switchTo(page, org) {
    await page.getByRole('button', { name: /^Workspace:/ }).click();
    await page.getByRole('menuitemradio', { name: `Workspace ${org}` }).click();
}

/** While a dialog is open, the header cannot be reached, but the command menu opens over it. */
export async function switchByKeyboard(page, org) {
    await page.keyboard.press('ControlOrMeta+k');
    await page.getByRole('combobox', { name: 'Go to or create' }).fill(`Workspace ${org}`);
    await page.getByRole('option', { name: `Workspace ${org}` }).click();
}

/** Asks the real API from the page, with its cookies. */
export const status = (page, path, org) =>
    page.evaluate(
        async ([address, id]) => {
            const answer = await fetch(address, { headers: { Accept: 'application/json', 'X-Workspace-Id': id } });
            await answer.text();
            return answer.status;
        },
        [`/api/app${path}`, orgs[org] ?? org],
    );

/** Chooses the board or the table. */
export const view = (page, name) => page.getByRole('navigation', { name: 'View' }).getByRole('link', { name }).click();

/** The way back to the list that stands in a page. */
export const backToList = (page, name = 'Leads') =>
    page.getByRole('main').getByRole('link', { name, exact: true }).click();
export const question = (page) => page.getByRole('alertdialog');
export const sheet = (page) => page.getByRole('dialog', { name: /^Edit (lead|client)$/ });
export const notFound = (page) => heading(page, 'We could not find this lead');
/** The dialog that adds a lead, over whatever page is open. */
export const addDialog = (page) => page.getByRole('dialog', { name: /^Add a (lead|client)$/ });
export const add = (page) => addDialog(page).getByRole('button', { name: /^Add (lead|client)$/ });
export async function openAdd(page) {
    await page.getByRole('main').getByRole('link', { name: 'Add a lead' }).click();
    await expect(addDialog(page).getByLabel('Brand name')).toBeFocused();
}
export async function unfold(page) {
    const more = addDialog(page).getByRole('button', { name: 'Value, next action, contact and notes' });
    if ((await more.getAttribute('aria-expanded')) === 'false') await more.click();
}
export const save = (page) => sheet(page).getByRole('button', { name: 'Save changes' });
export const stageButton = (page, stage) => page.getByRole('button', { name: `Stage: ${stage}. Change it` });

/** The message about the last action. Screen readers get the same text beside it. */
export const expectMessage = (page, text) =>
    expect(page.locator('[data-message]').getByText(text).last()).toBeVisible();

export async function choose(page, field, option) {
    await page.getByRole('combobox', { name: field }).click();
    await page.getByRole('option', { name: option }).click();
    // The list fades out. Until then it takes the next press as one outside.
    await expect(page.getByRole('listbox')).toHaveCount(0);
}

export async function moveTo(page, from, to) {
    await stageButton(page, from).click();
    await page.getByRole('menuitemradio', { name: to, exact: true }).click();
    await expect(page.getByRole('menu')).toHaveCount(0);
}

export const row = (page, id) => page.locator(`[data-row="${id}"]`);
/** The button of a row in the list that opens the menu of the stages. */
export const menuButton = (page, id) => row(page, id).getByRole('button', { name: /^Move / });
export async function moveInList(page, id, to) {
    await menuButton(page, id).click();
    await page.getByRole('menuitemradio', { name: to, exact: true }).click();
    await expect(page.getByRole('menu')).toHaveCount(0);
}

export async function openEdit(page) {
    await page.getByRole('button', { name: 'Edit' }).click();
    await expect(sheet(page).getByLabel(/^(Brand|Client) name/)).toBeFocused();
}

export async function chooseStage(page, label) {
    if (isPhone(page))
        return choose(page, 'Stage', new RegExp(`^${label === 'All' ? 'All stages' : label} \\(\\d+\\)$`));
    const button = page
        .getByRole('group', { name: 'Stage' })
        .getByRole('button', { name: new RegExp(`^${label}\\s*\\d+$`) });
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
}

/** The leads on the screen, from the top, by ID. */
export const shown = (page) =>
    page.locator('[data-row]').evaluateAll((all) => all.map((row) => row.getAttribute('data-row')));
export const expectShown = (page, ids) => expect.poll(() => shown(page), 'the leads on the screen').toEqual(ids);

/** "Show more" until it is gone. Returns how often it was there. */
export async function showAll(page) {
    const more = page.getByRole('button', { name: 'Show more' });
    for (let pages = 1; ; pages++) {
        const { length } = await shown(page);
        if (!(await more.isVisible())) return pages;
        await more.click();
        await expect.poll(async () => (await shown(page)).length).toBeGreaterThan(length);
        await expect(page.getByRole('main').getByRole('button', { name: 'Show more', disabled: true })).toHaveCount(0);
    }
}
