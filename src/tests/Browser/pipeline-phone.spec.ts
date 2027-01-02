import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { fixture, login, mutate, smallTouchTargets } from './helpers';

test('phone My leads shows a stage select and a lead list on the first screen (UXR-12)', async ({ page }, info) => {
    test.setTimeout(120_000);
    const email = `m1-browser-pipeline-phone-${info.project.name}-${Date.now()}@example.test`;
    const workspace = fixture('seed-workspaces', email);
    await login(page, email);
    expect(await mutate(page, '/workspace/select', 'POST', { org_id: workspace.own })).toBe(200);
    for (const name of ['Phone studio A', 'Phone studio B', 'Phone studio C'])
        expect(
            await mutate(page, '/pipeline', 'POST', { brand_name: name, currency: 'PHP', value_minor: '150000' }),
        ).toBe(201);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/partner/leads');
    const pipeline = page.getByRole('region', { name: 'My pipeline', exact: true });
    const list = pipeline.getByRole('list', { name: 'Leads' });
    await expect(list.getByRole('button')).toHaveCount(3);
    // The board, chips and tall summary tiles give way to a summary line, a Stage select and the list.
    await expect(page.getByRole('region', { name: 'Five-stage pipeline' })).toBeHidden();
    await expect(pipeline.getByRole('group', { name: 'Filter by stage' })).toBeHidden();
    await expect(page.getByRole('region', { name: 'Summary' })).toBeHidden();
    await expect(page.getByText('Open pipeline:', { exact: true })).toBeVisible();
    const first = (await list.getByRole('button').first().boundingBox())!;
    expect(first.y + first.height).toBeLessThanOrEqual(700);
    await expect(list.getByRole('button').first()).toContainText('Lead');
    await expect(list.getByRole('button').first()).toContainText('PHP 1,500.00');

    // Choosing a stage filters every page, like the chips.
    const stage = pipeline.getByRole('combobox', { name: 'Filter by stage', exact: true });
    await stage.click();
    await page.getByRole('option', { name: 'Pitched (0)', exact: true }).click();
    await expect.poll(() => new URL(page.url()).searchParams.get('stage')).toBe('pitched');
    await expect(pipeline.getByRole('heading', { name: 'No leads match these filters' })).toBeVisible();
    await stage.click();
    await page.getByRole('option', { name: 'All (3)', exact: true }).click();
    await expect(list.getByRole('button')).toHaveCount(3);

    for (const width of [390, 320]) {
        await page.setViewportSize({ width, height: 844 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        // The phone header and pipeline controls; the disabled Autopilot switches are outside this change (UXR-03).
        const small = (await smallTouchTargets(page)).filter((item) => !item.includes(': unavailable'));
        expect(small, `touch targets at ${width}px`).toEqual([]);
    }
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    if (process.env.CAPTURE_BROWSER_IMAGES === '1')
        await page.screenshot({ path: info.outputPath('pipeline-phone.png'), fullPage: true });

    // A row opens the lead drawer.
    await list.getByRole('button', { name: /Open Phone studio B/ }).click();
    await expect(page.getByRole('dialog', { name: 'Phone studio B', exact: true })).toBeVisible();
});
