import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';
import { fixture, isMobile, login, mutate, smallTouchTargets } from './helpers';

async function check(page: Page, mobile: boolean): Promise<void> {
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (mobile) expect(await smallTouchTargets(page)).toEqual([]);
}

test('a brand sends an enquiry from a published kit and the creator receives it as a lead (D50)', async ({
    page,
}, info) => {
    test.setTimeout(120_000);
    const mobile = isMobile(info);
    const email = `m1-browser-kit-enquiry-${info.project.name}-${Date.now()}@example.test`;
    const workspace = fixture('seed-workspaces', email);
    await login(page, email);
    expect(await mutate(page, '/workspace/select', 'POST', { org_id: workspace.own })).toBe(200);
    expect(
        await mutate(page, '/media-kit', 'PUT', {
            title: 'Maya Santos',
            bio: '<p>Lifestyle creator in Metro Manila.</p>',
            published: true,
            consent: true,
            template: 'spotlight',
            sections: { rates: { visible: true, mode: 'on_request', currency: 'PHP', packages: [] } },
            version: 0,
        }),
    ).toBe(200);

    // The creator turns the form on in the editor.
    await page.goto('/partner/media-kit');
    const toggle = page.getByLabel(/Accept enquiries from this media kit/);
    await expect(page.getByText("Brands can't contact you from this media kit yet.")).toBeVisible();
    await toggle.check();
    await page.getByLabel(/I agree to publish/).check();
    await expect(page.getByLabel(/I agree to publish/)).toHaveAccessibleName(/an enquiry form/);
    await page.getByRole('button', { name: 'Save media kit', exact: true }).click();
    await expect(page.getByText('All changes saved')).toBeVisible();
    await check(page, mobile);

    const kitId = await page.evaluate(
        async () =>
            (await (await fetch('/public-presence', { headers: { Accept: 'application/json' } })).json()).kit.id,
    );
    const visitorContext = await page
        .context()
        .browser()!
        .newContext({ viewport: page.viewportSize()!, baseURL: info.project.use.baseURL, isMobile: mobile });
    const visitor = await visitorContext.newPage();
    try {
        await visitor.goto(`/kits/${kitId}`);
        await expect(visitor.getByRole('link', { name: 'Get in touch' })).toHaveAttribute(
            'href',
            `/kits/${kitId}/contact`,
        );
        await check(visitor, mobile);
        await visitor.getByRole('link', { name: 'Contact', exact: true }).click();
        await expect(
            visitor.getByRole('heading', { level: 1, name: 'Send your details to Maya Santos' }),
        ).toBeVisible();
        await check(visitor, mobile);
        await visitor.getByLabel('Client name (individual or business)').fill('Northline Living');
        await visitor.getByLabel('Contact name').fill('Avery Lane');
        await visitor.getByLabel('Client email').fill('avery@example.test');
        await visitor.getByLabel('Message (optional)').fill('A spring campaign with two Reels.');
        await visitor.getByLabel(/I agree to share these details with Maya Santos/).check();
        // A person takes a few seconds; faster posts are treated as automated and kept nowhere.
        await visitor.waitForTimeout(3_500);
        await visitor.getByRole('button', { name: 'Send enquiry' }).click();
        await expect(visitor.getByText('Enquiry sent. Maya Santos can now follow up with you.')).toBeVisible();
        await check(visitor, mobile);
    } finally {
        await visitorContext.close();
    }

    // The enquiry is a private lead with the message in its notes.
    const leads = await page.evaluate(
        async () =>
            (await (await fetch('/public-presence', { headers: { Accept: 'application/json' } })).json()).summary,
    );
    expect(leads.leads).toBe(1);
    await page.goto('/partner/leads?q=Northline');
    await expect(page.getByText('Northline Living').locator('visible=true').first()).toBeVisible();
});
