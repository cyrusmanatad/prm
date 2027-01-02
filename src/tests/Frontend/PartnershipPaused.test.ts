import { afterEach, expect, it, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { nextTick } from 'vue';
import BrandDashboard from '../../resources/js/features/portals/BrandDashboard.vue';
import PartnerDashboard from '../../resources/js/features/portals/PartnerDashboard.vue';
import type { PortalData } from '../../resources/js/features/portals/types';
import RowActionMenu, { type RowAction } from '../../resources/js/components/RowActionMenu.vue';

const state = vi.hoisted(() => ({ professional: false }));
vi.mock('@inertiajs/vue3', () => ({
    Link: { props: ['href'], template: '<a :href="href"><slot /></a>' },
    router: { get: vi.fn(), post: vi.fn() },
    usePage: () => ({ url: '/brand', props: {} }),
}));
vi.mock('../../resources/js/composables/useWorkspaceExperience', async () => {
    const { ref } = await import('vue');
    return {
        useWorkspaceExperience: () => ({
            professional: ref(state.professional),
            path: (value: string) => value,
            clientLabel: 'brand',
        }),
    };
});
const wrappers: VueWrapper[] = [];
afterEach(() => {
    state.professional = false;
    wrappers.splice(0).forEach((wrapper) => wrapper.unmount());
    vi.useRealTimers();
});

const relationship = (paused: boolean) => ({
    id: paused ? 'paused' : 'active',
    brand_name: paused ? 'Harbor Brand' : 'Cedar Brand',
    creator_name: paused ? 'Harbor Creator' : 'Cedar Creator',
    status: 'active',
    accepted_at: '2026-11-01T00:00:00+00:00',
    paused,
});
const data = (kind: 'brand' | 'creator') => ({
    account: { name: 'Jordan Vale', email: 'jordan@example.test' },
    workspace: { id: 'w', name: 'Workspace', kind },
    relationships: [relationship(false), relationship(true)],
    canManage: true,
    pipeline: null,
});
const stubs = {
    AccountMenu: true,
    PartnerChrome: { template: '<div><slot /></div>' },
    LeadManager: true,
    PipelineBoard: true,
};

it('titles Leads with its navigation label and leaves the greeting and date to Home (D47)', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 17, 9, 0));
    const wrapper = mount(PartnerDashboard, { props: { data: data('creator') }, global: { stubs } });
    wrappers.push(wrapper);
    expect(wrapper.get('h1').text()).toBe('Leads');
    expect(wrapper.text()).not.toMatch(/Good (morning|afternoon|evening)|Tuesday 17 November/);
});

it.each([
    { experience: 'Partner', professional: false, title: 'Leads' },
    { experience: 'Professional', professional: true, title: 'Client leads' },
])('shows no placeholder cards on the $experience leads page', ({ professional, title }) => {
    state.professional = professional;
    const pipeline = { totals: [], filters: { q: '' }, canWrite: true };
    const wrapper = mount(PartnerDashboard, {
        props: {
            data: { ...data('creator'), relationships: [relationship(false)], pipeline } as unknown as PortalData,
        },
        global: { stubs },
    });
    wrappers.push(wrapper);
    expect(wrapper.get('h1').text()).toBe(title);
    const text = wrapper.text();
    expect(text).not.toMatch(/autopilot|next best actions|unavailable|contacts and due reminders/i);
    expect(wrapper.find('button[aria-pressed]').exists()).toBe(false);
    // What people work with stays.
    expect(text).toContain('Share my lead link');
    expect(text).toContain('+ Add lead');
    expect(wrapper.find('lead-manager-stub').exists()).toBe(true);
    const partners = wrapper.get('aside');
    expect(partners.text()).toContain('From your brand partners');
    expect(partners.findAll('p').map((item) => item.text())).toEqual(['Active partnership']);
    expect(partners.getComponent(RowActionMenu).props('label')).toBe('Actions for Cedar Brand');
});

it('labels a partner whose workspace is suspended as paused on the brand roster, in words, and keeps the partnership manageable', () => {
    const wrapper = mount(BrandDashboard, { props: { data: data('brand') }, global: { stubs } });
    wrappers.push(wrapper);
    const rows = wrapper.findAll('tbody tr');
    expect(rows).toHaveLength(2);
    expect(rows[0]!.text()).toContain('Since');
    expect(rows[0]!.find('.wd-badge').exists()).toBe(false);
    expect(rows[1]!.get('.wd-badge').text()).toBe('Paused');
    expect(rows[1]!.text()).toContain("This partner's workspace is currently unavailable. The partnership is kept.");
    expect(rows[1]!.text()).not.toContain('Since');
    expect(rows[1]!.text()).not.toMatch(/suspend/i);
    // Ending the partnership stays available in the row menu (D46).
    const menu = rows[1]!.getComponent(RowActionMenu);
    expect(menu.props('label')).toBe('Actions for Harbor Creator');
    expect((menu.props('actions') as RowAction[]).at(-1)!.label).toBe('End partnership…');
    // A paused partner shows no figures: a zero would read as "no registrations".
    expect(rows[1]!.findAll('td')[0]!.text()).toBe('Paused');
    expect(rows[1]!.findAll('td')[1]!.text()).toBe('Paused');
});

it('labels a brand whose workspace is suspended as paused in the partner portal', () => {
    const wrapper = mount(PartnerDashboard, { props: { data: data('creator') }, global: { stubs } });
    wrappers.push(wrapper);
    const text = wrapper.text();
    expect(text).toContain('Cedar Brand');
    expect(wrapper.findAll('.wd-badge')).toHaveLength(1);
    expect(wrapper.get('.wd-badge').text()).toBe('Paused');
    expect(text).toContain("This brand's workspace is currently unavailable. The partnership is kept.");
    expect(text).not.toMatch(/suspend/i);
});
