import { afterEach, describe, expect, it } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import AuthScreen from '../../resources/js/features/auth/AuthScreen.vue';

const wrappers: VueWrapper[] = [];
function screen(
    mode: 'login' | 'register' | 'forgot-password' | 'reset-password' | 'verify-email' = 'login',
    props: Record<string, unknown> = {},
) {
    const wrapper = mount(AuthScreen, { props: { mode, ...props }, attachTo: document.body });
    wrappers.push(wrapper);
    return wrapper;
}
afterEach(() => {
    wrappers.splice(0).forEach((wrapper) => wrapper.unmount());
});

describe('authentication screens', () => {
    it('submits login credentials without unrelated registration fields', async () => {
        const wrapper = screen();
        await wrapper.get('#email').setValue('creator@example.test');
        await wrapper.get('#password').setValue('safe-password-123');
        await wrapper.get('form').trigger('submit');
        expect(wrapper.emitted('submit')).toEqual([
            [
                {
                    mode: 'login',
                    email: 'creator@example.test',
                    password: 'safe-password-123',
                },
            ],
        ]);
        expect(wrapper.get('#password').attributes('autocomplete')).toBe('current-password');
    });

    it('collects password confirmation for registration and explains the password rule', async () => {
        const wrapper = screen('register');
        await wrapper.get('#name').setValue('Creator');
        await wrapper.get('#email').setValue('creator@example.test');
        await wrapper.get('#password').setValue('safe-password-123');
        await wrapper.get('#password_confirmation').setValue('safe-password-123');
        await wrapper.get('form').trigger('submit');
        expect(wrapper.emitted('submit')).toEqual([
            [
                {
                    mode: 'register',
                    name: 'Creator',
                    email: 'creator@example.test',
                    password: 'safe-password-123',
                    password_confirmation: 'safe-password-123',
                },
            ],
        ]);
        expect(wrapper.get('#password').attributes('aria-describedby')).toBe('password-hint');
        expect(wrapper.get('#password-hint').text()).toContain('12 characters');
    });

    it('moves focus to server validation errors and associates the error with the input', async () => {
        const wrapper = screen();
        await wrapper.setProps({ errors: { email: 'These credentials do not match our records.' } });
        expect(wrapper.get('#email').attributes('aria-invalid')).toBe('true');
        expect(wrapper.get('#email').attributes('aria-describedby')).toBe('email-error');
        expect(wrapper.get('#email-error').attributes('role')).toBe('alert');
        expect(document.activeElement).toBe(wrapper.get('#email').element);
    });

    it('prevents duplicate submissions while a request is pending', async () => {
        const wrapper = screen();
        await wrapper.setProps({ processing: true });
        await wrapper.get('form').trigger('submit');
        expect(wrapper.emitted('submit')).toBeUndefined();
        expect(wrapper.get('fieldset').attributes()).toHaveProperty('disabled');
        expect(wrapper.get('form').attributes('aria-busy')).toBe('true');
    });

    it('focuses errors after the pending fieldset becomes enabled', async () => {
        const wrapper = screen();
        await wrapper.setProps({ processing: true, errors: { email: 'Try again.' } });
        expect(document.activeElement).not.toBe(wrapper.get('#email').element);
        await wrapper.setProps({ processing: false });
        expect(document.activeElement).toBe(wrapper.get('#email').element);
    });

    it('clears passwords when changing flows and only submits email for recovery', async () => {
        const wrapper = screen();
        await wrapper.get('#email').setValue('creator@example.test');
        await wrapper.get('#password').setValue('do-not-retain');
        await wrapper.setProps({ mode: 'forgot-password' });
        await wrapper.get('form').trigger('submit');
        expect(wrapper.emitted('submit')).toEqual([[{ mode: 'forgot-password', email: 'creator@example.test' }]]);
        await wrapper.setProps({ mode: 'login' });
        expect((wrapper.get('#password').element as HTMLInputElement).value).toBe('');
    });

    it('keeps verification resend and sign-out actions distinct', async () => {
        const wrapper = screen('verify-email');
        await wrapper.setProps({ email: 'creator@example.test', status: 'A fresh verification link was requested.' });
        expect(wrapper.find('input').exists()).toBe(false);
        expect(wrapper.find('.wd-status').exists()).toBe(false);
        expect(wrapper.text()).toContain('creator@example.test');
        await wrapper.get('form').trigger('submit');
        expect(wrapper.emitted('resendVerification')).toEqual([[]]);
        expect(wrapper.emitted('submit')).toBeUndefined();
        await wrapper.get('nav button').trigger('click');
        expect(wrapper.emitted('logout')).toEqual([[]]);
    });

    it('offers Google first with a portal-aware link and an email divider', () => {
        const wrapper = screen('login', { googleEnabled: true, portal: 'brand' });
        const google = wrapper.get('a.wd-google-button');
        expect(google.attributes('href')).toBe('/auth/google?portal=brand');
        expect(google.text()).toBe('Sign in with Google');
        expect(wrapper.get('.wd-auth-divider').text()).toBe('or sign in with email');
        expect(google.element.compareDocumentPosition(wrapper.get('form').element)).toBe(
            Node.DOCUMENT_POSITION_FOLLOWING,
        );
        expect(screen('register', { googleEnabled: true }).get('a.wd-google-button').text()).toBe(
            'Sign up with Google',
        );
    });

    it('hides Google when it is disabled, outside sign-in and during Google registration', () => {
        expect(screen('login').find('.wd-google-button').exists()).toBe(false);
        expect(screen('forgot-password', { googleEnabled: true }).find('.wd-google-button').exists()).toBe(false);
        const registration = screen('register', { googleEnabled: true, googleRegistration: true, portal: 'brand' });
        expect(registration.find('.wd-google-button').exists()).toBe(false);
        expect(registration.find('.wd-auth-divider').exists()).toBe(false);
        expect(registration.text()).not.toContain('Partner sign up');
    });

    it('places password recovery beside the password label and after the input in tab order', async () => {
        const wrapper = screen();
        const action = wrapper.get('.wd-field-action button');
        expect(action.text()).toBe('Forgot password?');
        expect(wrapper.get('#password').element.compareDocumentPosition(action.element)).toBe(
            Node.DOCUMENT_POSITION_FOLLOWING,
        );
        await action.trigger('click');
        expect(wrapper.emitted('navigate')).toEqual([['forgot-password']]);
        expect(screen('register').find('.wd-field-action').exists()).toBe(false);
    });

    it('links each portal to the other entrance and returns from sign-up to sign-in', async () => {
        expect(screen('login', { portal: 'brand' }).get('a[href="/partner/login"]').text()).toBe('Partner sign in');
        expect(screen('login', { portal: 'partner' }).get('a[href="/brand/login"]').text()).toBe('Brand sign in');
        const register = screen('register', { portal: 'professional' });
        expect(register.get('a[href="/brand/register"]').text()).toBe('Brand sign up');
        await register
            .findAll('nav button')
            .find((button) => button.text() === 'Sign in')!
            .trigger('click');
        expect(register.emitted('navigate')).toEqual([['login']]);
        expect(screen('login').find('nav a').exists()).toBe(false);
    });
});
