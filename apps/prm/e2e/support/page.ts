import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export const heading = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name });

/** The new page names itself, and the keyboard goes on at its heading. */
export async function expectArrival(page: Page, name: string) {
    await expect(heading(page, name)).toBeFocused();
    await expect(page).toHaveTitle(new RegExp(`^${name} · `));
}

/** The page fits the screen. If not, the message names the first of the elements that reach out the farthest. */
export async function expectNoSidewaysScroll(page: Page) {
    const { over, widest } = await page.evaluate(() => {
        const root = document.documentElement;
        // What is fixed to the screen only follows the width of the page.
        const isNoCause = (element: Element): boolean => {
            const parent = element.parentElement;
            return (
                getComputedStyle(element).position === 'fixed' ||
                (parent !== null && (getComputedStyle(parent).overflowX !== 'visible' || isNoCause(parent)))
            );
        };
        const right = (element: Element) => Math.round(element.getBoundingClientRect().right);
        const out = [...document.body.querySelectorAll('*')].filter(
            (element) => right(element) > root.clientWidth && !isNoCause(element),
        );
        const widest = out.reduce<Element | null>((far, next) => (far && right(far) >= right(next) ? far : next), null);
        return {
            over: root.scrollWidth - root.clientWidth,
            widest: widest && `${(widest.cloneNode() as Element).outerHTML} up to ${right(widest)}`,
        };
    });
    expect(over, `pixels wider than the screen, because of ${widest}`).toBeLessThanOrEqual(0);
}

/** No axe violation, and nothing wider than the screen. An open menu stands outside the landmarks of the page. */
export async function expectSound(page: Page, { menu = false, except = '' } = {}) {
    // The list names itself before its rows are there, and faded rows still make room for others.
    if (await heading(page, 'Leads').isVisible())
        await expect(page.locator('[data-row]:not([inert] *)').first()).toBeVisible();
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
    await expectNoSidewaysScroll(page);
}

/** The browser tells the page that it is looked at again. */
export const refocus = (page: Page) =>
    page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));
