import type { Page } from '@playwright/test';
import type { Message } from '../src/components/messages/messages';
import { WORKSPACE } from '../test/support/recorded';
import { Account, OTHER } from './support/account';
import { expect, test } from './support/api';
import { serveLead } from './support/lead';
import { expectSound, heading } from './support/page';

/** Served from its sources, because only there can a test call `showMessage` as a screen does. */
test.use({ baseURL: `http://localhost:${Number(process.env.PRM_TEST_PORT ?? 3101) + 100}` });

const LEADS = `/w/${WORKSPACE}/leads`;
const FILE = '/src/components/messages/messages.ts';

const show = (page: Page, message: Omit<Message, 'action'>, { undo = false, stays = false } = {}) =>
    page.evaluate(
        async ({ file, message, undo, stays }) => {
            const { showMessage } = (await import(file)) as typeof import('../src/components/messages/messages');
            const action = { label: 'Undo', run: () => (document.body.dataset.undone = 'yes') };
            showMessage(undo ? { ...message, action } : message, { stays });
        },
        { file: FILE, message, undo, stays },
    );
const main = (page: Page) => page.getByRole('navigation', { name: 'Main' });
const saved = (page: Page) => page.getByText('Aster was saved.').and(page.locator('p'));

test.beforeEach(async ({ page, api }) => {
    new Account(api);
    await page.goto(LEADS);
    await expect(heading(page, 'Leads')).toBeVisible({ timeout: 20_000 });
    // The sources come one by one, and Vite can load the page again when it finds a library that is new to it.
    await expect(page.locator('[data-row]').first()).toBeVisible({ timeout: 20_000 });
});

test('a message is shown and read out, runs its action once and gives the focus back', async ({ page }) => {
    const before = page.getByRole('button', { name: 'New' });
    await before.focus();
    await show(page, { kind: 'done', title: 'Aster was saved.' }, { undo: true });
    await expect(saved(page)).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('status').filter({ hasText: 'Aster was saved.' })).toBeAttached();
    await expect(before).toBeFocused();
    await expectSound(page);
    await page.getByRole('button', { name: 'Undo' }).focus();
    await page.keyboard.press('Enter');
    await expect(saved(page)).toHaveCount(0);
    await expect(before).toBeFocused();
    await expect(page.locator('body')).toHaveAttribute('data-undone', 'yes');

    await show(page, { kind: 'error', title: 'Aster could not be saved.' });
    await expect(page.getByRole('alert')).toContainText('Aster could not be saved.');
    await page.getByRole('button', { name: 'Dismiss' }).click();
    await expect(page.getByRole('alert')).toHaveCount(0);
});

test('a message that replaces another keeps the focus, and takes no press that was meant for the old one', async ({
    page,
}) => {
    await show(page, { kind: 'done', title: 'Aster was saved.' }, { undo: true });
    const undo = page.getByRole('button', { name: 'Undo' });
    await undo.focus();
    // The next one comes, and in the same moment the press that was on its way.
    await page.evaluate(async (file) => {
        const { showMessage } = (await import(file)) as typeof import('../src/components/messages/messages');
        const run = () => (document.body.dataset.undone = 'wrong');
        showMessage({ kind: 'done', title: 'Birch was saved.', action: { label: 'Undo', run } });
        await new Promise((next) => setTimeout(next, 50));
        const undo = [...document.querySelectorAll('button')].find(({ textContent }) => textContent === 'Undo')!;
        document.body.dataset.early = undo.getAttribute('aria-disabled') ?? 'no';
        undo.click();
    }, FILE);
    await expect(page.locator('p').filter({ hasText: 'Birch was saved.' })).toBeVisible();
    await expect(page.locator('body')).not.toHaveAttribute('data-undone');
    await expect(page.locator('body')).toHaveAttribute('data-early', 'true');
    await expect(page.locator('[data-message]')).toBeFocused();
    await expectSound(page);
    await page.keyboard.press('Tab');
    await expect(undo).toBeFocused();
    // Once it can have been read, the button works and says so.
    await expect(undo).not.toHaveAttribute('aria-disabled');
    await undo.press('Enter');
    await expect(page.locator('body')).toHaveAttribute('data-undone', 'wrong');
});

test('a message goes with its page, or stays for the next one', async ({ page, api }) => {
    serveLead(api);
    await show(page, { kind: 'done', title: 'Aster was saved.' });
    await expect(saved(page)).toBeVisible();
    await page.getByRole('main').getByRole('link', { name: 'Aster Coffee' }).first().click();
    await expect(heading(page, 'Aster Coffee')).toBeVisible();
    await expect(saved(page)).toHaveCount(0);

    await show(page, { kind: 'done', title: 'Aster was saved.' }, { stays: true });
    await main(page).getByRole('link', { name: 'Leads' }).click();
    await expect(heading(page, 'Leads')).toBeVisible();
    await expect(saved(page)).toBeVisible();
    // A filter is the same page.
    await page.evaluate(() => history.pushState(history.state, '', '?stage=pitched'));
    await expect(saved(page)).toBeVisible();
    // So is a dialog over it.
    await page.getByRole('button', { name: 'New' }).click();
    await page.getByRole('menuitem').click();
    await expect(page.getByRole('dialog', { name: 'Add a lead' })).toBeVisible();
    await expect(saved(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByRole('main').getByRole('link', { name: 'Aster Coffee' }).first().click();
    await expect(saved(page)).toHaveCount(0);
});

test('a message about a record of one workspace is never seen in another', async ({ page }) => {
    await show(page, { kind: 'done', title: 'Aster was saved.' }, { stays: true });
    await page.evaluate(() => {
        const seen = () => location.pathname.includes('999') && document.body.innerText.includes('Aster was saved.');
        new MutationObserver(() => seen() && (document.body.dataset.leaked = 'yes')).observe(document.body, {
            childList: true,
            subtree: true,
        });
    });
    await page.getByRole('button', { name: /^Workspace:/ }).click();
    await page.getByRole('menuitemradio', { name: /Second Studio/ }).click();
    await expect(page).toHaveURL(`/w/${OTHER}/leads`);
    await expect(heading(page, 'Leads')).toBeVisible();
    await expect(page.locator('[data-row]').first()).toBeVisible();
    await expect(saved(page)).toHaveCount(0);
    await expect(page.locator('body')).not.toHaveAttribute('data-leaked');
});
