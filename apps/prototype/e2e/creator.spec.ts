import AxeBuilder from '@axe-core/playwright';
import { expect, test as base, type Page } from '@playwright/test';
import { doubleText, expectFits } from './fits';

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

const heading = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name });
const button = (page: Page, name: string | RegExp) =>
    page.getByRole('button', { name, exact: typeof name === 'string' });
const link = (page: Page, name: string | RegExp) => page.getByRole('link', { name, exact: typeof name === 'string' });
const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const said = (page: Page, text: string | RegExp) => page.getByRole('status').filter({ hasText: text });
const alert = (page: Page, text: string | RegExp) => page.getByRole('alert').filter({ hasText: text });
const inDialog = (page: Page, name: string) =>
    page.locator('[role=dialog], [role=alertdialog]').getByRole('button', { name, exact: true });

for (const [name, address] of [
    ['onboarding list', '/partner/onboarding?data=busy'],
    ['onboarding answers', '/professional/onboarding/o1'],
    ['onboarding form', '/client/partner/o5'],
    ['onboarding in steps', '/client/partner/o5?form=steps'],
    ['closed form', '/client/partner/none'],
    ['invoice drafts', '/professional/money?data=busy'],
    ['payments', '/partner/money?part=payments&data=busy'],
    ['invoice draft', '/partner/money/inv-1'],
    ['invoice draft with payments', '/professional/money/inv-3'],
    ['new invoice', '/partner/money/new'],
    ['payment', '/partner/money/pay-1'],
    ['media kit', '/partner/media-kit?data=busy'],
    ['first media kit', '/partner/media-kit?data=empty'],
    ['lead links', '/professional/portfolio?part=links&show=all&data=busy'],
    ['public page', '/kit/partner?data=busy'],
    ['public portfolio', '/kit/professional?data=busy'],
    ['contact form', '/kit/partner/contact?data=busy'],
    ['team', '/partner/settings/team'],
    ['settings', '/professional/settings'],
] as const) {
    test(`${name}: no axe violation, and it fits at every width`, async ({ page }, { project }) => {
        await open(page, address);
        await expectNoViolations(page);
        await expectFits(page);
        if (project.name === 'phone') {
            await doubleText(page);
            await expectFits(page);
            return;
        }
        for (const width of [390, 768, 1024]) {
            await page.setViewportSize({ width, height: 900 });
            await expectFits(page);
        }
    });
}

test('onboarding: from the request, through the client’s side, to acceptance', async ({ page }) => {
    await open(page, '/partner/onboarding');
    await link(page, 'Start onboarding').click();
    const dialog = page.getByRole('dialog', { name: 'Start onboarding' });
    await expect(page, 'the form opens over the list').toHaveURL('/partner/onboarding');
    await button(page, 'Create the link').click();
    await expect(dialog.getByText('Choose the lead this is for.')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(link(page, 'Start onboarding')).toBeFocused();
    await open(page, '/partner/onboarding/new?lead=fernhollow');
    await expect(page, 'an old link opens the dialog over the list').toHaveURL('/partner/onboarding');
    await button(page, 'Create the link').click();
    await expect(heading(page, 'Fernhollow')).toBeFocused();
    await expect(page.getByRole('textbox', { name: 'The link' })).toHaveValue(/#token=/);

    await link(page, 'Open the client’s page').click();
    await expect(page.getByRole('navigation')).toHaveCount(0);
    await button(page, 'Open the form').click();
    await expect(heading(page, 'Mara Linde Studio and Fernhollow')).toBeFocused();
    await button(page, 'Send answers').click();
    await expect(field(page, 'Your name or business')).toBeFocused();
    await field(page, 'Your name or business').fill('Fernhollow');
    await field(page, 'Contact person').fill('Wren Attley');
    await field(page, 'Email').fill('wren@fernhollow.example');
    await field(page, 'Tell us about the work').fill('Two films about the new garden.');
    await page
        .getByLabel('Choose a file')
        .setInputFiles({ name: 'garden.pdf', mimeType: 'application/pdf', buffer: Buffer.from('plan') });
    await expect(said(page, 'garden.pdf: Checked')).toBeAttached();
    await page.getByRole('checkbox').click();
    await button(page, 'Send answers').click();
    await expect(page.getByRole('heading', { name: 'Your answers are sent' })).toBeVisible();

    await link(page, /^Back/).click();
    await expect(page.getByText('Two films about the new garden.')).toBeVisible();
    await button(page, 'Ask for a change').click();
    await field(page, 'What should change').fill('Which garden is it?');
    await inDialog(page, 'Ask for the change').click();
    await expect(said(page, 'The form of Fernhollow can be changed again. No email was sent.')).toBeAttached();
    await link(page, 'Open the client’s page').click();
    await expect(page.getByText('Which garden is it?')).toBeVisible();
    await field(page, 'Tell us about the work').fill('Two films about the walled garden.');
    await page.getByRole('checkbox').click();
    await button(page, 'Send answers').click();
    await expect(page.getByRole('heading', { name: 'Your answers are sent' })).toBeVisible();

    await link(page, /^Back/).click();
    await expect(page.getByText('Changed', { exact: true })).toBeVisible();
    await button(page, 'Accept answers').click();
    await inDialog(page, 'Accept answers').click();
    await expect(said(page, 'The answers of Fernhollow are accepted.')).toBeAttached();
    await expect(heading(page, 'Fernhollow')).toBeFocused();
    await link(page, 'Open Fernhollow').click();
    await expect(page.getByText('Onboarding answers accepted').first()).toBeVisible();
});

test('onboarding: a new link asks first, ends the form that is open, and can be sent by email', async ({ page }) => {
    await open(page, '/client/partner/o5');
    await expect(page.getByText(/stays open in this browser for up to 24 hours/)).toBeVisible();
    await link(page, /^Back/).click();
    await expect(page.getByText(/^Whoever opened the last link, in that browser, for up to 24 hours/)).toBeVisible();
    const name = (await page.locator('#main h1').innerText()).trim();

    const opener = button(page, 'Make a new link');
    await opener.click();
    const question = page.getByRole('alertdialog', { name: `Make a new link for ${name}?` });
    await expect(question).toContainText('closes at once');
    await expect(inDialog(page, 'Cancel')).toBeFocused();
    await expectNoViolations(page);
    await page.keyboard.press('Escape');
    await expect(opener).toBeFocused();

    await opener.click();
    await question.getByRole('checkbox', { name: 'Also send the new link by email' }).click();
    await inDialog(page, 'Make a new link').click();
    await expect(field(page, 'Send it to')).toBeFocused();
    await field(page, 'Send it to').fill('ada@example.com');
    await inDialog(page, 'Make a new link').click();
    await expect(said(page, 'There is a new link.')).toBeAttached();
    await expect(page.getByRole('textbox', { name: 'The link' })).toHaveValue(/#token=/);
    await link(page, 'Open the client’s page').click();
    await expect(heading(page, 'You have a private form')).toBeVisible();
});

test('onboarding: after a request for a change and after acceptance, the way back is said and offered', async ({
    page,
}) => {
    for (const [ask, act] of [
        ['Ask for a change', 'Ask for the change'],
        ['Accept answers', 'Accept answers'],
    ] as const) {
        await open(page, '/partner/onboarding/o1');
        await button(page, ask).click();
        await expect(page.getByRole('dialog')).toContainText('for up to 24 hours after they opened it');
        if (ask === 'Ask for a change') await field(page, 'What should change').fill('Which room?');
        await inDialog(page, act).click();
        await expect(
            said(page, 'No email was sent. If their form is no longer open, they need a new link.'),
        ).toBeAttached();
        // One stands in the message, and one beside the answers.
        await expect(button(page, 'Make a new link')).toHaveCount(2);
        await button(page, 'Make a new link').first().click();
        await expect(page.getByRole('alertdialog')).toBeVisible();
        await expect(inDialog(page, 'Cancel')).toBeFocused();
    }
});

test('onboarding: a new file with the name of one that was sent can be removed', async ({ page }) => {
    await open(page, '/client/partner/o5');
    const files = page.getByRole('region', { name: 'Files' }).getByRole('listitem');
    const sent = await files.count();
    const name = (await files.first().innerText()).split('\n')[0]!.replace(/ [\d.]+ [KM]B.*$/, '');
    await expect(button(page, /^Remove /)).toHaveCount(0);
    await page
        .getByLabel('Choose a file')
        .setInputFiles({ name, mimeType: 'application/pdf', buffer: Buffer.from('again') });
    await expect(files).toHaveCount(sent + 1);
    await button(page, `Remove ${name}`).click();
    await inDialog(page, 'Remove file').click();
    await expect(files).toHaveCount(sent);
    await expect(button(page, /^Remove /)).toHaveCount(0);
});

for (const [name, address, label, opener] of [
    ['client form', '/client/partner/o5', 'Contact person', undefined],
    ['invoice draft', '/partner/money', 'For', 'Draft an invoice'],
    ['media kit', '/partner/media-kit', 'Title', undefined],
] as const) {
    test(`${name}: the browser asks before typed text is lost, and not without it`, async ({ page }) => {
        const asked: string[] = [];
        page.on('dialog', (dialog) => {
            asked.push(dialog.type());
            void dialog.accept();
        });
        await open(page, address);
        if (opener) await link(page, opener).click();
        await field(page, label).click();
        await page.reload();
        expect(asked).toEqual([]);
        if (opener) await link(page, opener).click();
        await field(page, label).fill('Something new');
        await page.reload();
        expect(asked).toEqual(['beforeunload']);
    });
}

test('onboarding: revoking closes the form of the client', async ({ page }) => {
    await open(page, '/partner/onboarding/o5');
    await button(page, 'Revoke access').click();
    await expect(page.getByRole('alertdialog')).toContainText('stop working at once');
    await inDialog(page, 'Revoke access').click();
    await expect(said(page, 'can no longer open the form')).toBeAttached();
    await expect(page.locator('#main h1')).toBeFocused();
    // The same address as the client has open, in the same session.
    await page.evaluate(() => {
        history.pushState(null, '', '/client/partner/o5');
        dispatchEvent(new PopStateEvent('popstate'));
    });
    await expect(heading(page, 'This form cannot be opened')).toBeVisible();
});

test('onboarding: a failed save keeps the text, and a conflict keeps both', async ({ page }) => {
    await open(page, '/client/partner/o5?save=fails');
    const brief = field(page, 'Tell us about the work');
    await brief.fill('New words');
    await button(page, 'Save for later').click();
    await expect(alert(page, 'Not saved')).toBeVisible();
    await expect(brief).toHaveValue('New words');
    await button(page, 'Save for later').click();
    await expect(said(page, 'Saved')).toBeAttached();

    await open(page, '/client/partner/o5?save=conflict');
    await brief.fill('My words');
    await button(page, 'Save for later').click();
    await expect(page.getByRole('alert').filter({ hasText: /./ })).toBeVisible();
    await expect(brief).toHaveValue('My words');
    await button(page, 'Save for later').click();
    await expect(said(page, 'Saved')).toBeAttached();
});

test('money: from a draft to a recorded payment, and back', async ({ page }) => {
    await open(page, '/professional/money');
    const opener = link(page, 'Draft an invoice');
    await opener.click();
    const dialog = page.getByRole('dialog', { name: 'Draft an invoice' });
    await expect(page, 'the draft is written over the list').toHaveURL('/professional/money');
    await field(page, 'For').fill('Kept');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
    await opener.click();
    await expect(field(page, 'For'), 'Escape keeps what was typed').toHaveValue('Kept');
    await button(page, 'Cancel').click();
    await expect(opener).toBeFocused();
    await opener.click();
    await expect(field(page, 'For'), 'Cancel forgets it').toHaveValue('');
    await button(page, 'Save draft').click();
    await expect(field(page, 'For')).toBeFocused();
    await field(page, 'For').fill('Ostler & Vane Architects');
    await field(page, 'What for').fill('One film');
    await field(page, 'Price each').fill('640');
    await button(page, 'Add a line').click();
    await expect(field(page, 'What for').nth(1)).toBeFocused();
    await button(page, 'Remove line 2').click();
    await button(page, 'Save draft').click();
    await expect(heading(page, 'Ostler & Vane Architects')).toBeVisible();
    await expect(page.getByText('It was not sent to anyone.')).toBeVisible();

    await button(page, 'Record a payment').click();
    await expect(field(page, 'Amount')).toHaveValue('640');
    await field(page, 'Reference').fill('Statement 14, line 2');
    await inDialog(page, 'Record payment').click();
    await expect(said(page, '€640 recorded and matched.')).toBeAttached();
    await expect(page.locator('#main').getByText('Received in full')).toBeVisible();
    await expect(page.locator('#main h1')).toBeFocused();

    await button(page, /^Undo the match/).click();
    await inDialog(page, 'Undo the match').click();
    await expect(field(page, 'Reason')).toBeFocused();
    await field(page, 'Reason').fill('Wrong client');
    await inDialog(page, 'Undo the match').click();
    await expect(page.getByText('Undone: Wrong client')).toBeVisible();

    await page
        .locator('#main')
        .getByRole('button', { name: /^More for/ })
        .click();
    await page.getByRole('menuitem', { name: 'Void this draft' }).click();
    await expect(page.getByRole('alertdialog')).toContainText('This cannot be undone.');
    await inDialog(page, 'Void draft').click();
    await expect(page.locator('#main').getByText('Voided', { exact: true })).toBeVisible();
    await expect(page.locator('#main h1')).toBeFocused();
});

test('money: a full plan says so, and a reference that is used is named at its field', async ({ page }) => {
    await open(page, '/professional/money?part=payments&plan=full');
    await button(page, 'Record a payment').click();
    await field(page, 'Amount').fill('10');
    await field(page, 'Reference').fill('Statement 12, line 4');
    await inDialog(page, 'Record payment').click();
    await expect(page.getByText(/This reference is already used/)).toBeVisible();
    await field(page, 'Reference').fill('Statement 15, line 1');
    await inDialog(page, 'Record payment').click();
    await expect(alert(page, 'its record quota has been reached')).toBeVisible();
    await expect(page.getByText(/This reference is already used/)).toHaveCount(0);
});

test('money: a conflict on a draft shows the saved one and keeps what was typed', async ({ page }) => {
    await open(page, '/partner/money/inv-2?part=edit&save=conflict');
    const dialog = page.getByRole('dialog', { name: 'Edit the draft' });
    await expect(dialog, 'an old link opens the dialog over the draft').toBeVisible();
    await expect(page).toHaveURL('/partner/money/inv-2?save=conflict');
    await field(page, 'For').fill('Lumenfold');
    await button(page, 'Save changes').click();
    await expect(alert(page, 'Someone else changed this draft first')).toBeVisible();
    await expect(field(page, 'For')).toHaveValue('Lumenfold');
    await button(page, 'Save changes').click();
    await expect(dialog).toBeHidden();
    await expect(heading(page, 'Lumenfold')).toBeVisible();
    await expect(said(page, 'Changes saved.')).toBeAttached();

    const edit = button(page, 'Edit');
    await edit.click();
    await field(page, 'For').fill('Kept');
    await page.keyboard.press('Escape');
    await expect(edit).toBeFocused();
    await edit.click();
    await expect(field(page, 'For'), 'Escape keeps what was typed').toHaveValue('Kept');
    await button(page, 'Cancel').click();
    await expect(edit).toBeFocused();
    await edit.click();
    await expect(field(page, 'For'), 'Cancel forgets it').toHaveValue('Lumenfold');
});

test('media kit: write, publish, receive an enquiry, and unpublish', async ({ page }, { project }) => {
    await open(page, '/partner/media-kit');
    await field(page, 'Title').fill('Mara Linde, filmmaker');
    const preview = page.getByRole('region', { name: 'Preview' });
    if (project.name === 'phone') {
        await page.getByRole('tab', { name: 'Preview' }).click();
        await expect(preview.getByRole('heading', { name: 'Mara Linde, filmmaker' })).toBeVisible();
        await page.getByRole('tab', { name: 'Edit' }).click();
    } else await expect(preview.getByRole('heading', { name: 'Mara Linde, filmmaker' })).toBeVisible();
    await page.getByRole('radio', { name: 'Classic' }).focus();
    await page.keyboard.press('Space');
    await button(page, 'Publish').click();
    await expect(page.getByRole('dialog')).toContainText('Anyone with the address');
    await inDialog(page, 'Publish').click();
    await expect(said(page, 'Your media kit is public.')).toBeAttached();
    await expect(heading(page, 'Media kit')).toBeFocused();

    await link(page, 'Open the public page').click();
    await expect(heading(page, 'Mara Linde, filmmaker')).toBeFocused();
    await link(page, 'Get in touch').click();
    await button(page, 'Send').click();
    await expect(field(page, 'Company or name')).toBeFocused();
    await field(page, 'Company or name').fill('Larkmead Tiles');
    await field(page, 'Your name').fill('Ines Corr');
    await field(page, 'Email').fill('ines@larkmead.example');
    await field(page, 'Message').fill('A series about glazing?');
    await page.getByRole('checkbox').click();
    await button(page, 'Send').click();
    await expect(heading(page, 'Your enquiry is sent')).toBeFocused();
    await link(page, 'Open the lead').click();
    await expect(heading(page, 'Larkmead Tiles')).toBeVisible();
    await expect(page.getByText('A series about glazing?')).toBeVisible();

    await page.goBack();
    await link(page, 'Back to the media kit').click();
    await link(page, /^Back/).click();
    await button(page, 'More for your media kit').click();
    await page.getByRole('menuitem', { name: 'Unpublish' }).click();
    await expect(page.getByRole('alertdialog')).toContainText('its contact form closes');
    await expect(inDialog(page, 'Cancel')).toBeFocused();
    await inDialog(page, 'Unpublish').click();
    await expect(said(page, 'Your media kit is no longer public.')).toBeAttached();
    await expect(page.locator('#main').getByText('Not public', { exact: true })).toBeVisible();
});

test('media kit: a first one starts without a contact form, and publishing offers it and asks for agreement', async ({
    page,
}) => {
    await open(page, '/partner/media-kit?data=empty');
    await button(page, 'Start writing').click();
    await expect(page.getByRole('checkbox', { name: 'Let visitors write to you' })).not.toBeChecked();
    await field(page, 'Title').fill('Mara Linde');
    await field(page, 'Introduction').fill('Slow films.');
    for (const part of ['Audience', 'Rates'])
        await page.getByRole('checkbox', { name: `Show ${part} on the page` }).click();

    const dialog = page.getByRole('dialog');
    const offer = dialog.getByRole('checkbox', { name: 'Let visitors write to you' });
    await button(page, 'Publish').click();
    await expect(dialog).toContainText('By publishing, you agree that anyone with the address can see this.');
    await expect(dialog.getByRole('listitem')).toHaveText(['Your title and introduction']);
    await expectNoViolations(page);
    await offer.click();
    await expect(dialog.getByRole('listitem')).toHaveText(['Your title and introduction', 'A contact form']);
    await inDialog(page, 'Cancel').click();
    await expect(page.getByRole('checkbox', { name: 'Let visitors write to you' }), 'as before').not.toBeChecked();

    await button(page, 'Publish').click();
    await offer.click();
    await inDialog(page, 'Publish').click();
    await expect(said(page, 'Your media kit is public.')).toBeAttached();
    await expect(page.getByRole('checkbox', { name: 'Let visitors write to you' })).toBeChecked();
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await button(page, 'Copy public link').click();
    await expect(said(page, 'Link copied.')).toBeAttached();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^http.*\/kit\/partner/);
});

test('in forced colours the chosen look, the contact button and the steps can be told apart', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
    await open(page, '/partner/media-kit');
    const names = page.getByRole('radio').locator('xpath=ancestor::label/span[last()]');
    const lines = await names.evaluateAll((all) => all.map((name) => getComputedStyle(name).textDecorationLine));
    expect(lines.filter((line) => line === 'underline')).toHaveLength(1);
    await open(page, '/kit/partner?data=busy');
    await expect(link(page, 'Get in touch')).toHaveCSS('border-top-width', '1px');
    await open(page, '/client/partner/o5?form=steps');
    const marks = page.locator('#main [aria-hidden] .size-3\\.5');
    const edges = await marks.evaluateAll((all) => all.map((mark) => getComputedStyle(mark).borderTopColor));
    expect(edges[0]).not.toBe(edges[1]);
});

test('media kit: starter text cannot be published', async ({ page }) => {
    await open(page, '/professional/portfolio?data=empty');
    await button(page, 'Start writing').click();
    await expect(field(page, 'Title')).toBeFocused();
    await button(page, 'Publish').click();
    await expect(alert(page, 'Not ready to publish')).toContainText('Title, Introduction and Services');
    await button(page, 'Save').click();
    await expect(said(page, 'Saved.')).toBeAttached();
});

for (const trouble of ['fails', 'conflict'] as const) {
    test(`media kit: what was typed survives a save that ${trouble === 'fails' ? 'fails' : 'meets another one'}`, async ({
        page,
    }) => {
        await open(page, `/partner/media-kit?save=${trouble}`);
        await field(page, 'Title').fill('Mara');
        await button(page, 'Save').click();
        await expect(alert(page, trouble === 'fails' ? 'Not saved' : 'someone else changed it first')).toBeVisible();
        await expect(field(page, 'Title')).toHaveValue('Mara');
        if (trouble === 'conflict') await expect(field(page, 'Website')).toHaveValue(/changed-by-someone-else/);
        await button(page, 'Save').click();
        await expect(said(page, 'Saved.')).toBeAttached();
    });
}

test('media kit: pictures are added, moved and removed', async ({ page }) => {
    await open(page, '/partner/media-kit');
    await button(page, 'Work 5 pictures').click();
    await button(page, 'Add a picture').click();
    await page.getByLabel('File').setInputFiles({
        name: 'dot.png',
        mimeType: 'image/png',
        buffer: Buffer.from(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
            'base64',
        ),
    });
    await inDialog(page, 'Add picture').click();
    await expect(field(page, 'What it shows')).toBeFocused();
    await field(page, 'What it shows').fill('One dot');
    await inDialog(page, 'Add picture').click();
    await expect(said(page, 'The picture is added.')).toBeAttached();
    await button(page, 'Change picture 6: One dot').click();
    await page.getByRole('menuitem', { name: 'Move forward' }).click();
    await expect(button(page, 'Change picture 5: One dot')).toBeFocused();
    await button(page, 'Change picture 5: One dot').click();
    await page.getByRole('menuitem', { name: 'Remove' }).click();
    await inDialog(page, 'Remove picture').click();
    await expect(said(page, 'The picture is removed.')).toBeAttached();
    await expect(button(page, 'Add a picture')).toBeFocused();
});

test('a lead link is shown once, brings in a lead, and stops when it is revoked', async ({ page }) => {
    await open(page, '/professional/portfolio?part=links');
    await field(page, 'Where you will use it').fill('Open day');
    await button(page, 'Make a lead link').click();
    await expect(page.getByRole('textbox', { name: 'The link' })).toHaveValue(/lead#token=/);
    await button(page, 'Dismiss').click();
    await link(page, 'Open the contact form').click();
    await expect(heading(page, 'Leave your details')).toBeVisible();
    await field(page, 'Company or name').fill('Larkmead Tiles');
    await field(page, 'Your name').fill('Ines Corr');
    await field(page, 'Email').fill('ines@larkmead.example');
    await page.getByRole('checkbox').click();
    await button(page, 'Send').click();
    await link(page, 'Open the client').click();
    await expect(heading(page, 'Larkmead Tiles')).toBeVisible();

    await page.goBack();
    await expect(heading(page, 'Leave your details')).toBeVisible();
    await link(page, /^Back/).click();
    await link(page, /^Lead links/).click();
    await expect(page.getByRole('listitem').filter({ hasText: 'Open day' })).toContainText('1 client');
    await expect(page.getByRole('textbox', { name: 'The link' })).toHaveCount(0);
    await button(page, 'Revoke Open day').click();
    await expect(page.getByRole('alertdialog')).toContainText('cannot be turned on again');
    await inDialog(page, 'Revoke link').click();
    await expect(said(page, '“Open day” is revoked.')).toBeAttached();
    await expect(button(page, 'Revoke Open day')).toHaveCount(0);
});

test('a full plan and a closed page say nothing about the workspace', async ({ page }) => {
    await open(page, '/kit/professional/contact?data=busy&plan=full');
    await field(page, 'Company or name').fill('Larkmead Tiles');
    await field(page, 'Your name').fill('Ines Corr');
    await field(page, 'Email').fill('ines@larkmead.example');
    await page.getByRole('checkbox').click();
    await button(page, 'Send').click();
    await expect(alert(page, "isn't taking new enquiries right now")).toBeVisible();
    await open(page, '/lead-link/professional/link-1?plan=full');
    await field(page, 'Company or name').fill('Larkmead Tiles');
    await field(page, 'Your name').fill('Ines Corr');
    await field(page, 'Email').fill('ines@larkmead.example');
    await page.getByRole('checkbox').click();
    await button(page, 'Send').click();
    await expect(alert(page, 'This form is temporarily paused.')).toBeVisible();
    await open(page, '/kit/partner');
    await expect(heading(page, 'This page is not public')).toBeVisible();
});

test('roles and states: only what is allowed is offered', async ({ page }) => {
    await open(page, '/partner/money?role=admin');
    await expect(heading(page, 'Only the owner opens Money')).toBeVisible();
    await open(page, '/partner/media-kit?role=viewer');
    await expect(page.getByText('You are a viewer here.')).toBeVisible();
    await expect(button(page, 'Publish')).toHaveCount(0);
    await open(page, '/partner/onboarding/o5?role=viewer');
    await expect(button(page, 'Revoke access')).toHaveCount(0);
    await open(page, '/professional/money/inv-2?state=paused');
    await expect(page.getByText('Your subscription has ended.')).toBeVisible();
    await expect(button(page, 'Record a payment')).toHaveCount(0);
    await open(page, '/partner/media-kit?state=paused');
    await expect(heading(page, 'This workspace is suspended')).toBeVisible();
    await open(page, '/partner/settings/team?state=paused');
    await expect(heading(page, 'Team')).toBeVisible();
    await expect(button(page, 'Invite someone')).toHaveCount(0);
    for (const area of ['onboarding', 'money', 'media-kit']) {
        await open(page, `/partner/${area}?state=error`);
        await button(page, 'Try again').click();
        await expect(page.locator('#main h1')).toBeFocused();
        await expect(button(page, 'Try again')).toHaveCount(0);
    }
});

test('the team is marked as a concept, and says so after every step', async ({ page }) => {
    await open(page, '/partner/settings');
    await link(page, 'Open the concept').click();
    await expect(page.getByRole('heading', { name: 'WeavDash cannot do this yet' })).toBeVisible();
    await button(page, 'Invite someone').click();
    await field(page, 'Email').fill('noor@linde.example');
    await inDialog(page, 'Invite').click();
    await expect(said(page, 'Nothing was sent or saved.')).toBeAttached();
    const role = page.getByRole('combobox', { name: 'Role of Tobin Ashe' });
    await role.click();
    await page.getByRole('option', { name: 'Viewer' }).click();
    await expect(page.getByRole('alertdialog', { name: 'Change Tobin Ashe to viewer?' })).toBeVisible();
    await expect(inDialog(page, 'Cancel')).toBeFocused();
    await inDialog(page, 'Cancel').click();
    await expect(role).toBeFocused();
    await expect(role).toHaveText('Manager');
    await role.click();
    await page.getByRole('option', { name: 'Owner' }).click();
    await expect(said(page, 'Tobin Ashe is now owner.')).toBeAttached();
    // Now that there are two, the first can step back, and is asked.
    await page.getByRole('combobox', { name: 'Role of Mara Linde' }).click();
    await page.getByRole('option', { name: 'Admin' }).click();
    await expect(page.getByRole('alertdialog', { name: 'Change your own role to admin?' })).toBeVisible();
    await inDialog(page, 'Change role').click();
    await expect(said(page, 'Mara Linde is now admin.')).toBeAttached();
    await expect(page.getByRole('combobox', { name: 'Role of Mara Linde' })).toBeFocused();
    await button(page, 'Remove Ines Corr').click();
    await expect(page.getByRole('alertdialog')).toContainText('loses access to Mara Linde Studio');
    await inDialog(page, 'Remove member').click();
    await expect(page.getByText('ines@linde.example')).toHaveCount(0);
    await expect(heading(page, 'Team')).toBeFocused();
});
