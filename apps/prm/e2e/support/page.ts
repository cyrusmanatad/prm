import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export const heading = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name });

/** The new page names itself, and the keyboard goes on at its heading. */
export async function expectArrival(page: Page, name: string) {
    await expect(heading(page, name)).toBeFocused();
    await expect(page).toHaveTitle(new RegExp(`^${name} · `));
}

/** No axe violation, and nothing wider than the screen. An open menu stands outside the landmarks of the page. */
export async function expectSound(page: Page, { menu = false, except = '' } = {}) {
    // The list names itself before its rows are there, and they fade in.
    if (await heading(page, 'Leads').isVisible()) await expect(page.locator('[data-row]').first()).toBeVisible();
    await page.evaluate(() => {
        // A spinner never ends, and one that is cancelled is over too.
        const ending = document
            .getAnimations()
            .filter(({ effect }) => effect?.getComputedTiming().endTime !== Infinity);
        return Promise.all(ending.map((animation) => animation.finished.catch(() => {})));
    });
    const axe = new AxeBuilder({ page }).disableRules(menu ? ['region'] : []);
    const { violations } = await (except ? axe.exclude(except) : axe).analyze();
    expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ html }) => html).join(' | ')}`)).toEqual([]);
    const width = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(width, 'pixels wider than the screen').toBeLessThanOrEqual(0);
}

/** The browser tells the page that it is looked at again. */
export const refocus = (page: Page) =>
    page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));
