import { afterEach, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import PublicPresence from '../../resources/js/pages/PublicPresence.vue';
import RichTextEditor from '../../resources/js/components/RichTextEditor.vue';
import { confirmation } from '../../resources/js/composables/useConfirmation';
import { hasStarterText, starterPhrases } from '../../resources/js/features/media-kit/templates';

const api = vi.hoisted(() => ({
    put: vi.fn(),
    patch: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
    get: vi.fn(),
    on: vi.fn(() => () => {}),
}));
vi.mock('@inertiajs/vue3', () => ({
    router: api,
    usePage: () => ({ url: '/partner/media-kit', props: {} }),
    Head: { template: '<span />' },
    Link: { props: ['href'], template: '<a :href="href"><slot /></a>' },
}));
const wrappers: VueWrapper[] = [];
afterEach(() => {
    wrappers.forEach((wrapper) => wrapper.unmount());
    wrappers.length = 0;
    confirmation.value = null;
    vi.clearAllMocks();
});
const day = 86_400_000;
const link = (id: string, overrides = {}) => ({
    id,
    label: '',
    created_at: new Date(Date.now() - 2 * day).toISOString(),
    expires_at: new Date(Date.now() + 28 * day).toISOString(),
    revoked_at: null,
    status: 'active' as const,
    leads: 0,
    ...overrides,
});
function render(overrides: Record<string, unknown> = {}) {
    const wrapper = mount(PublicPresence, {
        props: {
            account: { name: 'Creator', email: 'creator@example.test' },
            workspace: { id: 'org', name: 'Studio' },
            canWrite: true,
            kit: {
                id: 'kit',
                title: 'Maya Santos',
                bio: '<p>Hello <strong>brands</strong></p>',
                website: 'https://maya.example.test',
                published: true,
                version: 4,
                views: 12,
                social_links: [{ label: 'Instagram', url: 'https://instagram.example.test/maya' }],
                public_url: 'https://app.example.test/kits/kit',
            },
            links: {
                items: [
                    link('l1', {
                        label: 'Instagram bio',
                        leads: 9,
                        expires_at: new Date(Date.now() + 3 * day).toISOString(),
                    }),
                    link('l2'),
                ],
                page: 1,
                perPage: 10,
                total: 12,
                counts: { active: 12, expired: 1, revoked: 2, all: 15 },
            },
            summary: { views: 12, activeLinks: 12, leads: 9 },
            filters: { status: 'active' },
            issuedLink: null,
            ...overrides,
        },
        global: { stubs: { PartnerChrome: { template: '<div><slot /></div>' } } },
        attachTo: document.body,
    });
    wrappers.push(wrapper);
    return wrapper;
}
const button = (wrapper: VueWrapper, name: string) => wrapper.findAll('button').find((node) => node.text() === name);

it('shows publication state, the public link, figures and a live preview of saved formatting', async () => {
    const wrapper = render();
    await flushPromises();
    expect(wrapper.get('h1').text()).toBe('Media kit');
    expect(wrapper.text()).toContain('Published');
    expect(wrapper.get('a[target="_blank"]').attributes('href')).toBe('https://app.example.test/kits/kit');
    expect(wrapper.get('#kit-public-url').element).toHaveProperty('value', 'https://app.example.test/kits/kit');
    expect(wrapper.get('.kit-stats').text()).toContain('Leads received9');
    const preview = wrapper.get('[aria-label="Public preview"]');
    expect(preview.html()).toContain('<strong>brands</strong>');
    expect(preview.text()).toContain('Visit website');
    expect(preview.text()).toContain('Instagram');
    expect(wrapper.text()).toContain('All changes saved');
});

it('tracks unsaved edits, discards them and saves with the submitted version', async () => {
    const wrapper = render();
    await wrapper.get('#kit-title').setValue('New title');
    expect(wrapper.text()).toContain('Unsaved changes');
    expect(wrapper.get('[aria-label="Public preview"]').text()).toContain('New title');
    await button(wrapper, 'Discard')!.trigger('click');
    expect((wrapper.get('#kit-title').element as HTMLInputElement).value).toBe('Maya Santos');
    await wrapper.get('#kit-title').setValue('Saved title');
    await wrapper.get('form.kit-editor').trigger('submit');
    expect(api.put.mock.calls[0]![1]).toMatchObject({
        title: 'Saved title',
        bio: '<p>Hello <strong>brands</strong></p>',
        version: 4,
    });
    api.put.mock.calls[0]![2].onSuccess();
    await wrapper.vm.$nextTick();
    expect(wrapper.text()).toContain('All changes saved');
});

it('lists lead links with labels, status and leads, and confirms revocation by name', async () => {
    const wrapper = render();
    const table = wrapper.get('table');
    expect(table.text()).toContain('Instagram bio');
    expect(table.text()).toContain('Expires soon');
    expect(table.text()).toContain('Untitled link');
    expect(wrapper.get('nav[aria-label="Filter lead links by status"]').text()).toContain('Revoked 2');
    expect(wrapper.get('nav[aria-label="Lead link pages"] a[aria-label="Page 2"]').attributes('href')).toBe(
        '/partner/media-kit?page=2',
    );
    await wrapper.get('button[aria-label="Revoke lead link Instagram bio"]').trigger('click');
    expect(confirmation.value?.description).toContain('“Instagram bio”');
    confirmation.value!.action();
    expect(api.delete.mock.calls[0]![0]).toBe('/lead-links/l1');
    expect(api.delete.mock.calls[0]![1].data).toEqual({ status: 'active', page: 1 });
});

it('creates labelled links and shows a newly issued link once with a copy control', async () => {
    const wrapper = render({ issuedLink: 'https://app.example.test/lead#token=abc' });
    expect(wrapper.get('#issued-lead-link').element).toHaveProperty('value', 'https://app.example.test/lead#token=abc');
    expect(wrapper.text()).toContain('It is shown only once.');
    await wrapper.get('#lead-link-label').setValue('  Newsletter  ');
    await wrapper.get('form.kit-create').trigger('submit');
    expect(api.post).toHaveBeenCalledWith('/lead-links', { label: 'Newsletter' }, expect.any(Object));
});

it('keeps viewers read only', () => {
    const wrapper = render({ canWrite: false });
    expect(wrapper.text()).toContain('Viewer access is read only.');
    expect(wrapper.find('form.kit-create').exists()).toBe(false);
    expect(wrapper.find('button[aria-label^="Revoke lead link"]').exists()).toBe(false);
    expect(wrapper.get('fieldset').attributes('disabled')).toBeDefined();
});

it('edits a limited set of formatting with an accessible toolbar and visible character count', async () => {
    const wrapper = mount(
        {
            components: { RichTextEditor },
            data: () => ({ value: '<p>Hi <script>x</script><u>under</u></p>' }),
            template: '<RichTextEditor id="intro" v-model="value" label="Public introduction" :max-length="10" />',
        },
        { attachTo: document.body },
    );
    wrappers.push(wrapper);
    await flushPromises();
    const box = wrapper.get('[role="textbox"]');
    expect(box.attributes('aria-labelledby')).toBe('intro-label');
    expect(document.getElementById('intro-label')?.textContent).toBe('Public introduction');
    expect(box.html()).not.toContain('<script');
    expect(box.html()).not.toContain('<u>');
    const toolbar = wrapper.get('[role="toolbar"]');
    expect(toolbar.attributes('aria-label')).toBe('Public introduction formatting');
    expect(toolbar.findAll('button').map((node) => node.attributes('aria-label'))).toEqual([
        'Bold',
        'Italic',
        'Subheading',
        'Bulleted list',
        'Numbered list',
        'Link',
        'Undo',
        'Redo',
    ]);
    expect(wrapper.get('#intro-count').text()).toContain('8 / 10');
    await wrapper.setData({ value: '<p>Far too long for ten</p>' });
    await flushPromises();
    expect(wrapper.get('#intro-count').classes()).toContain('is-over');
    expect(wrapper.text()).toContain('Shorten the text to 10 characters to save.');
    expect(box.attributes('aria-invalid')).toBe('true');
    await wrapper.get('button[aria-label="Link"]').trigger('click');
    await flushPromises();
    await wrapper.get('#intro-link').setValue('javascript:alert(1)');
    await button(wrapper, 'Apply')!.trigger('click');
    expect(wrapper.text()).toContain('Enter a web address or an email link (mailto:).');
});

it('switches the public layout with a template and saves the choice with the sections (D48)', async () => {
    const wrapper = render();
    expect(wrapper.get('[aria-label="Public preview"] .mk').classes()).toContain('mk-classic');
    await wrapper.get('input[type="radio"][value="spotlight"]').setValue(true);
    expect(wrapper.get('[aria-label="Public preview"] .mk').classes()).toContain('mk-spotlight');
    expect(wrapper.text()).toContain('Unsaved changes');
    // Choosing a layout never touches what the creator wrote.
    expect((wrapper.get('#kit-title').element as HTMLInputElement).value).toBe('Maya Santos');
    await wrapper.get('form.kit-editor').trigger('submit');
    expect(api.put.mock.calls[0]![1]).toMatchObject({
        template: 'spotlight',
        sections: { audience: { visible: false, rows: [] }, rates: { mode: 'packages' }, partners: { items: [] } },
    });
});

it('fills an empty kit with starter text and blocks publishing until every placeholder is replaced', async () => {
    const wrapper = render({ kit: null });
    await button(wrapper, 'Fill with starter text')!.trigger('click');
    expect(confirmation.value).toBeNull();
    expect((wrapper.get('#kit-title').element as HTMLInputElement).value).toBe('[Your name] · [Your niche] creator');
    expect((wrapper.get('#audience-platform-0').element as HTMLInputElement).value).toBe('Instagram');
    const preview = wrapper.get('[aria-label="Public preview"]');
    expect(preview.findAll('mark.mk-placeholder').length).toBeGreaterThan(0);
    const publish = wrapper
        .findAll('input[type="checkbox"]')
        .find((input) => input.element.parentElement?.textContent?.includes('Publish this'))!;
    await publish.setValue(true);
    expect(wrapper.get('.kit-placeholders').text()).toBe(
        'Replace the starter text before publishing: Public title, Public introduction, Audience, Rates, Brand partners.',
    );
});

it('turns on the enquiry form (D50), shows the Contact button in the preview and names it in the consent', async () => {
    const wrapper = render({ summary: { views: 12, activeLinks: 12, leads: 9, enquiryLimitReached: true } });
    const preview = wrapper.get('[aria-label="Public preview"]');
    expect(preview.find('.mk-cta').exists()).toBe(false);
    expect(wrapper.text()).toContain("Brands can't contact you from this media kit yet.");
    expect(wrapper.get('[role="status"].kit-placeholders').text()).toContain('20 enquiries in the last 24 hours');
    const toggle = wrapper
        .findAll('input[type="checkbox"]')
        .find((input) => input.element.parentElement?.textContent?.includes('Accept enquiries'))!;
    await toggle.setValue(true);
    // Not saved yet, so the button is shown but does not link anywhere.
    expect(preview.get('.mk-hero .mk-cta').element.tagName).toBe('SPAN');
    expect(preview.get('.mk-hero .mk-cta').text()).toBe('Contact');
    expect(wrapper.text()).toContain('the sections shown and an enquiry form on the public media kit');
    await wrapper.get('form.kit-editor').trigger('submit');
    expect(api.put.mock.calls[0]![1]).toMatchObject({ enquiries: true });
});

it('links the preview Contact button to the live enquiry form once saved', () => {
    const wrapper = render({
        kit: {
            id: 'kit',
            title: 'Maya Santos',
            bio: '',
            website: '',
            published: true,
            version: 4,
            views: 0,
            public_url: 'https://app.example.test/kits/kit',
            enquiries: true,
        },
    });
    const cta = wrapper.get('[aria-label="Public preview"] .mk-hero a.mk-cta');
    expect(cta.attributes('href')).toBe('https://app.example.test/kits/kit/contact');
});

it('treats starter sentences left without their brackets as starter text', () => {
    expect(starterPhrases).toContain('one sentence about what brands get when they work with you');
    expect(hasStarterText('One sentence about what brands get when  they work with you.')).toBe(true);
    expect(hasStarterText('Tell me your name and your service needs.')).toBe(false);
});

it('asks before starter text replaces existing content, and replaces it only when confirmed', async () => {
    const wrapper = render();
    await button(wrapper, 'Replace content with starter text…')!.trigger('click');
    expect(confirmation.value?.title).toBe('Replace content with starter text');
    expect(confirmation.value?.description).toContain('Replace the title, introduction and sections of Maya Santos');
    expect((wrapper.get('#kit-title').element as HTMLInputElement).value).toBe('Maya Santos');
    confirmation.value!.action();
    await wrapper.vm.$nextTick();
    expect((wrapper.get('#kit-title').element as HTMLInputElement).value).toBe('[Your name] · [Your niche] creator');
});

it('converts typed figures and prices for saving and shows only visible sections in the preview', async () => {
    const wrapper = render({
        kit: {
            id: 'kit',
            title: 'Maya Santos',
            bio: '<p>Hello</p>',
            website: '',
            published: false,
            version: 2,
            views: 0,
            template: 'classic',
            sections: {
                audience: {
                    visible: true,
                    note: '',
                    rows: [{ platform: 'Instagram', followers: 12400, avg_views: null, engagement: 4.25 }],
                },
                rates: { visible: false, mode: 'packages', currency: 'PHP', packages: [] },
                partners: { visible: true, items: [{ name: 'Harbor Coffee', url: null }] },
            },
        },
    });
    const preview = () => wrapper.get('[aria-label="Public preview"]');
    expect(preview().text()).toContain('12.4K');
    expect(preview().text()).toContain('4.25% engagement');
    expect(preview().text()).toContain('Harbor Coffee');
    expect(preview().text()).not.toContain('Rates');
    await wrapper.get('#audience-followers-0').setValue('1,250,000');
    expect(preview().text()).toContain('1.3M');
    await button(wrapper, 'Add package')!.trigger('click');
    await wrapper.get('#package-name-0').setValue('Reel package');
    await wrapper.get('#package-price-0').setValue('1,500');
    const ratesVisible = wrapper
        .findAll('input[type="checkbox"]')
        .find((input) => input.element.closest('section')?.getAttribute('aria-labelledby') === 'kit-rates-title')!;
    await ratesVisible.setValue(true);
    expect(preview().text()).toContain('PHP 1,500.00');
    await wrapper.get('form.kit-editor').trigger('submit');
    expect(api.put.mock.calls[0]![1]).toMatchObject({
        sections: {
            audience: { rows: [{ platform: 'Instagram', followers: 1250000, avg_views: null, engagement: 4.25 }] },
            rates: { visible: true, packages: [{ name: 'Reel package', price_minor: '150000', details: '' }] },
        },
    });
});

const shot = (id: string, overrides = {}) => ({
    id,
    alt: `Shot ${id}`,
    caption: '',
    width: 400,
    height: 500,
    scan_state: 'clean' as const,
    available: true,
    version: 1,
    url: `/media-kit/images/${id}`,
    ...overrides,
});

it('uploads portfolio images separately, reorders and confirms removal by description (D48 part 2)', async () => {
    const wrapper = render({
        images: [
            shot('a'),
            shot('b', { scan_state: 'unscanned' }),
            shot('c', { scan_state: 'pending', available: false }),
        ],
        imageLimits: { max: 12, kilobytes: 5120, uploads: true },
    });
    expect(wrapper.text()).toContain('Portfolio 3 of 12');
    expect(wrapper.text()).toContain('Unscanned (staging only)');
    expect(wrapper.text()).toContain('Checking file');
    // Only images visitors could see appear in the preview.
    const preview = wrapper.get('[aria-label="Public preview"]');
    expect(preview.findAll('img').map((img) => img.attributes('src'))).toEqual([]);
    const portfolioVisible = wrapper
        .findAll('input[type="checkbox"]')
        .find((input) => input.element.closest('section')?.getAttribute('aria-labelledby') === 'kit-portfolio-title')!;
    await portfolioVisible.setValue(true);
    expect(
        wrapper
            .get('[aria-label="Public preview"]')
            .findAll('img')
            .map((img) => img.attributes('src')),
    ).toEqual(['/media-kit/images/a', '/media-kit/images/b']);

    const file = new File(['x'], 'shoot.jpg', { type: 'image/jpeg' });
    const input = wrapper.get('#kit-image-file');
    Object.defineProperty(input.element, 'files', { value: [file] });
    await input.trigger('change');
    await wrapper.get('#kit-image-alt').setValue('Coffee flat lay');
    await button(wrapper, 'Add image')!.trigger('click');
    expect(api.post).toHaveBeenCalledWith(
        '/media-kit/images',
        { file, alt: 'Coffee flat lay', caption: '' },
        expect.objectContaining({ forceFormData: true, errorBag: 'imageUpload', preserveState: true }),
    );
    // The kit form itself is untouched by image changes.
    expect(api.put).not.toHaveBeenCalled();

    await wrapper.get('[aria-label="Move image 2 earlier"]').trigger('click');
    expect(api.patch).toHaveBeenCalledWith(
        '/media-kit/images/b',
        { alt: 'Shot b', caption: '', version: 1, position: 0 },
        expect.objectContaining({ errorBag: 'imageUpdate' }),
    );
    expect(wrapper.get('[aria-label="Move image 1 earlier"]').attributes('disabled')).toBeDefined();

    await wrapper.get('[aria-label="Remove image 1: Shot a"]').trigger('click');
    expect(confirmation.value?.title).toBe('Remove image');
    expect(confirmation.value?.description).toContain('Remove “Shot a” from your media kit?');
    expect(confirmation.value?.tone).toBe('danger');
    expect(api.delete).not.toHaveBeenCalled();
    confirmation.value!.action();
    expect(api.delete).toHaveBeenCalledWith('/media-kit/images/a', expect.objectContaining({ data: { version: 1 } }));
});

it('asks for a saved kit before images and hides the upload when uploads are off', () => {
    const empty = render({ kit: null, images: [], imageLimits: { max: 12, kilobytes: 5120, uploads: true } });
    expect(empty.text()).toContain('Save the media kit once before adding images.');
    expect(empty.get('#kit-image-file').attributes('disabled')).toBeDefined();
    const off = render({ images: [], imageLimits: { max: 12, kilobytes: 5120, uploads: false } });
    expect(off.text()).toContain('Image uploads are turned off for this environment.');
});
