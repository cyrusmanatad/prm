// What the browser itself does with a session: the token cookie, and pages that it keeps to show them again.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import {
    add,
    app,
    code,
    enter,
    expect,
    expectMessage,
    heading,
    leads,
    moveTo,
    sendPassword,
    signOut,
} from '../support/page.mjs';
import { password, person, run, seed, server, sql, stored, users, workspace } from '../support/stack.mjs';

const tokenOf = async (context) => {
    const cookie = (await context.cookies(app)).find(({ name }) => name === 'XSRF-TOKEN');
    return cookie ? decodeURIComponent(cookie.value) : null;
};

export const journeys = {
    /**
     * Laravel does not ask for the token when the browser says that a request comes from its own site. Here that header
     * is taken away on the way, as with a browser that does not know it, so only the token counts.
     */
    'the token cookie is the only proof': async (context) => {
        const name = person('guarded', { enrolled: true });
        const org = workspace('Workspace A', { [name]: 'member' });
        const [id] = seed(org, [{ name: 'Aster Coffee' }]);
        const sent = [];
        await context.route('**/api/app/**', async (route) => {
            const { 'sec-fetch-site': _site, ...headers } = await route.request().allHeaders();
            if (route.request().method() !== 'GET') sent.push([headers['x-xsrf-token'], await tokenOf(context)]);
            const response = await route.fetch({ headers }).catch(() => null);
            await (response ? route.fulfill({ response }) : route.abort()).catch(() => {});
        });
        const page = await context.newPage();
        await page.goto(`${leads(org)}/${id}`);
        await expect(heading(page, 'Sign in to WeavDash')).toBeVisible();
        const tokens = [await tokenOf(context)];
        await sendPassword(page, name);
        await expect(heading(page, 'Authenticator check')).toBeVisible();
        tokens.push(await tokenOf(context));
        await page.getByLabel('Authenticator code').fill(code(name));
        await page.getByRole('button', { name: 'Verify and continue' }).click();
        await expect(heading(page, 'Aster Coffee')).toBeVisible();
        tokens.push(await tokenOf(context));
        assert.equal(new Set(tokens).size, 3, 'signing in and the check each bring another token');
        await moveTo(page, 'Lead', 'Active');
        await expectMessage(page, 'Aster Coffee moved to Active.');
        assert.ok(sent.length >= 4);
        for (const [header, cookie] of sent) assert.equal(header, cookie, 'the token of that moment');

        // Without the cookie Laravel refuses once. The answer brings a new one, and the person tries again.
        await page.goto(`${leads(org)}/new`);
        await page.getByLabel('Brand name').fill('Dune Studio');
        await context.clearCookies({ name: 'XSRF-TOKEN' });
        await add(page).click();
        await expect(page.getByRole('alert')).toContainText('Your session was refreshed. Please try again.');
        await expect(page.getByLabel('Brand name')).toHaveValue('Dune Studio');
        assert.equal(stored(org, 'Dune Studio').length, 0);
        await add(page).click();
        await expect(heading(page, 'Dune Studio')).toBeVisible();
        assert.equal(stored(org, 'Dune Studio').length, 1);
    },

    /**
     * Back can show a page as it was left, with its memory, instead of loading it. Playwright turns that off, and only the
     * complete Chromium, not its small headless form, can have it back.
     */
    'a page that the browser kept': async (_context, { open, engine }) => {
        if (engine !== 'chromium') return 'Playwright cannot make this browser keep pages';
        const browser = await chromium.launch({
            channel: 'chromium',
            ignoreDefaultArgs: ['--disable-back-forward-cache'],
        });
        try {
            for (const meanwhile of ['nothing', 'ended', 'signed out', 'another person']) {
                const context = await open({}, browser);
                const [name, next] = [person('someone'), person('next')];
                const org = workspace('Workspace A', { [name]: 'member' });
                workspace('Workspace Next', { [next]: 'member' });
                seed(org, [{ name: 'A first' }]);
                const page = await enter(context, name, leads(org));
                await expect(page.getByRole('link', { name: 'A first' })).toBeVisible();
                // Notes in the tab whether the page came back as it was, and what it showed at that moment.
                await page.evaluate(() =>
                    window.addEventListener('pageshow', ({ persisted }) =>
                        sessionStorage.setItem('kept', JSON.stringify([persisted, document.body.innerText])),
                    ),
                );
                await page.goto(`${server}/login`);
                if (meanwhile === 'ended') sql(`DELETE FROM sessions WHERE user_id=${users[name]}`);
                if (meanwhile === 'signed out') {
                    const other = await context.newPage();
                    await other.goto(leads(org));
                    await signOut(other, name);
                    await expect(other.getByText('You are signed out.')).toBeVisible();
                }
                // Somewhere that tells the other tabs nothing, such as the Vue application.
                if (meanwhile === 'another person') {
                    const ask = async (path, data) => {
                        const headers = { Accept: 'application/json', 'X-XSRF-TOKEN': await tokenOf(context) };
                        return (await context.request.post(`${app}/api/app${path}`, { data, headers })).status();
                    };
                    assert.equal(await ask('/logout', {}), 200);
                    assert.equal(await ask('/login', { email: `${next}-${run}@example.test`, password }), 200);
                }
                // There is no load to wait for.
                await page.goBack({ waitUntil: 'commit' });
                if (meanwhile === 'nothing') await expect(page.getByRole('link', { name: 'A first' })).toBeVisible();
                else {
                    await expect(
                        meanwhile === 'another person'
                            ? page.getByRole('button', { name: /Workspace Next/ })
                            : heading(page, 'Sign in to WeavDash'),
                    ).toBeVisible();
                    await expect(page.getByText(/A first/)).toHaveCount(0);
                }
                const [persisted, text] = JSON.parse(
                    (await page.evaluate(() => sessionStorage.getItem('kept'))) ?? '[false, ""]',
                );
                // A message of another tab makes Chromium give the kept page up and load it.
                if (meanwhile !== 'signed out') assert.equal(persisted, true, `${meanwhile}: kept`);
                assert.doesNotMatch(
                    text,
                    /A first|Workspace A/,
                    `${meanwhile}: nothing private before the session is known`,
                );
                await context.close();
            }
        } finally {
            await browser.close();
        }
    },
};
