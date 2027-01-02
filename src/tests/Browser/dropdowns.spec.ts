import { expect, test, type Locator, type Page } from '@playwright/test';
import { baseWidth, fixture, login, migrationFixture, mutate } from './helpers';

/** The open list is fully on screen and nothing covers or clips any of its corners. */
async function expectWholeList(page: Page, list: Locator): Promise<void> {
    await expect(list).toBeVisible();
    await expect
        .poll(() =>
            list.evaluate((panel) => {
                const box = panel.getBoundingClientRect();
                const inside =
                    box.height > 60 &&
                    box.top >= 0 &&
                    box.left >= 0 &&
                    box.bottom <= innerHeight + 1 &&
                    box.right <= innerWidth + 1;
                const corners = [
                    [box.left + 12, box.top + 12],
                    [box.right - 12, box.top + 12],
                    [box.left + 12, box.bottom - 12],
                    [box.right - 12, box.bottom - 12],
                ];
                return inside && corners.every(([x, y]) => panel.contains(document.elementFromPoint(x!, y!)));
            }),
        )
        .toBe(true);
}

test('open dropdown lists are never cut off by a dialog, a card or the screen', async ({ page }, info) => {
    test.setTimeout(120_000);
    page.setDefaultTimeout(15_000);
    const stamp = `${info.project.name}-${Date.now()}`;
    const email = `m1-browser-dropdowns-${stamp}@example.test`;
    const brandEmail = `m1-browser-dropdowns-brand-${stamp}@example.test`;
    const brand = `Dropdown Brand ${stamp}`;
    fixture('seed', email);
    fixture('seed', brandEmail);
    const seed = JSON.parse(migrationFixture('lead-visibility-fixture.php', brandEmail, email, brand));
    await login(page, email);
    expect(await mutate(page, '/workspace/select', 'POST', { org_id: seed.partners[0].org })).toBe(200);
    for (let i = 0; i < 3; i++)
        expect(await mutate(page, '/contacts', 'POST', { name: `Dropdown contact ${i}` })).toBeLessThan(300);

    for (const height of [900, 640]) {
        await page.setViewportSize({ width: baseWidth(info), height });
        await page.goto('/partner/leads');
        await page.getByRole('button', { name: '+ Add lead', exact: true }).click();
        const dialog = page.getByRole('dialog', { name: 'Add lead', exact: true });
        const list = dialog.locator('.wd-select-panel');

        await dialog.getByRole('combobox', { name: 'Currency', exact: true }).click();
        await expectWholeList(page, list);
        await page.keyboard.press('Escape');
        await expect(list).toHaveCount(0);
        await expect(dialog).toBeVisible();

        const share = dialog.getByRole('combobox', { name: /^Share with a Brand/ });
        await share.click();
        await expectWholeList(page, list);
        await list.getByRole('option', { name: brand }).click();
        await expect(share).toContainText(brand);

        await page.goto('/partner/contacts');
        const rows = page.getByRole('combobox', { name: 'Rows per page', exact: true });
        await rows.click();
        const sizes = page.locator('.wd-page-size .wd-select-panel');
        await expectWholeList(page, sizes);
        await expect(sizes.getByRole('option')).not.toHaveCount(0);
        await page.keyboard.press('Escape');
        await expect(rows).toBeFocused();
    }
});

test('a multiple-choice list on a short screen keeps its place while choosing', async ({ page }, info) => {
    test.setTimeout(90_000);
    page.setDefaultTimeout(15_000);
    const stamp = `${info.project.name}-${Date.now()}`;
    const email = `m1-browser-dropdowns-multi-${stamp}@example.test`;
    const partner = `m1-browser-dropdowns-multi-partner-${stamp}@example.test`;
    fixture('seed', email);
    fixture('seed', partner);
    const seed = JSON.parse(
        migrationFixture('lead-visibility-fixture.php', email, partner, `Multi ${stamp}`.slice(0, 60)),
    );
    await login(page, email);
    expect(await mutate(page, '/workspace/select', 'POST', { org_id: seed.brand })).toBe(200);
    await page.goto('/brand/incentives');
    await page.getByRole('button', { name: 'New incentive' }).click();
    const create = page.getByRole('dialog', { name: 'New incentive' });
    await create.getByLabel('Incentive name').fill('Short screen offer');
    await create.getByRole('button', { name: 'Create draft' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Short screen offer' })).toBeVisible();

    await page.setViewportSize({ width: baseWidth(info), height: 480 });
    const trigger = page.getByRole('button', { name: /^Partners/ });
    await trigger.evaluate((element) => element.scrollIntoView({ block: 'center' }));
    await trigger.click();
    const list = page.locator('.wd-multiselect-panel');
    await expectWholeList(page, list);
    const options = list.getByRole('listbox');
    expect(await options.evaluate((element) => element.clientHeight)).toBeGreaterThanOrEqual(80);

    // Each chosen Partner adds a chip, which resizes the field and places the list again.
    await options.evaluate((element) => (element.scrollTop = element.scrollHeight));
    const before = await options.evaluate((element) => element.scrollTop);
    expect(before).toBeGreaterThan(0);
    for (const row of seed.partners.slice(-2)) {
        const option = options.getByRole('option', { name: row.name });
        await option.click();
        await expect(option).toHaveAttribute('aria-selected', 'true');
        await expect(option).toBeInViewport();
    }
    expect(await options.evaluate((element) => element.scrollTop)).toBeGreaterThan(before / 2);
    await expectWholeList(page, list);
});
