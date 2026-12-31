import type { Page } from '@playwright/test';
import { recorded, WORKSPACE } from '../test/support/recorded';
import { Account, OTHER } from './support/account';
import { expect, held, test } from './support/api';
import { expectArrival, expectSound, heading, refocus } from './support/page';

const LEADS = `/w/${WORKSPACE}/leads`;

async function signIn(page: Page, password = 'synthetic-password') {
    await page.getByLabel('Email address').fill(' person@example.test ');
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
}

test('signing in leads back to the page that was asked for, with its filters', async ({ page, api }) => {
    new Account(api, 'sign_in');
    await page.goto(`${LEADS}?stage=pitched&q=Aster`);
    await expect(heading(page, 'Sign in to WeavDash')).toBeVisible();
    // What was searched for can be a name. It is not kept.
    expect(page.url()).not.toContain('Aster');
    await expect(page).toHaveURL(/\/\?return=/);
    await expectSound(page);

    await signIn(page);
    await expectArrival(page, 'Leads');
    await expect(page).toHaveURL(`${LEADS}?stage=pitched`);
    expect(api.sent('POST /login')[0]?.postDataJSON()).toEqual({
        email: 'person@example.test',
        password: 'synthetic-password',
    });
    // Only entering credits the sign-in, and only to the workspace that was opened.
    expect(api.sent('POST /workspace/enter').map((request) => request.postDataJSON() as unknown)).toEqual([
        { workspace_id: WORKSPACE },
    ]);
    // Back does not return to the form.
    await page.goBack().catch(() => null);
    await expect(heading(page, 'Sign in to WeavDash')).toHaveCount(0);
});

test('someone with one workspace goes straight into it, and with several chooses', async ({ page, api }) => {
    const account = new Account(api, 'sign_in');
    await page.goto('/');
    await signIn(page);
    await expect(heading(page, 'Choose a workspace')).toBeFocused();
    await expectSound(page);
    await page.getByRole('link', { name: /Second Studio/ }).click();
    await expect(page).toHaveURL(`/w/${OTHER}/leads`);
    await expect(heading(page, 'Leads')).toBeVisible();
    // The board loads its code after the page. WebKit calls it an error if the page is left before that.
    await expect(page.locator('[data-row]').first()).toBeVisible();

    account.workspaces = account.workspaces.slice(0, 1);
    await page.goto('/');
    await expect(page).toHaveURL(LEADS);
    await expect(heading(page, 'Leads')).toBeVisible();
    await expect(page.locator('[data-row]').first()).toBeVisible();
    account.workspaces = [];
    await page.goto('/');
    await expect(heading(page, 'You have no workspace yet')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Create a workspace' })).toHaveAttribute('href', '/workspaces');
});

test('another person does not land in the workspace of the one before', async ({ page, api }) => {
    const account = new Account(api, 'sign_in');
    account.user = { id: 2, name: 'Nia Next', email: 'nia@example.test' };
    account.workspaces = account.workspaces.slice(1);
    await page.goto(`/?ended=session_ended&return=${encodeURIComponent(`${LEADS}/new`)}`);
    await expect(page.getByText('Your session ended. Sign in again to continue.')).toBeVisible();
    await signIn(page);
    await expect(heading(page, 'Choose a workspace')).toBeFocused();
    await expect(page.getByText('The page you asked for is not available to this account.')).toBeVisible();
    await expectSound(page);
    await page.getByRole('link', { name: /Second Studio/ }).click();
    await expect(page).toHaveURL(`/w/${OTHER}/leads`);
    for (const request of api.requests) {
        expect(request.headers()['x-workspace-id']).not.toBe(WORKSPACE);
        expect(request.postData() ?? '').not.toContain(WORKSPACE);
    }
});

for (const target of [
    '//evil.example',
    '/\\evil.example',
    'https://evil.example/w/',
    'javascript:alert(1)',
    '/?return=/',
]) {
    test(`a return to ${target} is not followed`, async ({ page, api, baseURL }) => {
        new Account(api, 'sign_in');
        await page.goto(`/?return=${encodeURIComponent(target)}`);
        await signIn(page);
        await expect(heading(page, 'Choose a workspace')).toBeVisible();
        expect(new URL(page.url()).origin).toBe(baseURL);
    });
}

for (const [scenario, text] of [
    ['wrong-password', 'These credentials do not match our records.'],
    ['account-suspended', 'access is suspended. Contact support.'],
    ['locked-out', 'Too many login attempts. Please try again in 60 seconds.'],
] as const) {
    test(`${scenario} is explained at the field, and the password is typed again`, async ({ page, api }) => {
        new Account(api, 'sign_in');
        api.on('POST /login', `post-login/${scenario}`);
        await page.goto('/');
        await signIn(page);
        const email = page.getByLabel('Email address');
        await expect(email).toHaveAccessibleDescription(new RegExp(text));
        await expect(email).toBeFocused();
        await expect(email).toHaveValue('person@example.test');
        await expect(page.getByLabel('Password')).toHaveValue('');
        await expectSound(page);
    });
}

test('someone who is signed in already, by another tab, goes on without an error', async ({ page, api }) => {
    const account = new Account(api, 'sign_in');
    await page.goto(LEADS);
    api.on('POST /login', () => {
        account.next = 'app';
        return recorded('post-login/already-signed-in');
    });
    await signIn(page);
    await expect(heading(page, 'Leads')).toBeVisible();
});

test('empty fields are not sent', async ({ page, api }) => {
    new Account(api, 'sign_in');
    await page.goto('/');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByLabel('Email address')).toBeFocused();
    await expect(page.getByText('Enter your password.')).toBeVisible();
    expect(api.sent('POST /login')).toEqual([]);
});

test('a limit names the time, an old token is renewed, and no connection keeps what was typed', async ({
    page,
    api,
}) => {
    new Account(api, 'sign_in');
    await page.goto('/');
    api.on('POST /login', 'post-login/rate-limited');
    await signIn(page);
    await expect(page.getByRole('alert')).toContainText('Too many attemptsWait 1 minute and try again.');

    api.on('POST /login', 'post-login/csrf-expired');
    const loads = api.sent('GET /session/context').length;
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert')).toContainText('Your session was refreshed. Please try again.');
    expect(api.sent('GET /session/context').length).toBeGreaterThan(loads);

    await page.route('**/api/app/login', (route) => route.abort());
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert')).toContainText('WeavDash could not be reached.');
    await expect(page.getByLabel('Password')).toHaveValue('synthetic-password');
    await page.unroute('**/api/app/login');

    new Account(api, 'sign_in');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(heading(page, 'Choose a workspace')).toBeVisible();
});

test('the authenticator check stands between the password and the page', async ({ page, api }) => {
    const account = new Account(api, 'sign_in');
    api.on('POST /login', () => {
        account.next = 'authenticator_check';
        return recorded('post-login/authenticator-check');
    });
    await page.goto(LEADS);
    await signIn(page);
    await expect(heading(page, 'Authenticator check')).toBeFocused();
    await expect(page).toHaveTitle('Authenticator check · WeavDash');
    await expectSound(page);

    // It cannot be passed by asking for the page again.
    await page.goto(LEADS);
    await expect(heading(page, 'Authenticator check')).toBeVisible();
    expect(api.sent('POST /workspace/enter')).toEqual([]);

    const code = page.getByLabel('Authenticator code');
    api.on('POST /account/authenticator/verify', 'post-account-authenticator-verify/wrong-code');
    await code.fill('000000');
    await page.keyboard.press('Enter');
    await expect(code).toHaveAccessibleDescription(/Enter a fresh authenticator code\./);
    await expect(code).toBeFocused();
    await expect(code).toHaveValue('');

    api.on('POST /account/authenticator/verify', 'post-account-authenticator-verify/locked-out');
    await code.fill('000000');
    await page.keyboard.press('Enter');
    await expect(code).toHaveAccessibleDescription(/Wait 15 minutes and try again\./);

    api.on('POST /account/authenticator/verify', () => {
        account.next = 'app';
        return recorded('post-account-authenticator-verify/success');
    });
    await code.fill('123 456');
    await page.keyboard.press('Enter');
    await expectArrival(page, 'Leads');
    await expect(page).toHaveURL(LEADS);
    expect(api.sent('POST /account/authenticator/verify').at(-1)?.postDataJSON()).toEqual({ code: '123456' });
    expect(api.sent('POST /workspace/enter')).toHaveLength(1);
});

test('a recovery code works instead of the authenticator', async ({ page, api }) => {
    const account = new Account(api, 'authenticator_check');
    await page.goto(LEADS);
    await page.getByRole('button', { name: 'Use a recovery code' }).click();
    const code = page.getByLabel('Recovery code');
    await expect(code).toBeFocused();
    api.on('POST /account/authenticator/recover', 'post-account-authenticator-recover/wrong-code');
    await code.fill('AAAAA-AAAAA');
    await page.getByRole('button', { name: 'Use recovery code' }).click();
    await expect(code).toHaveAccessibleDescription(/not valid or was already used/);
    await expectSound(page);

    api.on('POST /account/authenticator/recover', () => {
        account.next = 'app';
        return recorded('post-account-authenticator-recover/success');
    });
    await code.fill('ABCDE-FGHIJ');
    await page.getByRole('button', { name: 'Use recovery code' }).click();
    await expect(heading(page, 'Leads')).toBeVisible();
    expect(api.sent('POST /account/authenticator/recover').at(-1)?.postDataJSON()).toEqual({
        recovery_code: 'ABCDE-FGHIJ',
    });
});

for (const [next, title, href] of [
    ['verify_email', 'Verify your email address', '/verify-email'],
    ['authenticator_setup', 'Set up your authenticator', '/account/authenticator'],
    ['account_closure', 'Your account is being closed', '/account/closure'],
] as const) {
    test(`${next} closes every workspace and leads to its page`, async ({ page, api }) => {
        new Account(api, next);
        await page.goto(LEADS);
        await expect(heading(page, title)).toBeVisible();
        await expect(page.getByRole('main').getByRole('link')).toHaveAttribute('href', href);
        await expect(page.getByRole('button', { name: 'Not now' })).toHaveCount(0);
        await expectSound(page);
        expect(api.sent('POST /workspace/enter')).toEqual([]);
    });
}

for (const [next, title, href] of [
    ['google_link', 'Finish connecting Google', '/account/google'],
    ['brand_request', 'Your Brand workspace needs approval', '/brand/requests'],
    ['invitation', 'You have an invitation', '/portal/enter'],
] as const) {
    test(`${next} is offered and can wait`, async ({ page, api }) => {
        new Account(api, next);
        await page.goto('/');
        await expect(heading(page, title)).toBeVisible();
        await expect(page.getByRole('main').getByRole('link')).toHaveAttribute('href', href);
        await page.getByRole('button', { name: 'Not now' }).click();
        await expect(heading(page, 'Choose a workspace')).toBeFocused();
        await page.goto(LEADS);
        await expect(heading(page, 'Leads')).toBeVisible();
    });
}

test('a session that cannot be loaded says so, and can be tried again', async ({ page, api }) => {
    new Account(api);
    await page.route('**/api/app/session/context', (route) => route.abort());
    await page.goto(LEADS);
    await expect(heading(page, 'WeavDash could not be opened')).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('Check your connection');
    await expectSound(page);
    await page.unroute('**/api/app/session/context');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(heading(page, 'Leads')).toBeFocused();
});

test('coming back without a connection keeps the form and what was typed', async ({ page, api }) => {
    new Account(api, 'sign_in');
    await page.goto('/');
    await page.getByLabel('Email address').fill('person@example.test');
    await page.getByLabel('Password').fill('synthetic-password');
    await page.route('**/api/app/session/context', (route) => route.abort());
    const failed = page.waitForEvent('requestfailed');
    await refocus(page);
    await failed;
    await page.evaluate(() => new Promise(requestAnimationFrame));
    await expect(page.getByLabel('Email address')).toHaveValue('person@example.test');
    await expect(page.getByLabel('Password')).toHaveValue('synthetic-password');
});

test('a running sign-in is sent once, and a refusal leaves alone what was typed since', async ({ page, api }) => {
    new Account(api, 'sign_in');
    const wait = held(() => recorded('post-login/wrong-password'));
    api.on('POST /login', wait.answer);
    await page.goto('/');
    await signIn(page, 'first');
    const button = page.getByRole('button', { name: 'Sign in' });
    await expect(button).toHaveAttribute('aria-busy', 'true');
    await expectSound(page);
    await button.dispatchEvent('click');
    const password = page.getByLabel('Password');
    await password.press('Enter');
    await password.fill('second');
    wait.release();
    await expect(page.getByLabel('Email address')).toHaveAccessibleDescription(/do not match/);
    await expect(password).toHaveValue('second');
    // The next letters still belong to the password.
    await expect(password).toBeFocused();
    await expect(button).not.toHaveAttribute('aria-busy');
    expect(api.sent('POST /login')).toHaveLength(1);
});

test('the answer to a running check cannot be missed', async ({ page, api }) => {
    new Account(api, 'authenticator_check');
    const wait = held(() => recorded('post-account-authenticator-verify/locked-out'));
    api.on('POST /account/authenticator/verify', wait.answer);
    await page.goto('/');
    const code = page.getByLabel('Authenticator code');
    await code.fill('000000');
    await code.press('Enter');
    const change = page.getByRole('button', { name: 'Use a recovery code' });
    await expect(page.getByRole('button', { name: 'Verify and continue' })).toHaveAttribute('aria-busy', 'true');
    await expect(change).toBeDisabled();
    wait.release();
    await expect(code).toHaveAccessibleDescription(/Wait 15 minutes and try again\./);
    await expect(change).toBeEnabled();
});
