import { afterEach, expect, it, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import KitContact from '../../resources/js/pages/KitContact.vue';

const api = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('@inertiajs/vue3', () => ({
    router: api,
    usePage: () => ({ url: '/kits/kit/contact', props: {} }),
    Head: { template: '<span />' },
    Link: { props: ['href'], template: '<a :href="href"><slot /></a>' },
}));
const wrappers: VueWrapper[] = [];
afterEach(() => {
    wrappers.forEach((wrapper) => wrapper.unmount());
    wrappers.length = 0;
    vi.clearAllMocks();
});
function render(props: Record<string, unknown> = {}) {
    const wrapper = mount(KitContact, {
        props: { kit: { id: 'kit', title: 'Maya Santos', professional: false }, form: 'signed', ...props },
        attachTo: document.body,
    });
    wrappers.push(wrapper);
    return wrapper;
}

it('sends the enquiry with the signed form value, an idempotency key and the hidden field', async () => {
    const wrapper = render();
    expect(wrapper.get('h1').text()).toBe('Send your details to Maya Santos');
    await wrapper.get('#enquiry-brand').setValue('Northline Living');
    await wrapper.get('#enquiry-contact').setValue('Avery Lane');
    await wrapper.get('#enquiry-email').setValue('avery@example.test');
    await wrapper.get('#enquiry-message').setValue('Spring campaign');
    expect(wrapper.get('#enquiry-message-hint').text()).toContain('15 of 1,000 characters');
    await wrapper.get('input[type="checkbox"]').setValue(true);
    // The hidden field is out of the tab order and hidden from assistive technology.
    expect(wrapper.get('#enquiry-company-site').attributes('tabindex')).toBe('-1');
    expect(wrapper.get('.kit-contact-trap').attributes('aria-hidden')).toBe('true');
    await wrapper.get('form').trigger('submit');
    const [url, data, options] = api.post.mock.calls[0]!;
    expect(url).toBe('/kits/kit/contact');
    expect(data).toMatchObject({
        form: 'signed',
        brand_name: 'Northline Living',
        contact_name: 'Avery Lane',
        email: 'avery@example.test',
        message: 'Spring campaign',
        consent: true,
        company_site: '',
    });
    expect(data.idempotency_key).toMatch(/^[0-9a-f-]{36}$/);
    options.onSuccess();
    await wrapper.vm.$nextTick();
    expect(wrapper.get('.kit-contact-done').text()).toContain('Enquiry sent. Maya Santos can now follow up with you.');
    expect(wrapper.get('.kit-contact-done a').attributes('href')).toBe('/kits/kit');
    expect(wrapper.find('form').exists()).toBe(false);
});

it('shows the paused-form, expired-form and field errors as alerts', () => {
    const wrapper = render({
        errors: {
            limit: "This creator isn't taking new enquiries right now. Try again tomorrow.",
            form: 'This form has expired. Reload the page and send your details again.',
            email: 'The email field must be a valid email address.',
        },
    });
    const alerts = wrapper.findAll('[role="alert"]').map((alert) => alert.text());
    expect(alerts).toContain("This creator isn't taking new enquiries right now. Try again tomorrow.");
    expect(alerts).toContain('This form has expired. Reload the page and send your details again.');
    expect(wrapper.get('#enquiry-email').attributes('aria-invalid')).toBe('true');
});

it('says portfolio for a Professional profile', () => {
    const wrapper = render({ kit: { id: 'kit', title: 'Lee Studio', professional: true }, status: 'Enquiry sent' });
    expect(wrapper.get('.kit-contact-done a').text()).toBe('Back to the portfolio');
});
