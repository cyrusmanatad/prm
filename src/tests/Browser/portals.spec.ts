import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { approvedBrand, fixture, login, mutate, openBrandHub } from './helpers';

async function clean(page: Parameters<typeof login>[0]) {
    const result = await new AxeBuilder({ page }).analyze();
    expect(result.violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

test('portal logins share identity and never grant a wrong workspace context', async ({ page }, info) => {
    const email = `m1-browser-portal-entry-${info.project.name}-${Date.now()}@example.test`;
    fixture('seed-workspaces', email);
    for (const portal of ['partner', 'brand']) {
        await page.goto(`/${portal}/login`);
        await expect(
            page.getByRole('link', { name: portal === 'brand' ? 'Partner sign in' : 'Brand sign in' }),
        ).toBeVisible();
        await clean(page);
        await page.getByLabel('Email address').focus();
        await page.keyboard.press('Tab');
        await expect(page.getByLabel('Password', { exact: true })).toBeFocused();
    }
    await page.goto('/brand/login');
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password', { exact: true }).fill('browser-password-123');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    // The Brand entrance with no Brand workspace leads to the request page, never to another workspace's data.
    await expect(page).toHaveURL(/\/brand\/requests$/);
    await page.goto('/brand');
    // No selected workspace means a safe selection error; no brand data is returned.
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Partner hub', exact: true })).toHaveCount(0);
});

test('same relationship appears in both portals, private leads survive removal, no placeholder cards', async ({
    browser,
}, info) => {
    const suffix = `${info.project.name}-${Date.now()}`;
    const creatorEmail = `m1-browser-portal-creator-${suffix}@example.test`;
    const brandEmail = `m1-browser-portal-brand-${suffix}@example.test`;
    const creatorWs = fixture('seed-workspaces', creatorEmail);
    fixture('seed', brandEmail);
    const partner = await browser.newContext();
    const brand = await browser.newContext();
    const pp = await partner.newPage();
    const bp = await brand.newPage();
    try {
        await login(pp, creatorEmail);
        expect(await mutate(pp, '/workspace/select', 'POST', { org_id: creatorWs.own })).toBe(200);
        expect(
            await mutate(pp, '/pipeline', 'POST', {
                brand_name: 'Private portal prospect',
                notes: 'Private portal note',
                currency: 'PHP',
                value_minor: '900',
            }),
        ).toBe(201);
        approvedBrand(brandEmail, 'Habi Home');
        await login(bp, brandEmail);
        await openBrandHub(bp, 'Habi Home');
        await expect(bp.getByRole('heading', { name: 'Partner hub', exact: true })).toBeVisible();
        // Pages outside the Brand portal shell offer the Brand pages from the account menu.
        // They keep their own names for the two shared pages that the Partner portal calls Follow-ups and Plan.
        for (const path of ['/workspaces', '/automation']) {
            await bp.goto(path);
            if (path === '/workspaces')
                for (const name of ['Automation preferences', 'Pilot entitlements'])
                    await expect(bp.getByRole('link', { name, exact: true })).toBeVisible();
            else
                await expect(
                    bp.getByRole('heading', { level: 1, name: 'Automation preferences', exact: true }),
                ).toBeVisible();
            await bp.getByRole('button', { name: /^Account menu/ }).click();
            // The Google sign-in entry appears only where Google is configured.
            await expect(bp.getByRole('menuitem').filter({ hasNotText: 'Google sign-in' }).locator('svg')).toHaveCount(
                6,
            );
            await expect(bp.getByRole('menuitem', { name: 'Partner hub', exact: true })).toBeVisible();
            await expect(bp.getByRole('menuitem', { name: 'Lead registrations', exact: true })).toBeVisible();
        }
        await bp.getByRole('menuitem', { name: 'Partner hub', exact: true }).click();
        await expect(bp).toHaveURL(/\/brand$/);
        await expect(bp.getByRole('heading', { name: 'Partner hub', exact: true })).toBeVisible();
        await bp.getByRole('button', { name: '+ Invite partners', exact: true }).click();
        const invitationDialog = bp.getByRole('dialog', { name: 'Invite a partner', exact: true });
        await expect(invitationDialog).toBeVisible();
        expect(await invitationDialog.evaluate((element) => element.matches(':modal'))).toBe(true);
        await expect(bp.getByLabel('Recipient email')).toBeFocused();
        await bp.keyboard.press('Escape');
        await expect(invitationDialog).not.toBeVisible();
        await expect(bp.getByRole('button', { name: '+ Invite partners', exact: true })).toBeFocused();
        await bp.getByRole('button', { name: '+ Invite partners', exact: true }).click();
        await expect(bp.getByLabel('Recipient email')).toBeFocused();
        await bp.getByLabel('Recipient email').fill(creatorEmail);
        await bp.getByRole('button', { name: 'Create invitation link', exact: true }).click();
        await expect(bp.getByRole('dialog', { name: 'Copy invitation link', exact: true })).toBeVisible();
        const url = await bp.getByRole('textbox', { name: 'Invitation link' }).inputValue();
        await bp.getByRole('button', { name: 'Close invitation dialog' }).click();
        await expect(bp.getByRole('dialog')).not.toBeVisible();
        expect(await mutate(pp, '/logout', 'POST', {})).toBe(200);
        await pp.goto(url);
        await pp.getByRole('button', { name: 'Sign in to accept', exact: true }).click();
        await expect(pp).toHaveURL(/\/partner\/login$/);
        await pp.getByLabel('Email address').fill(creatorEmail);
        await pp.getByLabel('Password', { exact: true }).fill('browser-password-123');
        await pp.getByRole('button', { name: 'Sign in', exact: true }).click();
        await expect(pp).toHaveURL(/\/partnerships\/accept$/);
        await pp.getByLabel(/I accept this partnership/).check();
        await pp.getByRole('button', { name: 'Accept partnership', exact: true }).click();
        await expect(pp).toHaveURL(/\/partner\/leads$/);
        await expect(pp.getByRole('heading', { name: 'From your brand partners' })).toBeVisible();
        await expect(pp.getByText('Habi Home', { exact: true })).toBeVisible();
        await expect(pp.getByRole('region', { name: 'My pipeline', exact: true })).toContainText(
            'Private portal prospect',
        );
        const leadsPage = pp.getByRole('main');
        await expect(leadsPage.getByText('Active partnership', { exact: true })).toBeVisible();
        // The page holds only measured figures and working controls. Phones hide the tiles (UXR-12), so their text is
        // read from the page rather than by role.
        await expect(leadsPage.getByRole('heading', { name: 'Autopilot', exact: true })).toHaveCount(0);
        await expect(leadsPage.getByRole('button', { name: /: unavailable$/ })).toHaveCount(0);
        await expect(leadsPage.locator('section[aria-label="Summary"] > div')).toHaveText([
            /^Open pipeline/,
            /^Rewards earned/,
        ]);
        await clean(pp);
        if (process.env.CAPTURE_BROWSER_IMAGES === '1')
            await pp.screenshot({ path: info.outputPath(`portal-partner-${info.project.name}.png`), fullPage: true });
        // Ending a partnership sits in the Brand's actions menu (UXR-07), beside Manage sharing.
        const partnerEnd = pp.getByRole('button', { name: 'Actions for Habi Home', exact: true });
        await partnerEnd.click();
        await expect(pp.getByRole('menuitem', { name: 'Manage sharing', exact: true })).toBeVisible();
        await pp.getByRole('menuitem', { name: 'End partnership…', exact: true }).click();
        const partnerConfirmation = pp.getByRole('dialog', { name: 'End partnership?', exact: true });
        await expect(partnerConfirmation.getByRole('button', { name: 'Cancel', exact: true })).toBeFocused();
        await expect(partnerConfirmation).toContainText('Habi Home');
        await clean(pp);
        if (process.env.CAPTURE_BROWSER_IMAGES === '1')
            await pp.screenshot({ path: info.outputPath('confirm-partner-end-partnership.png'), fullPage: true });
        await pp.keyboard.press('Escape');
        await expect(partnerEnd).toBeFocused();
        await bp.reload();
        await expect(bp.getByRole('region', { name: 'Partners table' })).toContainText('Role test workspace');
        await expect(bp.locator('body')).not.toContainText('Private portal prospect');
        await expect(bp.locator('body')).not.toContainText('Private portal note');
        await clean(bp);
        if (process.env.CAPTURE_BROWSER_IMAGES === '1')
            await bp.screenshot({ path: info.outputPath(`portal-brand-${info.project.name}.png`), fullPage: true });
        // The Brand ends it from the roster row menu (D46).
        await bp.getByRole('button', { name: 'Actions for Role test workspace', exact: true }).click();
        await bp.getByRole('menuitem', { name: 'End partnership…', exact: true }).click();
        const brandConfirmation = bp.getByRole('dialog', { name: 'End partnership?', exact: true });
        await expect(brandConfirmation.getByRole('button', { name: 'Cancel', exact: true })).toBeFocused();
        await brandConfirmation.getByRole('button', { name: 'End partnership', exact: true }).click();
        await expect(bp.getByText('No active partners. Invite a partner to begin.')).toBeVisible();
        await pp.reload();
        await expect(pp.getByText('No active partnerships. Accept a brand invitation to connect.')).toBeVisible();
        await expect(pp.getByRole('region', { name: 'My pipeline', exact: true })).toContainText(
            'Private portal prospect',
        );
        await pp.goto(url);
        await pp.getByLabel(/I accept this partnership/).check();
        await pp.getByRole('button', { name: 'Accept partnership', exact: true }).click();
        await expect(pp.getByRole('heading', { name: 'We could not find this page.' })).toBeVisible();
    } finally {
        await partner.close();
        await brand.close();
    }
});

test('brand registration survives logout and verification and leads to a request, not a workspace', async ({
    page,
}, info) => {
    const email = `m1-browser-register-${info.project.name}-${Date.now()}@example.test`;
    await page.goto('/brand/register');
    await page.getByLabel('Your name').fill('Registered brand');
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password', { exact: true }).fill('browser-password-123');
    await page.getByLabel('Confirm password').fill('browser-password-123');
    await page.getByRole('button', { name: 'Create account', exact: true }).click();
    await expect(page).toHaveURL(/\/verify-email$/);
    const verify = fixture('verify', email);
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    await page.goto('/brand/login');
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password', { exact: true }).fill('browser-password-123');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page).toHaveURL(/\/verify-email$/);
    await page.goto(verify.url);
    // Brand workspaces are created only after review; the full journey is in brand-approval.spec.ts.
    await expect(page).toHaveURL(/\/brand\/requests$/);
    await expect(page.getByRole('heading', { name: 'Request a Brand workspace', level: 1 })).toBeVisible();
    await expect(page.getByText('One step remains')).toBeVisible();
    await clean(page);
});
