// Signing in, authenticator, workspaces and signing out, for each role.
import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import {
    app,
    code,
    expectOpen,
    heading,
    leads,
    refocus,
    sendPassword,
    signIn,
    signOut,
    status,
    switchTo,
} from '../support/page.mjs';
import { orgs, sessionsOf, sql, users } from '../support/stack.mjs';

async function role(context, name, guarded) {
    const page = await context.newPage();
    await page.goto(leads('First'));
    await signIn(page, name, guarded);
    await expectOpen(page, 'First');
    await expect(page.getByRole('button', { name: 'New' })).toHaveCount(name === 'viewer' ? 0 : 1);
    if (name === 'guarded') return;

    await switchTo(page, 'Second');
    await expectOpen(page, 'Second');
    await page.goBack();
    await expectOpen(page, 'First');
    await page.goForward();
    await expectOpen(page, 'Second');
    await page.reload();
    await expectOpen(page, 'Second');

    const other = await context.newPage();
    await other.goto(leads('First'));
    await expectOpen(other, 'First');
    await refocus(page);
    await expectOpen(page, 'Second');
    await Promise.all([page.reload(), other.reload()]);
    await expectOpen(page, 'Second');
    await expectOpen(other, 'First');
    assert.equal(await status(page, '/pipeline', 'Second'), 200);

    await signOut(page, name);
    for (const tab of [page, other]) {
        await expect(tab.getByText('You are signed out.')).toBeVisible();
        await expect(heading(tab, 'Sign in to WeavDash')).toBeVisible();
    }
    assert.equal(sessionsOf(name), 0, 'no session is left');
    await page.goBack();
    await expect(heading(page, 'Sign in to WeavDash')).toBeVisible();
    await expect(page.getByText(/Workspace (First|Second)/)).toHaveCount(0);
}

export const journeys = {
    owner: (context) => role(context, 'owner', true),
    admin: (context) => role(context, 'admin'),
    manager: (context) => role(context, 'manager'),
    member: (context) => role(context, 'member'),
    viewer: (context) => role(context, 'viewer'),
    'member with an authenticator': (context) => role(context, 'guarded', true),

    'one workspace opens by itself': async (context) => {
        const page = await context.newPage();
        await page.goto(app);
        await signIn(page, 'solo');
        await expectOpen(page, 'First');
    },

    'refused sign-ins': async (context) => {
        const page = await context.newPage();
        const email = page.getByLabel('Email address');
        await page.goto(app);
        await sendPassword(page, 'suspended');
        await expect(email).toHaveAccessibleDescription(/access is suspended/);
        for (let n = 0; n < 5; n++) {
            await sendPassword(page, 'member', 'wrong');
            await expect(email).toHaveAccessibleDescription(/do not match our records/);
            await expect(page.getByLabel('Password')).toHaveValue('');
        }
        await sendPassword(page, 'member');
        await expect(email).toHaveAccessibleDescription(/Too many login attempts/);
        for (let n = 0; n < 14; n++) await status(page, '/session/context', 'First');
        await page.evaluate(async () => {
            const token = decodeURIComponent(/XSRF-TOKEN=([^;]+)/.exec(document.cookie)[1]);
            const headers = { Accept: 'application/json', 'X-XSRF-TOKEN': token };
            for (let n = 0; n < 20; n++) await fetch('/api/app/login', { method: 'POST', headers });
        });
        await sendPassword(page, 'solo');
        await expect(page.getByRole('alert')).toContainText(/Wait \d+ (second|minute)s? and try again/);
    },

    'recovery code': async (context) => {
        sql(
            `BEGIN; SELECT set_config('app.actor_id','${users.owner}',true); SELECT app_account_set_recovery_codes('{ABCDE-FGHJK}'); COMMIT`,
        );
        const page = await context.newPage();
        await page.goto(leads('Second'));
        await sendPassword(page, 'owner');
        const field = page.getByLabel('Authenticator code');
        await field.fill('000000');
        await page.keyboard.press('Enter');
        await expect(field).toHaveAccessibleDescription(/fresh authenticator code/);
        await page.getByRole('button', { name: 'Use a recovery code' }).click();
        await page.getByLabel('Recovery code').fill('ABCDE-FGHJK');
        await page.keyboard.press('Enter');
        await expectOpen(page, 'Second');
    },

    'steps of the Vue application': async (context) => {
        for (const [name, title, path] of [
            ['unverified', 'Verify your email address', '/verify-email'],
            ['new-owner', 'Set up your authenticator', '/account/authenticator'],
        ]) {
            await context.clearCookies();
            const page = await context.newPage();
            await page.goto(app);
            await signIn(page, name);
            await expect(heading(page, title)).toBeVisible();
            assert.equal(await page.getByRole('main').getByRole('link').getAttribute('href'), path);
            const answer = await context.request.get(process.env.PRM_API_TARGET + path, { maxRedirects: 0 });
            assert.equal(answer.status(), 200, `${path} exists`);
            await page.close();
        }
    },

    'closed workspaces': async (context) => {
        const page = await context.newPage();
        await page.goto(leads('Unowned'));
        await signIn(page, 'admin');
        await expect(heading(page, 'Choose a workspace')).toBeVisible();
        for (const id of [orgs.Unowned, '99999999-9999-4999-8999-999999999999', 'nonsense']) {
            await page.goto(`${app}/w/${id}/leads`);
            await expect(heading(page, 'You cannot open this workspace')).toBeVisible();
        }
        await page.goto(leads('Paused'));
        await expect(heading(page, 'This workspace is suspended')).toBeVisible();
        await page.getByRole('link', { name: /Workspace First/ }).click();
        await expectOpen(page, 'First');
        await page.getByRole('button', { name: /^Workspace:/ }).click();
        await expect(page.getByRole('menuitemradio')).toHaveText([/^Workspace First/, /^Workspace Second/]);
        await page.keyboard.press('Escape');

        const row = `org_id='${orgs.First}' AND user_id=${users.admin}`;
        sql(`UPDATE memberships SET revoked_at=now() WHERE ${row}`);
        try {
            await refocus(page);
            await expect(heading(page, 'You cannot open this workspace')).toBeVisible();
            await expect(page.getByText('Workspace First')).toHaveCount(0);
        } finally {
            sql(`UPDATE memberships SET revoked_at=NULL WHERE ${row}`);
        }
        await page.getByRole('button', { name: 'Try again' }).click();
        await expectOpen(page, 'First');
    },

    'another person after a session that ended': async (context) => {
        const page = await context.newPage();
        await page.goto(leads('First'));
        await signIn(page, 'manager');
        await expectOpen(page, 'First');
        sql(`DELETE FROM sessions WHERE user_id=${users.manager}`);
        await refocus(page);
        await expect(page.getByText('Your session ended.')).toBeVisible();
        assert.equal(new URL(page.url()).searchParams.get('return'), new URL(leads('First')).pathname);
        await signIn(page, 'brand', true);
        await expect(page.getByText('not available to this account')).toBeVisible();
        await page.getByRole('link', { name: /Workspace Shop/ }).click();
        await expect(page).toHaveURL(`${app}/w/${orgs.Shop}`);
        await expect(heading(page, 'Brand pages are not here yet')).toBeVisible();
        await page.getByRole('button', { name: 'Open the current WeavDash' }).click();
        await expect(page).toHaveURL(`${app}/brand/home`);
        const answer = await context.request.get(`${process.env.PRM_API_TARGET}/brand/home`, { maxRedirects: 0 });
        assert.equal(answer.status(), 200, 'the Vue page has the workspace');
    },
};
