import { expect, type Page } from '@playwright/test';

/** How many frames in a row must have the same widths before they count. */
const CALM = 20;

/**
 * Fails if the page scrolls sideways. The fonts, the sidebar and the lists change a moment after a new size, so it first
 * waits until nothing moves any more, and then looks once. Polling would pass on a first frame that is still right.
 * The width is that of the device: a phone draws a page that is too wide smaller, and `innerWidth` grows with it.
 */
export async function expectFits(page: Page) {
    const content = await page.evaluate(async (calm) => {
        const widths = () => [document.documentElement.scrollWidth, window.innerWidth] as const;
        const frame = () => new Promise((next) => requestAnimationFrame(next));
        await frame();
        await document.fonts.ready;
        let last = widths();
        for (let same = 0; same < calm;) {
            await frame();
            const now = widths();
            same = now[0] === last[0] && now[1] === last[1] ? same + 1 : 0;
            last = now;
        }
        return last[0];
    }, CALM);
    expect(content).toBe(page.viewportSize()!.width);
}

/** Doubles the text, as a person can in the browser. */
export const doubleText = (page: Page) => page.evaluate(() => void (document.documentElement.style.fontSize = '200%'));
