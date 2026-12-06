import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DOMWrapper, flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import BrandSetupList from '../../resources/js/features/enablement/BrandSetupList.vue';
import PartnerProfile from '../../resources/js/features/enablement/PartnerProfile.vue';
import PartnerSetupChecklist from '../../resources/js/features/enablement/PartnerSetupChecklist.vue';
import PartnerSetupPanel from '../../resources/js/features/enablement/PartnerSetupPanel.vue';
import { fileSize, payoutSummary } from '../../resources/js/features/enablement/format';
import type { BrandPanel, BrandSetup, PartnerRow, PayoutMethod } from '../../resources/js/features/enablement/types';

const { submit } = vi.hoisted(() => ({ submit: vi.fn() }));
vi.mock('@inertiajs/vue3', async () => {
    const { reactive } = await import('vue');
    return {
        Link: { props: ['href'], template: '<a :href="href"><slot /></a>' },
        useForm: (data: Record<string, unknown>) => {
            const form = reactive({
                ...data,
                errors: {} as Record<string, string>,
                processing: false,
                reset: vi.fn(),
                clearErrors: () => (form.errors = {}),
                setError: (key: string, message: string) => (form.errors = { ...form.errors, [key]: message }),
                transform: () => form,
                data: () => ({ ...data }),
                defaults: vi.fn(),
                post: (url: string, options?: object) => submit('post', url, { ...form }, options),
                put: (url: string, options?: object) => submit('put', url, { ...form }, options),
                patch: (url: string, options?: object) => submit('patch', url, { ...form }, options),
                delete: (url: string, options?: object) => submit('delete', url, { ...form }, options),
            });
            return form;
        },
    };
});

const wrappers: VueWrapper[] = [];
beforeEach(() => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
        this.setAttribute('open', '');
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
        this.removeAttribute('open');
    };
});
afterEach(() => {
    wrappers.splice(0).forEach((wrapper) => wrapper.unmount());
    submit.mockReset();
    vi.unstubAllGlobals();
});
const keep = <T extends VueWrapper>(wrapper: T) => (wrappers.push(wrapper), wrapper);
// Dialogs render beside these components, so look them up in the document.
const $ = (selector: string) => {
    const element = document.body.querySelector(selector);
    if (!element) throw new Error(`Missing ${selector}`);
    return new DOMWrapper(element);
};

const bank = {
    kind: 'bank' as const,
    bank_name: 'BPI',
    branch: '',
    holder_name: 'Maya Chen Studio',
    masked: '•••• 4821',
    preferred: true,
};
const row = (change: Partial<PartnerRow> = {}): PartnerRow => ({
    partnership_id: 'p1',
    partner_name: 'Maya Chen Studio',
    active: true,
    profile_shared: true,
    contract: 'submitted',
    payout: bank,
    payout_changed: false,
    updated_at: '2026-11-28T00:00:00Z',
    ...change,
});

it('formats masked payout methods and file sizes', () => {
    expect(payoutSummary(bank)).toBe('BPI •••• 4821');
    expect(payoutSummary({ kind: 'gcash', bank_name: '', masked: '0917 ••• 8834' })).toBe('GCash 0917 ••• 8834');
    expect(fileSize(1258291)).toBe('1.2 MB');
    expect(fileSize(340 * 1024)).toBe('340 KB');
});

it('lists current Partners with masked payout and a change warning, and keeps ended relationships under their own filter', () => {
    const partners = [
        row(),
        row({ partnership_id: 'p2', partner_name: 'Spaceship', contract: 'accepted', payout_changed: true }),
        row({ partnership_id: 'p3', partner_name: 'Old Partner', active: false, payout: null, contract: 'accepted' }),
    ];
    const figures = { partners: 2, complete: 0, contracts: 1, changes: 1, not_started: 0 };
    const all = keep(mount(BrandSetupList, { props: { partners, figures, show: 'all' } }));
    const rows = all.findAll('tbody tr');
    expect(rows).toHaveLength(2);
    expect(rows[0]!.text()).toContain('BPI •••• 4821');
    expect(rows[1]!.text()).toContain('Changed · confirm');
    expect(all.text()).not.toContain('Old Partner');
    expect(all.find('a[href="/brand/enablement?show=review"]').exists()).toBe(true);

    const ended = keep(mount(BrandSetupList, { props: { partners, figures, show: 'ended' } }));
    expect(ended.findAll('tbody tr')).toHaveLength(1);
    expect(ended.get('tbody tr').text()).toContain('Relationship ended');
});

const panel = (change: Partial<BrandPanel> = {}): BrandPanel => ({
    partnership_id: 'p1',
    partner_name: 'Maya Chen Studio',
    active: true,
    profile: null,
    profile_shared_at: null,
    payout: { ...bank, changed_at: null, previous_masked: null, acknowledged: true },
    template: null,
    contract: 'awaiting',
    submissions: [],
    history: [],
    ...change,
});

it('reveals the full payout value only after the password check, keeps it out of props and says the view is logged', async () => {
    const fetch = vi
        .fn()
        .mockResolvedValueOnce({
            ok: false,
            status: 422,
            json: async () => ({ errors: { password: ['That password is not correct.'] } }),
        })
        .mockResolvedValueOnce({
            ok: true,
            status: 200,
            json: async () => ({
                kind: 'bank',
                bank_name: 'BPI',
                branch: '',
                holder_name: 'Maya',
                value: '012345674821',
            }),
        });
    vi.stubGlobal('fetch', fetch);
    const wrapper = keep(
        mount(PartnerSetupPanel, {
            attachTo: document.body,
            props: { panel: panel(), canManage: true, payoutAvailable: true },
        }),
    );
    expect(wrapper.text()).toContain('•••• 4821');
    expect(wrapper.text()).not.toContain('012345674821');

    await wrapper.get('button.ps-inline').trigger('click');
    const form = $('dialog[aria-labelledby="reveal-payout-title"] form');
    await form.trigger('submit');
    expect(fetch).not.toHaveBeenCalled();
    expect($('dialog[aria-labelledby="reveal-payout-title"]').text()).toContain('Enter your password to confirm.');

    await $('#reveal-password').setValue('wrong');
    await form.trigger('submit');
    await flushPromises();
    expect($('dialog[aria-labelledby="reveal-payout-title"]').text()).toContain('That password is not correct.');

    await $('#reveal-password').setValue('right');
    await form.trigger('submit');
    await flushPromises();
    expect(fetch).toHaveBeenLastCalledWith(
        '/brand/enablement/partners/p1/reveal',
        expect.objectContaining({ method: 'POST' }),
    );
    expect(JSON.parse(fetch.mock.calls[1]![1].body)).toEqual({ password: 'right' });
    expect(wrapper.get('.wd-side-panel').text()).toContain('012345674821');
    expect(wrapper.get('.wd-side-panel').text()).toContain('This view is logged.');
    expect(($('#reveal-password').element as HTMLInputElement).value).toBe('');
});

it('warns about a changed payout method and hides reveal for members who cannot manage', () => {
    const changed = panel({
        payout: {
            ...bank,
            masked: '•••• 5544',
            changed_at: '2026-11-28T00:00:00Z',
            previous_masked: '•••• 4821',
            acknowledged: false,
        },
    });
    const owner = keep(
        mount(PartnerSetupPanel, {
            attachTo: document.body,
            props: { panel: changed, canManage: true, payoutAvailable: true },
        }),
    );
    expect(owner.get('.ps-warning').text()).toContain('confirm with Maya Chen Studio before paying');
    expect(owner.get('.ps-warning').text()).toContain('Previously •••• 4821');
    owner.unmount();
    wrappers.splice(0);
    const member = keep(
        mount(PartnerSetupPanel, {
            attachTo: document.body,
            props: { panel: changed, canManage: false, payoutAvailable: true },
        }),
    );
    expect(member.text()).not.toContain('Reveal…');
    expect(member.text()).not.toContain('I confirmed this change…');
});

const brand = (change: Partial<BrandSetup> = {}): BrandSetup => ({
    partnership_id: 'p1',
    brand_name: 'Northline Living',
    connected_at: '2026-11-18T00:00:00Z',
    profile_shared_at: '2026-11-18T00:00:00Z',
    payout: { ...bank, method_id: 'm1' },
    contract: 'awaiting',
    submission: null,
    template: {
        id: 't1',
        name: 'Agreement',
        version: 2,
        size: 1000,
        scan_state: 'clean',
        created_at: '2026-11-20T00:00:00Z',
    },
    ...change,
});
const method: PayoutMethod = { ...bank, id: 'm1', version: 1 };

it('orders Brands by what needs the Partner and shares details and one payout method', async () => {
    const brands = [
        brand({ partnership_id: 'p2', brand_name: 'Habi Home', contract: 'accepted' }),
        brand({
            partnership_id: 'p3',
            brand_name: 'Winter Studio',
            contract: 'changes_requested',
            submission: {
                id: 's1',
                name: 'x.pdf',
                size: 1,
                scan_state: 'clean',
                created_at: '',
                state: 'changes_requested',
                reason: 'Initial page 3',
                template_id: 't1',
                version: 2,
                decided_at: '',
            },
        }),
    ];
    const profile = {
        business_name: 'Maya Chen Studio',
        contact_name: '',
        phone: '',
        email: '',
        street: '',
        city: '',
        region: '',
        postal_code: '',
        country: '',
    };
    const wrapper = keep(
        mount(PartnerSetupChecklist, {
            attachTo: document.body,
            props: { brands, methods: [method], profile, canManage: true },
        }),
    );
    const cards = wrapper.findAll('.ps-brand-card');
    expect(cards[0]!.text()).toContain('Winter Studio');
    expect(cards[0]!.text()).toContain('“Initial page 3”');
    expect(cards[0]!.get('a').text()).toBe('Upload signed copy');
    expect(cards[1]!.text()).toContain('3 of 3 done');

    await cards[1]!.findAll('button')[0]!.trigger('click');
    await $('dialog[aria-labelledby="share-setup-title"] form').trigger('submit');
    expect(submit).toHaveBeenCalledWith(
        'put',
        '/partner/enablement/shares/p2',
        expect.objectContaining({ profile: true, method: 'm1' }),
        expect.anything(),
    );
});

it('adds a payout method with the password and keeps the stored value when editing leaves it empty', async () => {
    const wrapper = keep(
        mount(PartnerProfile, {
            attachTo: document.body,
            props: { profile: null, methods: [method], brands: [brand()], canManage: true, payoutAvailable: true },
        }),
    );
    expect(wrapper.get('.ps-method').text()).toContain('•••• 4821');
    expect(wrapper.get('.ps-method').text()).toContain('Shared with Northline Living');

    await wrapper.get('.ps-method [aria-label^="Edit payout method"]').trigger('click');
    expect($('dialog[aria-labelledby="payout-method-title"]').text()).toContain(
        'Currently •••• 4821. Leave empty to keep it.',
    );
    await $('#payout-password').setValue('secret');
    await $('dialog[aria-labelledby="payout-method-title"] form').trigger('submit');
    expect(submit).toHaveBeenCalledWith(
        'patch',
        '/partner/enablement/payout-methods/m1',
        expect.objectContaining({ value: '', password: 'secret', kind: 'bank' }),
        expect.anything(),
    );
});

it('says payout methods are unavailable without the encryption key and offers no way to add one', () => {
    const wrapper = keep(
        mount(PartnerProfile, {
            props: { profile: null, methods: [], brands: [], canManage: true, payoutAvailable: false },
        }),
    );
    expect(wrapper.text()).toContain('Payout methods are unavailable in this environment');
    expect(wrapper.findAll('button').some((button) => button.text().includes('Add payout method'))).toBe(false);
});
