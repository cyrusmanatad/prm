import type { Page } from '@playwright/test';
import { expect, test } from './support/api';

const SECRET = 'internal detail 4711';

/**
 * Makes rendering fail where the given texts are used. It changes the script on its way to the browser,
 * so the app itself ships no switch for this.
 */
async function throwWhenRendering(page: Page, ...texts: string[]) {
    const found = new Set<string>();
    await page.route('**/assets/*.js', async (route) => {
        const response = await route.fetch();
        let body = await response.text();
        for (const text of texts) {
            const literal = new RegExp(`(["'\`])${text}\\1`, 'g');
            const count = body.match(literal)?.length ?? 0;
            // The build has several scripts, and each text is in one of them.
            if (count === 0) continue;
            expect(count + Number(found.has(text)), `"${text}" occurs once in the build`).toBe(1);
            found.add(text);
            body = body.replace(literal, `(()=>{throw new Error(${JSON.stringify(SECRET)})})()`);
        }
        // Without the original headers: their ETag would let the browser keep the changed script after a reload.
        await route.fulfill({ contentType: 'text/javascript', headers: { 'cache-control': 'no-store' }, body });
    });
}

async function expectErrorScreen(page: Page, title: string) {
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
    await expect(page.locator('body')).not.toContainText(SECRET);

    await page.unrouteAll();
    await page.getByRole('button', { name: 'Reload page' }).click();
    await expect(page.getByRole('heading', { name: 'WeavDash workspace' })).toBeVisible();
}

test('the placeholder shows the shared button without console errors', async ({ page }) => {
    const problems: string[] = [];
    page.on('console', (message) => {
        if (['error', 'warning'].includes(message.type())) problems.push(message.text());
    });
    page.on('pageerror', (error) => problems.push(error.message));

    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'WeavDash workspace' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sample button' })).toHaveAttribute('type', 'button');
    expect(problems).toEqual([]);
});

test('an unknown address shows the not-found screen', async ({ page }) => {
    await page.goto('/no/such/page');
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
    await page.getByRole('link', { name: 'go to the start page' }).click();
    await expect(page.getByRole('heading', { name: 'WeavDash workspace' })).toBeVisible();
});

test('an error in a route shows the route error screen', async ({ page, api }) => {
    api.expectedErrors = new RegExp(SECRET);
    await throwWhenRendering(page, 'WeavDash workspace');
    await page.goto('/');
    await expectErrorScreen(page, 'This page could not be shown');
});

test('an error that no route handles shows the app error screen', async ({ page, api }) => {
    api.expectedErrors = new RegExp(SECRET);
    await throwWhenRendering(page, 'WeavDash workspace', 'This page could not be shown');
    await page.goto('/');
    await expectErrorScreen(page, 'WeavDash stopped working');
});
