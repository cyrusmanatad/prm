import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';
import { fixture, isMobile, login, mutate, smallTouchTargets } from './helpers';

/** Narrow screens show one Media kit section at a time; wide screens show all of them. */
async function showKitSection(page: Page, name: 'Edit' | 'Preview' | 'Lead links') {
    const toggle = page
        .getByRole('group', { name: 'Show section' })
        .getByRole('button', { name: new RegExp(`^${name}`) });
    if (await toggle.isVisible()) await toggle.click();
}
async function check(page: Page, mobile: boolean): Promise<void> {
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (mobile) expect(await smallTouchTargets(page)).toEqual([]);
}

test('a creator starts from a template, replaces the starter text and publishes a structured kit (D48)', async ({
    page,
}, info) => {
    test.setTimeout(120_000);
    const mobile = isMobile(info);
    const email = `m1-browser-kit-templates-${info.project.name}-${Date.now()}@example.test`;
    const workspace = fixture('seed-workspaces', email);
    await login(page, email);
    expect(await mutate(page, '/workspace/select', 'POST', { org_id: workspace.own })).toBe(200);
    await page.goto('/partner/media-kit');
    await expect(page.getByRole('heading', { level: 1, name: 'Media kit' })).toBeVisible();

    // Starter text fills an empty kit at once; publishing is refused while [brackets] remain.
    await page.getByRole('radio', { name: /Spotlight/ }).check({ force: true });
    await page.getByRole('button', { name: 'Fill with starter text', exact: true }).click();
    await expect(page.getByLabel('Public title', { exact: true })).toHaveValue('[Your name]');
    await page.getByLabel('Publish this media kit', { exact: true }).check();
    await expect(page.getByRole('status').filter({ hasText: 'Replace the [bracketed] starter text' })).toContainText(
        'Public title, Public introduction, Audience, Rates, Brand partners',
    );
    await page.getByLabel(/I agree to publish/).check();
    await page.getByRole('button', { name: 'Save media kit', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Replace the [bracketed] starter text' })).toBeVisible();
    await check(page, mobile);

    // A creator who keeps only real content can publish: hide the starter sections and write a title and introduction.
    await page.getByLabel('Public title', { exact: true }).fill('Maya Santos');
    const intro = page.getByRole('textbox', { name: 'Public introduction' });
    await intro.fill('Lifestyle creator in Metro Manila.');
    await page.getByLabel('Platform 1', { exact: true }).fill('Instagram');
    await page.getByLabel('Followers', { exact: true }).first().fill('48,200');
    await page.getByLabel('Audience note (optional, for example top locations or age range)').fill('Manila 40%');
    for (const name of ['Brand 1', 'Brand 2']) await page.getByLabel(name, { exact: true }).fill(`${name} Coffee`);
    for (const name of ['Package 1', 'Package 2']) await page.getByLabel(name, { exact: true }).fill(`${name} reel`);
    await page.getByLabel('What is included (optional)').first().fill('One Reel and three Stories');
    await page.getByLabel('What is included (optional)').nth(1).fill('One TikTok video');
    await page.getByLabel('Price in PHP (optional)').first().fill('18,000');
    await page.getByLabel(/I agree to publish/).check();
    await page.getByRole('button', { name: 'Save media kit', exact: true }).click();
    await expect(page.getByText('All changes saved')).toBeVisible();
    await check(page, mobile);

    // Portfolio images (D48 part 2) upload on their own; showing the section is part of the kit form.
    await page.getByLabel('Image file', { exact: true }).setInputFiles({
        name: 'shot.png',
        mimeType: 'image/png',
        buffer: Buffer.from(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
            'base64',
        ),
    });
    await page.getByLabel('Description (alt text)', { exact: true }).fill('Coffee flat lay');
    await page.getByRole('button', { name: 'Add image', exact: true }).click();
    await expect(page.getByLabel('Image 1 description (alt text)', { exact: true })).toHaveValue('Coffee flat lay');
    await page
        .getByRole('region', { name: /Portfolio/ })
        .getByLabel('Show on public kit')
        .check();
    await page.getByLabel(/I agree to publish/).check();
    await page.getByRole('button', { name: 'Save media kit', exact: true }).click();
    await expect(page.getByText('All changes saved')).toBeVisible();
    await check(page, mobile);

    await showKitSection(page, 'Preview');
    const preview = page.getByRole('article', { name: 'Public preview' });
    await expect(preview).toContainText('48.2K');
    await expect(preview).toContainText('PHP 18,000.00');

    const kitId = await page.evaluate(
        async () =>
            (await (await fetch('/public-presence', { headers: { Accept: 'application/json' } })).json()).kit.id,
    );
    const visitorContext = await page
        .context()
        .browser()!
        .newContext({ viewport: page.viewportSize()!, baseURL: info.project.use.baseURL });
    const visitor = await visitorContext.newPage();
    try {
        await visitor.goto(`/kits/${kitId}`);
        await expect(visitor.locator('main.mk')).toHaveClass(/mk-spotlight/);
        await expect(visitor.getByRole('heading', { level: 1, name: 'Maya Santos' })).toBeVisible();
        await expect(visitor.getByRole('heading', { name: 'Audience' })).toBeVisible();
        await expect(visitor.getByText('48.2K')).toBeVisible();
        await expect(visitor.getByText('PHP 18,000.00')).toBeVisible();
        await expect(visitor.getByText('Brand 1 Coffee')).toBeVisible();
        const shot = visitor.getByRole('img', { name: 'Coffee flat lay' });
        await expect(shot).toBeVisible();
        // The gallery lazy-loads, so wait for the image to finish loading.
        await shot.scrollIntoViewIfNeeded();
        await expect
            .poll(() => shot.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
            .toBe(true);
        await check(visitor, false);
    } finally {
        await visitorContext.close();
    }
});
