import type { NextStep } from '../../../lib/contracts/session.ts';

export interface VueStep {
    title: string;
    text: string;
    action: string;
    /** An address of the Vue application, from src/routes/web.php. */
    href: string;
    /** The person can go on without it. */
    optional?: boolean;
}

/** Steps that this application does not have yet. The Vue application does them. */
export const VUE_STEPS: Partial<Record<NextStep, VueStep>> = {
    verify_email: {
        title: 'Verify your email address',
        text: 'Open the link that we sent to your email address. You can also ask for a new one.',
        action: 'Verify your email',
        href: '/verify-email',
    },
    authenticator_setup: {
        title: 'Set up your authenticator',
        text: 'Workspace owners sign in with their password and a six-digit code from an authenticator app. Set yours up to continue.',
        action: 'Set up your authenticator',
        href: '/account/authenticator',
    },
    account_closure: {
        title: 'Your account is being closed',
        text: 'You asked us to close this account, so its workspaces are not open. You can look at the request or cancel it.',
        action: 'Go to the request',
        href: '/account/closure',
    },
    google_link: {
        title: 'Finish connecting Google',
        text: 'You started to connect a Google account. Confirm it to sign in with Google from now on.',
        action: 'Connect Google',
        href: '/account/google',
        optional: true,
    },
    brand_request: {
        title: 'Your Brand workspace needs approval',
        text: 'We check each Brand before its workspace opens. Send your request or see how far it is.',
        action: 'Go to your request',
        href: '/brand/requests',
        optional: true,
    },
    invitation: {
        title: 'You have an invitation',
        text: 'A brand invited you to work together. Open the invitation to accept it.',
        action: 'Open the invitation',
        href: '/portal/enter',
        optional: true,
    },
};

/** Until these are done Laravel opens no workspace (App\Enums\NextStep). */
const BLOCKING: NextStep[] = [
    'sign_in',
    'verify_email',
    'authenticator_setup',
    'authenticator_check',
    'account_closure',
];
export const blocksWorkspaces = (next: NextStep) => BLOCKING.includes(next);
