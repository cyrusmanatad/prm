import type { Page } from '@playwright/test';
import { WORKSPACE } from '../test/support/recorded';
import { Account } from './support/account';
import { expect, test, type FakeApi } from './support/api';
import { expectSound, heading } from './support/page';

const LONG = 'The Extraordinarily Long Name of a Creative Studio for Food, Travel and Interiors';
const PERSON = 'Maximiliana Alexandrina Featherstonehaugh-Cholmondeley of Wolverhampton';
const EMAIL = 'maximiliana.alexandrina.featherstonehaugh-cholmondeley@a-very-long-domain-name.example.test';

function crowd(api: FakeApi, appearance: 'purple' | 'burgundy') {
    const account = new Account(api);
    const [first] = account.workspaces;
    account.user = { name: PERSON, email: EMAIL, appearance };
    account.workspaces = Array.from({ length: 30 }, (_, n) => ({
        ...first!,
        id: n ? `00000000-0000-4000-8000-0000000001${String(n).padStart(2, '0')}` : WORKSPACE,
        name: n ? `${n} ${LONG}`.slice(0, 80) : LONG.slice(0, 80),
    }));
}

/** The whole layer is on the screen, and its last entry can be reached. */
async function expectReachable(page: Page, role: 'menu' | 'dialog', last: ReturnType<Page['locator']>) {
    const layer = page.getByRole(role);
    await expect(layer).toBeInViewport({ ratio: 1 });
    await expectSound(page, { menu: role === 'menu' });
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport({ ratio: 1 });
    // Nothing is wider than the layer either.
    expect(await layer.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0);
}

/** A layer that is still closing would count as a part of the page. */
async function close(page: Page, role: 'menu' | 'dialog') {
    await page.keyboard.press('Escape');
    await expect(page.getByRole(role)).toHaveCount(0);
}

/** No part of the text is cut off. */
const expectWhole = async (text: ReturnType<Page['locator']>) =>
    expect(await text.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0);

for (const appearance of ['purple', 'burgundy'] as const) {
    test(`long names and 30 workspaces fit in the menus, in ${appearance}`, async ({ page, api }) => {
        test.slow();
        crowd(api, appearance);
        const isPhone = (page.viewportSize()?.width ?? 0) < 768;
        const sizes: [number, number][] = isPhone
            ? [
                  [320, 640],
                  [390, 844],
              ]
            : [
                  [768, 1024],
                  [1024, 800],
                  [1440, 900],
              ];
        await page.goto(`/w/${WORKSPACE}/leads`);
        for (const [width, height] of sizes) {
            await page.setViewportSize({ width, height });
            await expect(heading(page, 'Leads')).toBeVisible();
            await expectSound(page);

            await page.getByRole('button', { name: /^Workspace:/ }).click();
            await expectReachable(page, 'menu', page.getByRole('menuitemradio').last());
            await close(page, 'menu');

            await page.getByRole('button', { name: 'Go to or create' }).click();
            await expectReachable(page, 'dialog', page.getByRole('option').last());
            await expectWhole(page.getByRole('option').last().getByText(LONG.slice(0, 20)));
            await close(page, 'dialog');

            await page.getByRole('button', { name: isPhone ? 'More' : /^Account:/ }).click();
            const signOut = isPhone
                ? page.getByRole('button', { name: 'Sign out' })
                : page.getByRole('menuitem', { name: 'Sign out' });
            await expectReachable(page, isPhone ? 'dialog' : 'menu', signOut);
            // The address tells accounts with the same name apart, so it is there in full.
            await expectWhole(page.getByText(EMAIL));
            await close(page, isPhone ? 'dialog' : 'menu');
        }
    });
}

test('a phone held sideways shows the command menu and that it is offline', async ({ page, context, api }) => {
    crowd(api, 'purple');
    await page.setViewportSize({ width: 667, height: 375 });
    await page.goto(`/w/${WORKSPACE}/leads`);
    await page.getByRole('button', { name: 'Go to or create' }).click();
    await expectReachable(page, 'dialog', page.getByRole('option').last());
    await expect(page.getByRole('combobox')).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: 'Esc: close' })).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Escape');
    await page.addStyleTag({ content: '#main { min-height: 300vh }' });
    await context.setOffline(true);
    const notice = page.getByText('You are offline', { exact: true });
    await expect(notice).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 400));
    await expect(notice).toBeInViewport({ ratio: 1 });
});
