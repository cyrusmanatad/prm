import type { Page } from '@playwright/test';
import { WORKSPACE } from '../test/support/recorded';
import { Account } from './support/account';
import { expect, test } from './support/api';
import { LEAD_PAGE, serveLead } from './support/lead';
import { expectSound, heading } from './support/page';

const SECRET = 'internal detail 4711';
const START = 'Sign in to WeavDash';

/**
 * Makes rendering fail where the given texts are used. It changes the script on its way to the browser,
 * so the app itself ships no switch for this.
 */
async function throwWhenRendering(page: Page, ...texts: string[]) {
    /** Each text with the script that has it. */
    const found = new Map<string, string>();
    await page.route('**/assets/*.js', async (route) => {
        const response = await route.fetch();
        let body = await response.text();
        for (const text of texts) {
            const literal = new RegExp(`(["'\`])${text}\\1`, 'g');
            const count = body.match(literal)?.length ?? 0;
            // The build has several scripts, and each text is in one of them.
            if (count === 0) continue;
            const script = route.request().url();
            expect([count, found.get(text) ?? script], `"${text}" occurs once in the build`).toEqual([1, script]);
            found.set(text, script);
            body = body.replace(
                literal,
                `(()=>{if(sessionStorage.getItem('repaired'))return"${text}";throw new Error(${JSON.stringify(SECRET)})})()`,
            );
        }
        // Without the original headers: their ETag would let the browser keep the changed script after a reload.
        await route.fulfill({ contentType: 'text/javascript', headers: { 'cache-control': 'no-store' }, body });
    });
    return () => expect([...found.keys()].sort(), 'the texts are in the build').toEqual([...texts].sort());
}

async function expectErrorScreen(page: Page, title: string, then?: string) {
    await expect(heading(page, title)).toBeVisible();
    await expect(page.locator('body')).not.toContainText(SECRET);
    if (!then) return;

    // WebKit takes a script from its memory on a reload, and with it the planted error. So that one ends by itself.
    await page.evaluate(() => sessionStorage.setItem('repaired', 'yes'));
    await page.getByRole('button', { name: 'Reload page' }).click();
    await expect(heading(page, then)).toBeVisible();
}

test('an unknown address shows the not-found screen', async ({ page, api }) => {
    new Account(api, 'sign_in');
    await page.goto('/no/such/page');
    await expect(heading(page, 'Page not found')).toBeVisible();
    await expect(page).toHaveTitle('Page not found · WeavDash');
    await expectSound(page);
    await page.getByRole('link', { name: 'Go to the start page' }).click();
    await expect(heading(page, START)).toBeFocused();
});

test('an error on the start page shows the route error screen', async ({ page, api }) => {
    new Account(api, 'sign_in');
    api.expectedErrors = new RegExp(SECRET);
    const expectFound = await throwWhenRendering(page, START);
    await page.goto('/');
    await expectErrorScreen(page, 'This page could not be shown', START);
    expectFound();
});

test('an error in a screen leaves the shell in place', async ({ page, api }) => {
    api.expectedErrors = new RegExp(SECRET);
    api.on('GET /pipeline', 'get-pipeline/success');
    const expectFound = await throwWhenRendering(page, 'What happened');
    serveLead(api);
    await page.goto(LEAD_PAGE);
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
    await expectErrorScreen(page, 'This page could not be shown', 'Aster Coffee');
    expectFound();
});

test('an error in the dialog that adds a lead leaves the page behind it alone', async ({ page, api }) => {
    api.expectedErrors = new RegExp(SECRET);
    api.on('GET /pipeline', 'get-pipeline/success');
    const expectFound = await throwWhenRendering(page, 'A name is enough.');
    await page.goto(`/w/${WORKSPACE}/leads/new`);
    const dialog = page.getByRole('dialog', { name: 'Add a lead' });
    await expect(dialog.getByText('The form could not be opened')).toBeVisible();
    await expect(page.getByText(SECRET)).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-row]').first()).toBeVisible();
    expectFound();
});

test('an error that no route handles shows the app error screen', async ({ page, api }) => {
    new Account(api, 'sign_in');
    api.expectedErrors = new RegExp(SECRET);
    const expectFound = await throwWhenRendering(page, START, 'This page could not be shown');
    await page.goto('/');
    await expectErrorScreen(page, 'WeavDash stopped working', START);
    expectFound();
});
