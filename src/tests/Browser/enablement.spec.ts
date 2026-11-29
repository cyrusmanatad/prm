import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { fixture, login, migrationFixture, mutate, openPortalTool } from './helpers';

async function checkPage(page: Page): Promise<void> {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
}

/** Opt-in captures for visual review; Playwright writes them to its output directory outside the repository. */
async function capture(page: Page, path: string): Promise<void> {
    if (process.env.CAPTURE_BROWSER_IMAGES === '1') await page.screenshot({ path, fullPage: true });
}

const pdf = (name: string) => ({
    name,
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n'),
});

test('a Partner completes setup and the Brand reviews it, reveals the payout method and accepts the contract', async ({
    page,
}, info) => {
    test.setTimeout(120_000);
    const suffix = info.project.name + '-' + Date.now();
    const brand = 'm1-browser-setup-brand-' + suffix + '@example.test';
    const partner = 'm1-browser-setup-partner-' + suffix + '@example.test';
    fixture('seed', brand);
    fixture('seed', partner);
    const brandName = `Setup ${suffix}`.slice(0, 60);
    const seed = JSON.parse(migrationFixture('lead-visibility-fixture.php', brand, partner, brandName));
    const partnerName: string = seed.partners[0].name;

    // Brand: upload the default contract template.
    await login(page, brand);
    expect(await mutate(page, '/workspace/select', 'POST', { org_id: seed.brand })).toBe(200);
    await page.goto('/brand/home');
    await openPortalTool(page, 'Brand', 'Enablement');
    await expect(page.getByRole('heading', { level: 1, name: 'Enablement' })).toBeVisible();
    await page.getByRole('link', { name: 'Contract templates' }).click();
    await page.getByRole('button', { name: 'Upload template…' }).click();
    const upload = page.getByRole('dialog', { name: 'Upload contract template' });
    await upload.locator('input[type="file"]').setInputFiles(pdf('Partner agreement.pdf'));
    await upload.getByRole('button', { name: 'Upload', exact: true }).click();
    await expect(page.getByText('Contract template uploaded.').first()).toBeVisible();
    await expect(page.getByText('Partner agreement.pdf · v1')).toBeVisible();
    await checkPage(page);

    // Partner: details, a payout method, sharing and the signed copy.
    await page.context().clearCookies();
    await login(page, partner);
    expect(await mutate(page, '/workspace/select', 'POST', { org_id: seed.partners[0].org })).toBe(200);
    await page.goto('/partner/home');
    await openPortalTool(page, 'Partner', 'Enablement');
    await page.getByRole('link', { name: 'Profile and payout' }).click();
    await page.getByLabel('Legal or business name').fill('Maya Chen Studio');
    await page.getByLabel('City').fill('Quezon City');
    await page.getByRole('button', { name: 'Save details' }).click();
    await expect(page.getByText('Details saved.').first()).toBeVisible();
    await page.getByRole('button', { name: 'Add payout method' }).click();
    const method = page.getByRole('dialog', { name: 'Add payout method' });
    await method.getByLabel('Bank name').fill('BPI');
    await method.getByLabel('Account name').fill('Maya Chen Studio');
    await method.getByLabel('Account number').fill('0123 4567 4821');
    await method.getByLabel('Confirm your password').fill('wrong-password');
    await method.getByRole('button', { name: 'Add method' }).click();
    await expect(method.getByText('That password is not correct.')).toBeVisible();
    await method.getByLabel('Confirm your password').fill('browser-password-123');
    await method.getByRole('button', { name: 'Add method' }).click();
    await expect(page.getByText('Payout method added.').first()).toBeVisible();
    await expect(page.locator('.ps-method')).toContainText('•••• 4821');
    await expect(page.locator('body')).not.toContainText('012345674821');
    await checkPage(page);
    await capture(page, info.outputPath('partner-profile.png'));

    await page.getByRole('link', { name: 'Setup', exact: true }).click();
    const card = page.locator('.ps-brand-card', { hasText: brandName });
    await card.getByRole('button', { name: 'Share…' }).click();
    const share = page.getByRole('dialog', { name: `Share with ${brandName}?` });
    await expect(share.getByLabel('Share your details')).toBeChecked();
    await share.getByRole('button', { name: 'Save sharing' }).click();
    await expect(page.getByText('Sharing updated.').first()).toBeVisible();
    await expect(card).toContainText('2 of 3 done');
    await card.getByRole('link', { name: 'Open' }).click();
    await expect(page.getByRole('heading', { name: `Contract with ${brandName}` })).toBeVisible();
    await page.locator('#signed-file').setInputFiles(pdf('signed.pdf'));
    await page.getByRole('button', { name: 'Send signed copy' }).click();
    await expect(page.getByText('Signed copy sent for review.').first()).toBeVisible();
    await checkPage(page);
    await capture(page, info.outputPath('partner-contract.png'));

    // Brand: review, reveal with the password, ask for a new copy, then accept the next one.
    await page.context().clearCookies();
    await login(page, brand);
    expect(await mutate(page, '/workspace/select', 'POST', { org_id: seed.brand })).toBe(200);
    await page.goto('/brand/enablement');
    await expect(page.getByText('Contracts to review')).toBeVisible();
    await page.getByRole('link', { name: partnerName }).click();
    const panel = page.getByRole('dialog', { name: partnerName });
    await expect(panel).toContainText('Maya Chen Studio');
    await expect(panel).toContainText('•••• 4821');
    await checkPage(page);
    await capture(page, info.outputPath('brand-panel.png'));
    await panel.getByRole('button', { name: 'Reveal…' }).click();
    const reveal = page.getByRole('dialog', { name: 'Reveal payout method?' });
    await reveal.getByLabel('Confirm your password').fill('browser-password-123');
    await reveal.getByRole('button', { name: 'Reveal', exact: true }).click();
    await expect(panel).toContainText('012345674821');
    await expect(panel).toContainText('This view is logged.');

    await panel.getByRole('button', { name: 'Request a new copy…' }).click();
    const request = page.getByRole('dialog', { name: 'Request a new signed copy?' });
    await request.getByLabel('Reason').fill('Please also initial page 3.');
    await request.getByRole('button', { name: 'Request new copy' }).click();
    await expect(page.getByText('New copy requested.').first()).toBeVisible();

    await page.context().clearCookies();
    await login(page, partner);
    expect(await mutate(page, '/workspace/select', 'POST', { org_id: seed.partners[0].org })).toBe(200);
    await page.goto(`/partner/enablement/brands/${seed.partners[0].relationship}`);
    await expect(page.getByText('Please also initial page 3.')).toBeVisible();
    await page.locator('#signed-file').setInputFiles(pdf('signed-again.pdf'));
    await page.getByRole('button', { name: 'Send signed copy' }).click();
    await expect(page.getByText('Signed copy sent for review.').first()).toBeVisible();

    await page.context().clearCookies();
    await login(page, brand);
    expect(await mutate(page, '/workspace/select', 'POST', { org_id: seed.brand })).toBe(200);
    await page.goto(`/brand/enablement?partner=${seed.partners[0].relationship}`);
    const again = page.getByRole('dialog', { name: partnerName });
    await again.getByRole('button', { name: 'Accept contract…' }).click();
    const confirm = page.getByRole('dialog', { name: 'Accept contract?' });
    await expect(confirm.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await confirm.getByRole('button', { name: 'Accept contract' }).click();
    await expect(page.getByText('Contract accepted.').first()).toBeVisible();
    await expect(page.getByRole('dialog', { name: partnerName })).toContainText('Accepted');
});
