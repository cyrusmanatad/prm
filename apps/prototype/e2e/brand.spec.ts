import AxeBuilder from '@axe-core/playwright';
import { expect, test as base, type Page } from '@playwright/test';

/** Every test also proves that the page is quiet: no console problem, and no request that leaves the app. */
const test = base.extend<{ quiet: void }>({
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

async function open(page: Page, address: string) {
    await page.goto(address);
    await expect(page.locator('#main h1')).toBeAttached();
}

async function expectNoViolations(page: Page) {
    await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ html }) => html).join(' | ')}`)).toEqual([]);
}

async function expectFits(page: Page) {
    const [content, screen] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    expect(content).toBe(screen);
}

const main = (page: Page) => page.locator('#main');
const heading = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name });
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const said = (page: Page, text: string | RegExp) => page.getByRole('status').filter({ hasText: text });
const warned = (page: Page, text: string | RegExp) => page.getByRole('alert').filter({ hasText: text });

/** Both sides live in one store, which a new page load would start again. So the tests change sides as a person does. */
async function changeSide(page: Page, from: string, to: string) {
    await button(page, `Workspace: ${from}`).click();
    await page.getByRole('menuitemradio', { name: to }).click();
    await expect(button(page, `Workspace: ${to}`)).toBeVisible();
}
const STUDIO = 'Mara Linde Studio Partner';
const BRAND = 'Brindlecote Ceramics Brand';

async function goTo(page: Page, area: string) {
    const nav = page.getByRole('navigation', { name: 'Main' });
    const link = nav.getByRole('link', { name: area, exact: true });
    if (!(await link.isVisible())) await nav.getByRole('button', { name: 'More' }).click();
    await page.getByRole('link', { name: area, exact: true }).first().click();
    await expect(heading(page, area)).toBeVisible();
}

for (const [name, address] of [
    ['roster', '/brand/partners?data=busy'],
    ['roster without partners', '/brand/partners?data=empty'],
    ['invitation', '/brand/partners/new'],
    ['partner record as tabs', '/brand/partners/priya-dunmore?tab=setup'],
    ['partner record as one page', '/brand/partners/tomas-rell?record=page'],
    ['campaigns', '/brand/campaigns'],
    ['draft brief', '/brand/campaigns/spring-glazes'],
    ['shared brief', '/brand/campaigns/winter-tables'],
    ['rewards', '/brand/rewards?data=busy'],
    ['claim', '/brand/rewards/w1'],
    ['offer form', '/brand/rewards/new'],
    ['setup reviews', '/brand/setup-reviews?show=all'],
    ['partners that ended', '/brand/setup-reviews?show=ended'],
    ['partner that ended', '/brand/setup-reviews/wystan-corrie'],
    ['contract templates', '/brand/setup-reviews/templates'],
    ['offer draft', '/brand/rewards/spring-tables'],
    ['failed claim', '/brand/rewards/w1?state=error'],
    ['connections', '/partner/brands'],
    ['connection as tabs', '/partner/brands/brindlecote?tab=rewards'],
    ['connection as one page', '/partner/brands/brindlecote?record=page'],
    ['sharing a lead', '/partner/brands?lead=pellwick-paper'],
    ['connection of a Professional', '/professional/brands/larkfield?tab=leads'],
] as const) {
    test(`${name}: no axe violation, and it fits at every width`, async ({ page }, { project }) => {
        await open(page, address);
        await expectNoViolations(page);
        await expectFits(page);
        await page.evaluate(() => void (document.documentElement.style.fontSize = '200%'));
        await expect(() => expectFits(page)).toPass({ timeout: 3000 });
        if (project.name === 'phone') return;
        await page.evaluate(() => void (document.documentElement.style.fontSize = ''));
        for (const width of [390, 768, 1024]) {
            await page.setViewportSize({ width, height: 900 });
            await expect(() => expectFits(page)).toPass({ timeout: 3000 });
        }
    });
}

test('a claim goes from the creator to the Brand, is approved and delivered, and both sides see it', async ({
    page,
}) => {
    await open(page, '/partner/brands');
    await main(page).getByRole('link', { name: 'Brindlecote Ceramics' }).click();
    await main(page).getByRole('link', { name: 'See the offer: You can claim €60' }).click();
    await button(page, 'Claim €60').click();
    const form = page.getByRole('dialog', { name: 'Claim €60' });
    await expect(form.getByRole('checkbox', { name: /Pellwick Paper/ })).toBeChecked();
    await form.getByLabel('Note for Brindlecote Ceramics').fill('I introduced them at the paper fair.');
    await expectNoViolations(page);
    await form.getByRole('button', { name: 'Send claim' }).click();
    await expect(said(page, 'Brindlecote Ceramics has your claim for €60.')).toBeAttached();
    const claim = main(page).getByRole('listitem').filter({ hasText: 'Waiting for a decision' });
    await expect(claim.getByRole('heading', { name: '€60' }), 'the new claim has the focus').toBeFocused();
    await expect(button(page, 'Claim €60')).toHaveCount(0);

    await changeSide(page, STUDIO, BRAND);
    await expect(main(page).getByRole('link', { name: 'Review claim: Mara Linde Studio' })).toBeVisible();
    await goTo(page, 'Rewards');
    await main(page).getByRole('link', { name: 'Mara Linde Studio claims €60' }).click();
    await expect(main(page).getByText('I introduced them at the paper fair.')).toBeVisible();
    await expect(main(page).getByRole('link', { name: 'Pellwick Paper' })).toBeVisible();
    await button(page, 'Approve €60').click();
    await expect(said(page, 'Approved: €60 for Mara Linde Studio.')).toBeAttached();
    await expect(page.locator('#main :focus')).toHaveCount(1);

    await changeSide(page, BRAND, STUDIO);
    await expect(
        main(page)
            .getByText(/approved/i)
            .first(),
        'the creator reads it on Home',
    ).toBeVisible();

    await changeSide(page, STUDIO, BRAND);
    await goTo(page, 'Rewards');
    await main(page).getByRole('link', { name: 'Mara Linde Studio claimed €60' }).click();
    await main(page).getByLabel('Reference').fill('Transfer 3007');
    await button(page, 'Record delivery').click();
    await expect(said(page, 'Recorded: €60 delivered.')).toBeAttached();
    await expect(button(page, 'Take approval back')).toHaveCount(0);

    await changeSide(page, BRAND, STUDIO);
    await goTo(page, 'Brands');
    await main(page).getByRole('link', { name: 'Brindlecote Ceramics' }).click();
    await main(page)
        .getByRole('link', { name: /^Rewards/ })
        .click();
    await expect(main(page).getByText('Reference from Brindlecote Ceramics: Transfer 3007')).toBeVisible();
    await expectNoViolations(page);
});

test('a refusal needs a reason, and the creator reads it', async ({ page }) => {
    await open(page, '/partner/brands/brindlecote?tab=rewards');
    await button(page, 'Claim €60').click();
    await button(page, 'Send claim').click();
    await expect(said(page, 'has your claim')).toBeAttached();
    await changeSide(page, STUDIO, BRAND);
    await goTo(page, 'Rewards');
    await main(page).getByRole('link', { name: 'Mara Linde Studio claims €60' }).click();
    await button(page, 'Refuse').click();
    const dialog = page.getByRole('alertdialog', { name: 'Refuse the claim of Mara Linde Studio?' });
    await dialog.getByRole('button', { name: 'Refuse claim' }).click();
    await expect(dialog, 'no reason, no refusal').toBeVisible();
    await dialog.getByRole('textbox').fill('We met Pellwick a year ago.');
    await expectNoViolations(page);
    await dialog.getByRole('button', { name: 'Refuse claim' }).click();
    await expect(said(page, 'Refused. Mara Linde Studio sees your reason now.')).toBeAttached();
    await expect(button(page, /^Approve/)).toHaveCount(0);

    await changeSide(page, BRAND, STUDIO);
    await goTo(page, 'Brands');
    await main(page).getByRole('link', { name: 'Brindlecote Ceramics' }).click();
    await main(page)
        .getByRole('link', { name: /^Rewards/ })
        .click();
    await expect(main(page).getByText('We met Pellwick a year ago.')).toBeVisible();
    await expect(button(page, 'Claim €60'), 'the lead is free again').toBeVisible();
});

test('another amount needs a reason', async ({ page }) => {
    await open(page, '/brand/rewards/w1');
    await main(page).getByLabel('Amount in EUR').fill('120');
    await button(page, 'Approve €120').click();
    const reason = main(page).getByLabel('Why another amount');
    await expect(reason).toBeFocused();
    await reason.fill('One of the two leads came through both of us.');
    await button(page, 'Approve €120').click();
    await expect(said(page, 'Approved: €120 for Tomas Rell.')).toBeAttached();
});

test('a save that fails keeps the entries, and the next one works', async ({ page }) => {
    await open(page, '/brand/rewards/w1?save=fails');
    await button(page, 'Approve €150').click();
    await expect(warned(page, 'Not saved')).toBeVisible();
    await button(page, 'Approve €150').click();
    await expect(said(page, 'Approved: €150 for Tomas Rell.')).toBeAttached();
});

test('a decision that someone else made first is shown, not overwritten', async ({ page }) => {
    await open(page, '/brand/rewards/w1?save=conflict');
    await button(page, 'Approve €150').click();
    await expect(warned(page, 'Someone else decided first.')).toBeVisible();
    await expect(page.locator('#main :focus')).toHaveCount(1);
    await expect(button(page, 'Approve €150')).toHaveCount(0);
});

test('a conflict in a shared lead shows the other text, and the next save replaces it knowingly', async ({ page }) => {
    await open(page, '/partner/brands?lead=pellwick-paper&save=conflict');
    await button(page, 'Change what Brindlecote Ceramics sees of Pellwick Paper').click();
    const form = page.getByRole('dialog', { name: 'What Brindlecote Ceramics sees' });
    await form.getByLabel('Summary').fill('They decide in January.');
    await form.getByRole('button', { name: 'Save changes' }).click();
    await expect(warned(page, 'Someone else saved this first')).toBeVisible();
    await expect(form.getByText(/^Saved by someone else:/).first()).toBeVisible();
    await expect(form.getByLabel('Summary')).toHaveValue('They decide in January.');
    await form.getByRole('button', { name: 'Save changes' }).click();
    await expect(form).toHaveCount(0);
    await expect(said(page, 'Brindlecote Ceramics sees your changes now.')).toBeAttached();
});

test('a lead is shared from its record, arrives at the Brand, and is taken away again', async ({ page }) => {
    await open(page, '/partner/leads/fernhollow');
    await main(page).getByRole('link', { name: 'Share with a Brand' }).click();
    await expect(heading(page, 'Share Fernhollow')).toBeVisible();
    await button(page, 'Share Fernhollow with Brindlecote Ceramics').click();
    const form = page.getByRole('dialog', { name: 'Share with Brindlecote Ceramics' });
    await form.getByLabel('Summary').fill('A guesthouse with nine tables.');
    await expectNoViolations(page);
    await form.getByRole('button', { name: 'Share lead' }).click();
    await expect(said(page, 'Brindlecote Ceramics sees Fernhollow now.')).toBeAttached();
    await expect(button(page, 'Change what Brindlecote Ceramics sees of Fernhollow')).toBeFocused();

    await changeSide(page, STUDIO, BRAND);
    await goTo(page, 'Leads');
    await main(page).getByRole('link', { name: 'Fernhollow' }).click();
    await expect(main(page).getByText('A guesthouse with nine tables.')).toBeVisible();

    await changeSide(page, BRAND, STUDIO);
    await goTo(page, 'Brands');
    await main(page).getByRole('link', { name: 'Brindlecote Ceramics' }).click();
    await main(page)
        .getByRole('link', { name: /^Shared leads/ })
        .click();
    await button(page, 'Stop sharing Fernhollow with Brindlecote Ceramics').click();
    const dialog = page.getByRole('alertdialog', { name: 'Stop sharing Fernhollow with Brindlecote Ceramics?' });
    await expect(dialog).toContainText('Brindlecote Ceramics can no longer see it or its changes.');
    await dialog.getByRole('button', { name: 'Stop sharing' }).click();
    await expect(said(page, 'Brindlecote Ceramics no longer sees Fernhollow.')).toBeAttached();
    await expect(main(page).getByRole('link', { name: 'Fernhollow' })).toHaveCount(0);
});

test('a Brand checks a contract and a changed payout method', async ({ page }) => {
    await open(page, '/brand/setup-reviews');
    await main(page).getByRole('link', { name: 'Juniper Hale' }).click();
    await button(page, 'Ask for a new copy').click();
    const dialog = page.getByRole('alertdialog', { name: 'Ask Juniper Hale for a new copy?' });
    await dialog.getByRole('textbox').fill('Page two is missing.');
    await dialog.getByRole('button', { name: 'Ask for a new copy' }).click();
    await expect(said(page, 'Juniper Hale sees that you need a new copy.')).toBeAttached();
    await expect(main(page).getByRole('heading', { name: 'Contract', exact: true })).toBeFocused();
    await expect(main(page).getByText('Page two is missing.')).toBeVisible();

    await goTo(page, 'Setup reviews');
    await expect(main(page).getByRole('link', { name: 'Juniper Hale' })).toHaveCount(0);
    await main(page).getByRole('link', { name: 'Priya Dunmore' }).click();
    await button(page, 'I confirmed it with them').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Confirm the change' }).click();
    await expect(said(page, 'The payout method of Priya Dunmore is confirmed.')).toBeAttached();
    await expect(button(page, 'I confirmed it with them')).toHaveCount(0);
    // Only the last digits ever reach the page.
    expect(await main(page).textContent()).not.toMatch(/\d{6,}/);
});

test('a signed contract goes from the creator to the Brand and back', async ({ page }) => {
    await open(page, '/partner/brands/brindlecote?tab=setup');
    const field = page.getByLabel('Signed contract as a PDF');
    await field.setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('x') });
    await expect(warned(page, 'Choose a PDF of at most 10 MB.')).toBeVisible();
    await field.setInputFiles({ name: 'signed.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') });
    await expect(said(page, 'Brindlecote Ceramics has your signed copy.')).toBeAttached();
    await changeSide(page, STUDIO, BRAND);
    await goTo(page, 'Setup reviews');
    await main(page).getByRole('link', { name: 'Mara Linde Studio' }).click();
    await button(page, 'Accept contract').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Accept contract' }).click();
    await expect(said(page, 'The contract of Mara Linde Studio is accepted.')).toBeAttached();
});

test('a brief is written, shared with one partner, and fixed from then on', async ({ page }) => {
    await open(page, '/brand/campaigns/new');
    await main(page).getByLabel('Title').fill('Small cups');
    await button(page, 'Save draft').click();
    await expect(heading(page, 'Small cups')).toBeVisible();
    await button(page, 'Share the brief').click();
    await expect(main(page).getByLabel('The brief')).toBeFocused();
    await main(page).getByLabel('The brief').fill('Show the cup in one hand.');
    await main(page).getByLabel('Due').fill('2027-02-01');
    await main(page).getByRole('combobox', { name: 'Partner' }).click();
    await page.getByRole('option', { name: 'Mara Linde Studio' }).click();
    await button(page, 'Share the brief').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Share brief' }).click();
    await expect(said(page, 'The brief is shared with Mara Linde Studio.')).toBeAttached();
    await expect(main(page).getByRole('textbox')).toHaveCount(0);

    await changeSide(page, BRAND, STUDIO);
    await goTo(page, 'Brands');
    await main(page).getByRole('link', { name: 'Brindlecote Ceramics' }).click();
    await main(page)
        .getByRole('link', { name: /^Campaigns/ })
        .click();
    await expect(main(page).getByText('Show the cup in one hand.')).toBeVisible();
});

test('an invitation shows its link once, and can be taken back', async ({ page }) => {
    await open(page, '/brand/partners/new');
    await main(page).getByLabel('Email', { exact: true }).fill('not an address');
    await button(page, 'Invite').click();
    await expect(main(page).getByLabel('Email', { exact: true })).toBeFocused();
    await main(page).getByLabel('Email', { exact: true }).fill('nell@harbour.example');
    await button(page, 'Invite').click();
    await expect(main(page).getByLabel('Link for nell@harbour.example')).toBeFocused();
    await main(page).getByRole('link', { name: 'Back to Partners' }).click();
    await button(page, 'Take back the invitation for nell@harbour.example').click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Take back invitation' }).click();
    await expect(said(page, 'The invitation for nell@harbour.example no longer works.')).toBeAttached();
    await expect(main(page).getByRole('heading', { name: 'Invitations' })).toBeFocused();
});

test('ending a partnership names what is lost, and both sides no longer see each other', async ({ page }) => {
    await open(page, '/partner/brands/brindlecote');
    await button(page, 'More for Brindlecote Ceramics').click();
    await page.getByRole('menuitem', { name: 'End the partnership' }).click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toContainText('Brindlecote Ceramics can no longer see 1 shared lead.');
    await dialog.getByRole('button', { name: 'End partnership' }).click();
    await expect(said(page, 'The partnership with Brindlecote Ceramics has ended.')).toBeAttached();
    await expect(heading(page, 'Brands')).toBeVisible();
    await expect(main(page).getByRole('link', { name: 'Brindlecote Ceramics' })).toHaveCount(0);
    await changeSide(page, STUDIO, BRAND);
    await goTo(page, 'Partners');
    await expect(main(page).getByRole('link', { name: 'Mara Linde Studio' })).toHaveCount(0);
});

test('the Brand keeps contracts and details of a partner that ended, and no payout method', async ({ page }) => {
    await open(page, '/brand/partners/tomas-rell');
    await button(page, 'More for Tomas Rell').click();
    await page.getByRole('menuitem', { name: 'End the partnership' }).click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toContainText('1 claim that waits for a decision is cancelled.');
    await expect(dialog).toContainText('the business details as last shared and the signed contracts');
    await expect(dialog).toContainText('your sign-up link, which is on');
    await dialog.getByRole('button', { name: 'End partnership' }).click();
    await expect(heading(page, 'Partners')).toBeVisible();
    await goTo(page, 'Setup reviews');
    await button(page, /^Ended/).click();
    await main(page).getByRole('link', { name: 'Tomas Rell' }).click();
    await expect(main(page).getByText('rell-agreement.pdf')).toBeVisible();
    await expect(main(page).getByText('3 Tanner Lane, Oldbridge')).toBeVisible();
    await expect(main(page).getByText('No longer available, because the partnership has ended.')).toBeVisible();
    await expect(main(page).getByText('rell.example', { exact: false })).toHaveText(['tomas@rell.example']);
});

test('an approved reward is named before the end, and its payout method is gone after it', async ({ page }) => {
    await open(page, '/partner/brands/brindlecote?tab=rewards');
    await button(page, 'Claim €60').click();
    await button(page, 'Send claim').click();
    await expect(said(page, 'has your claim')).toBeAttached();
    await changeSide(page, STUDIO, BRAND);
    await goTo(page, 'Rewards');
    await main(page).getByRole('link', { name: 'Mara Linde Studio claims €60' }).click();
    await button(page, 'Approve €60').click();
    await expect(main(page).getByText('Quayside Bank •••• 1234')).toBeVisible();
    await changeSide(page, BRAND, STUDIO);
    await goTo(page, 'Brands');
    await main(page).getByRole('link', { name: 'Brindlecote Ceramics' }).click();
    await button(page, 'More for Brindlecote Ceramics').click();
    await page.getByRole('menuitem', { name: 'End the partnership' }).click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toContainText('€60 is approved but not delivered.');
    await expect(dialog).toContainText('your claims and rewards from it');
    await dialog.getByRole('button', { name: 'End partnership' }).click();
    await expect(heading(page, 'Brands')).toBeVisible();
    await changeSide(page, STUDIO, BRAND);
    await goTo(page, 'Rewards');
    await main(page).getByRole('link', { name: 'A former partner claimed €60' }).click();
    await expect(main(page).getByText('No longer available, because the partnership ended')).toBeVisible();
    await expect(main(page).getByText('No longer shared with you.')).toBeVisible();
    await expect(main(page).getByText('•••• 1234')).toHaveCount(0);
});

test('a deleted lead has no name left in a claim', async ({ page }) => {
    await open(page, '/partner/brands/brindlecote?tab=rewards');
    await button(page, 'Claim €60').click();
    await button(page, 'Send claim').click();
    await expect(said(page, 'has your claim')).toBeAttached();
    await main(page)
        .getByRole('link', { name: /^Shared leads/ })
        .click();
    await main(page).getByRole('link', { name: 'Pellwick Paper' }).click();
    await button(page, 'More for Pellwick Paper').click();
    await page.getByRole('menuitem', { name: /Delete/ }).click();
    await page
        .getByRole('alertdialog')
        .getByRole('button', { name: /Delete/ })
        .click();
    await expect(heading(page, 'Leads')).toBeVisible();
    await changeSide(page, STUDIO, BRAND);
    await goTo(page, 'Rewards');
    await button(page, /^Closed/).click();
    await main(page).getByRole('link', { name: 'Mara Linde Studio claimed €60' }).click();
    await expect(main(page).getByText('Deleted lead')).toBeVisible();
    await expect(main(page).getByText('A lead behind it was deleted.')).toBeVisible();
    await expect(main(page).getByText('Pellwick')).toHaveCount(0);
});

for (const [what, address, share, ask] of [
    ['a brief', '/brand/campaigns/spring-glazes?save=conflict', 'Share the brief', 'Share brief'],
    ['an offer', '/brand/rewards/spring-tables?save=conflict', 'Share with partners', 'Share offer'],
] as const) {
    test(`a conflict while sharing ${what} shows the other version, and sharing again works`, async ({ page }) => {
        await open(page, address);
        if (what === 'a brief') {
            await main(page).getByLabel('The brief').fill('Show the glaze in daylight.');
            await main(page).getByLabel('Due').fill('2027-03-01');
            await main(page).getByRole('combobox', { name: 'Partner' }).click();
            await page.getByRole('option', { name: 'Tomas Rell' }).click();
        } else {
            await button(page, share).click();
            await expect(main(page).getByLabel('Claims from')).toBeFocused();
            await main(page).getByLabel('Claims from').fill('2026-12-01');
            await main(page).getByLabel('Claims until').fill('2026-12-16');
            await main(page).getByLabel('Terms', { exact: true }).fill('For the first order.');
            await button(page, share).click();
            await expect(main(page).getByLabel('Claims until'), 'it must not be over').toBeFocused();
            await main(page).getByLabel('Claims until').fill('2027-03-31');
        }
        await button(page, share).click();
        await page.getByRole('dialog').getByRole('button', { name: ask }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(warned(page, 'Not shared. Someone else changed it first')).toBeVisible();
        await expect(page.locator('#main :focus')).toContainText('Not shared.');
        await expect(main(page).getByText(what === 'a brief' ? /maker’s mark/ : '5 at most')).toBeVisible();
        await expectNoViolations(page);
        await button(page, share).click();
        await page.getByRole('dialog').getByRole('button', { name: ask }).click();
        await expect(
            said(page, what === 'a brief' ? 'The brief is shared with Tomas Rell.' : 'is shared.'),
        ).toBeAttached();
        await expect(button(page, share)).toHaveCount(0);
        await expect(page.locator('#main h1')).toBeFocused();
    });
}

for (const [what, address, start, ask] of [
    ['refusing', '/brand/rewards/w1?save=conflict', 'Refuse', 'Refuse claim'],
    ['taking an approval back', '/brand/rewards/w3?save=conflict', 'Take approval back', 'Take approval back'],
] as const) {
    test(`a conflict while ${what} says so, and keeps the reason and the focus`, async ({ page }) => {
        await open(page, address);
        await button(page, start).click();
        const dialog = page.getByRole('alertdialog');
        await dialog.getByRole('textbox').fill('x'.repeat(501));
        await dialog.getByRole('button', { name: ask }).click();
        await expect(dialog.getByText('This has 501 characters. Use at most 500.')).toBeVisible();
        await dialog.getByRole('textbox').fill('We knew them before.');
        await dialog.getByRole('button', { name: ask }).click();
        await expect(dialog.getByRole('alert')).toContainText('Someone else changed it first.');
        await expect(dialog.getByRole('textbox')).toHaveValue('We knew them before.');
        await dialog.getByRole('button', { name: 'Close' }).click();
        await expect(main(page).getByText('Your reason was not sent')).toBeVisible();
        await expect(main(page).getByText('We knew them before.')).toBeVisible();
        await expect(page.locator('#claim-decision')).toBeFocused();
    });
}

test('a colleague who claims first is named, and the focus goes to that claim', async ({ page }) => {
    await open(page, '/partner/brands/brindlecote?tab=rewards&save=conflict');
    await button(page, 'Claim €60').click();
    await button(page, 'Send claim').click();
    await expect(warned(page, 'Someone else in your workspace has claimed this already')).toBeVisible();
    await expect(button(page, 'Send claim')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('[data-claim] h4').first()).toBeFocused();
});

test('unsent text stays after a look at another page, in a brief and in a claim', async ({ page }) => {
    await open(page, '/brand/campaigns/spring-glazes');
    await main(page).getByLabel('The brief').fill('Show the glaze in daylight.');
    await goTo(page, 'Rewards');
    await goTo(page, 'Campaigns');
    await main(page).getByRole('link', { name: 'Spring glazes' }).click();
    await expect(main(page).getByLabel('The brief')).toHaveValue('Show the glaze in daylight.');
    await button(page, 'Use the saved brief').click();
    await expect(main(page).getByLabel('The brief')).toBeFocused();
    await expect(main(page).getByLabel('The brief')).not.toHaveValue('Show the glaze in daylight.');

    await open(page, '/partner/brands/brindlecote?tab=rewards');
    await button(page, 'Claim €60').click();
    await page.getByLabel('Note for Brindlecote Ceramics').fill('We met at the fair.');
    await page.keyboard.press('Escape');
    await expect(button(page, 'Claim €60')).toBeFocused();
    await button(page, 'Claim €60').click();
    await expect(page.getByLabel('Note for Brindlecote Ceramics')).toHaveValue('We met at the fair.');
});

test('with an ended subscription sharing stops, but nothing new is shared', async ({ page }) => {
    await open(page, '/professional/brands/larkfield?tab=leads&state=paused');
    await expect(main(page).getByText('You can still stop sharing clients and end a partnership here.')).toBeVisible();
    await expect(main(page).getByRole('button', { name: /^(Share|Change)/ })).toHaveCount(0);
    await button(page, 'Stop sharing Wrenfield Dental with Larkfield Audio').click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Stop sharing' }).click();
    await expect(said(page, 'Larkfield Audio no longer sees Wrenfield Dental.')).toBeAttached();
    await button(page, 'More for Larkfield Audio').click();
    await page.getByRole('menuitem', { name: 'End the partnership' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'End partnership' }).click();
    await expect(said(page, 'The partnership with Larkfield Audio has ended.')).toBeAttached();
    await open(page, '/professional/brands/larkfield?tab=leads&state=paused&role=manager');
    await expect(main(page).getByRole('button', { name: /^(Stop sharing|More for)/ })).toHaveCount(0);
});

test('a new contract template reaches the partner who still has to sign', async ({ page }) => {
    await open(page, '/brand/setup-reviews');
    await main(page).getByRole('link', { name: 'Contract templates' }).click();
    await page
        .getByLabel('Template for every partner as a PDF')
        .setInputFiles({ name: 'agreement-2027.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') });
    await page.getByRole('dialog').getByRole('button', { name: 'Use this template' }).click();
    await expect(main(page).getByText(/^Version 3, added on/)).toBeVisible();
    await expect(main(page).getByRole('heading', { name: 'For every partner' })).toBeFocused();
    await changeSide(page, BRAND, STUDIO);
    await goTo(page, 'Brands');
    await main(page).getByRole('link', { name: 'Brindlecote Ceramics' }).click();
    await main(page)
        .getByRole('link', { name: /^Setup/ })
        .click();
    await expect(main(page).getByText('agreement-2027.pdf')).toBeVisible();
});

test('only owners and admins decide, share and set up, and a suspended workspace shows nothing', async ({ page }) => {
    for (const [address, action] of [
        ['/brand/rewards/w1', /^Approve|^Refuse/],
        ['/brand/setup-reviews/juniper-hale', /^Accept|^Ask for/],
        ['/brand/partners/tomas-rell', /^More for Tomas/],
        ['/partner/brands?lead=fernhollow', /^Share/],
        ['/partner/brands/brindlecote?tab=rewards', /^Claim/],
        ['/partner/brands/brindlecote?tab=setup', /^Upload|^Save method|^Stop/],
    ] as const) {
        await open(page, address);
        await expect(main(page).getByRole('button', { name: action }).first()).toBeVisible();
        for (const role of ['manager', 'viewer']) {
            await open(page, `${address}${address.includes('?') ? '&' : '?'}role=${role}`);
            await expect(main(page).getByRole('button', { name: action }), `${address} as ${role}`).toHaveCount(0);
        }
        await page.goto(`${address}${address.includes('?') ? '&' : '?'}state=paused`);
        await expect(heading(page, 'This workspace is suspended')).toBeVisible();
    }
    await open(page, '/professional/brands/larkfield');
    await expect(main(page).getByRole('link', { name: /^(Rewards|Setup|Campaigns)/ })).toHaveCount(0);
});

test('the partner record is tabs or one page, and an address opens its part in both', async ({ page }) => {
    await open(page, '/brand/partners/tomas-rell?tab=campaigns');
    const parts = page.getByRole('navigation', { name: 'Parts of Tomas Rell' });
    await expect(parts.getByRole('link', { name: /^Campaigns/ })).toHaveAttribute('aria-current', 'page');
    await parts.getByRole('link', { name: /^Leads/ }).click();
    await expect(page).toHaveURL(/tab=leads/);
    await page.goBack();
    await expect(main(page).getByRole('link', { name: 'Winter tables' })).toBeVisible();

    await open(page, '/brand/partners/tomas-rell?record=page&tab=rewards');
    await expect(main(page).getByRole('heading', { name: 'Rewards', exact: true })).toBeFocused();
    await parts.getByRole('link', { name: 'Setup' }).click();
    await expect(main(page).getByRole('heading', { name: 'Setup', exact: true })).toBeFocused();
    await expect(main(page).getByRole('heading', { name: 'Setup', exact: true })).toBeInViewport();
});

test('a list that did not load can be loaded again, and an unknown record says so', async ({ page }) => {
    await open(page, '/brand/rewards?state=error');
    await button(page, 'Try again').click();
    await expect(heading(page, 'Rewards')).toBeFocused();
    await open(page, '/brand/partners/nobody');
    await expect(heading(page, 'This page is not here')).toBeVisible();
});
