import AxeBuilder from '@axe-core/playwright';
import { expect, test as base, type Page } from '@playwright/test';

/** Every test also proves that the page is quiet: no console problem, and no request that leaves the app. */
export const test = base.extend<{ quiet: void }>({
    quiet: [
        async ({ page, baseURL }, use) => {
            const problems: string[] = [];
            page.on('console', (message) => {
                if (['error', 'warning'].includes(message.type())) problems.push(message.text());
            });
            page.on('pageerror', (error) => problems.push(error.message));
            page.on('request', (request) => {
                const files = ['document', 'script', 'stylesheet', 'font'];
                const local = request.url().startsWith(`${baseURL}/`) && files.includes(request.resourceType());
                if (!local && !request.url().startsWith('data:')) problems.push(request.url());
            });
            await page.emulateMedia({ reducedMotion: 'reduce' });
            await use();
            expect(problems).toEqual([]);
        },
        { auto: true },
    ],
});

export async function open(page: Page, address: string) {
    await page.goto(address);
    await expect(page.locator('#main h1')).toBeAttached();
}

export async function expectNoViolations(page: Page, except: string[] = []) {
    await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
    const { violations } = await new AxeBuilder({ page }).disableRules(except).analyze();
    expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ html }) => html).join(' | ')}`)).toEqual([]);
}

export async function expectFits(page: Page) {
    const [content, screen] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    expect(content).toBe(screen);
}

export const heading = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name });
