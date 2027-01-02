import { afterEach, expect, it, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { ref } from 'vue';
import Entitlements from '../../resources/js/pages/Entitlements.vue';
import {
    entitlementState,
    parseTimestamp,
    termProgress,
    usageGroups,
    usageSummary,
    usageTone,
} from '../../resources/js/features/entitlements/usage';

const page = vi.hoisted(() => ({ url: '/workspace/entitlements', props: {} as Record<string, unknown> }));
vi.mock('@inertiajs/vue3', () => ({
    usePage: () => page,
    Link: { props: ['href'], template: '<a :href="href"><slot /></a>' },
    Head: { template: '<span data-head />' },
    router: { post: vi.fn() },
}));
const wrappers: VueWrapper[] = [];
afterEach(() => {
    wrappers.splice(0).forEach((wrapper) => wrapper.unmount());
    page.props = {};
});

const usage = [
    { resource: 'pipeline_entries', used: 17, limit: 20 },
    { resource: 'brand_contacts', used: 12, limit: 50 },
    { resource: 'invoice_drafts', used: 10, limit: 10 },
    { resource: 'manual_payments', used: 1, limit: 0 },
];

it('classifies usage against limits', () => {
    expect(usage.map(usageTone)).toEqual(['near', 'ok', 'full', 'excluded']);
    expect(usageTone({ resource: 'reminders', used: 7, limit: 10 })).toBe('ok');
    expect(usageTone({ resource: 'reminders', used: 8, limit: 10 })).toBe('near');
    expect(usageSummary(usage)).toEqual({ within: 1, near: 1, full: 1 });
});

it('groups resources by area with readable labels', () => {
    const groups = usageGroups([...usage, { resource: 'future_records', used: 0, limit: 5 }]);
    expect(groups.map((group) => group.label)).toEqual(['Client work', 'Finance', 'Other records']);
    expect(groups[1]!.rows.map((row) => row.label)).toEqual(['Private invoice drafts', 'Manual payment records']);
    expect(groups[2]!.rows[0]!.label).toBe('future records');
});

it('parses PostgreSQL timestamps and summarizes the term', () => {
    expect(parseTimestamp('2026-11-01 00:00:00+00')?.toISOString()).toBe('2026-11-01T00:00:00.000Z');
    const start = '2026-11-01 00:00:00+00';
    const end = '2027-01-30 00:00:00+00';
    expect(termProgress(start, end, new Date('2026-12-05T12:00:00Z'))).toEqual({
        percent: 38,
        summary: 'Day 35 of 90 · 56 days left',
    });
    expect(termProgress(start, end, new Date('2026-10-30T00:00:00Z'))?.summary).toBe('Starts in 2 days');
    expect(termProgress(start, end, new Date('2027-02-01T00:00:00Z'))?.summary).toBe('Ended 30 Jan 2027');
    expect(termProgress('bad', end)).toBeNull();
    expect(entitlementState('unassigned-development').label).toBe('No pilot assigned');
});

function render(experience: string, entitlements: InstanceType<typeof Entitlements>['$props']['entitlements']) {
    const wrapper = mount(Entitlements, {
        props: { account: { name: 'Ada', email: 'ada@example.test' }, entitlements },
        global: {
            provide: { workspaceExperience: ref(experience) },
            stubs: { FoundationShell: { template: '<div><slot /></div>' } },
        },
    });
    wrappers.push(wrapper);
    return wrapper;
}

it('renders the plan summary, meters and limit states', () => {
    const wrapper = render('partner', {
        state: 'active',
        plan: {
            name: 'Creator pilot',
            version: 2,
            assignment_version: 3,
            starts_at: '2026-11-01 00:00:00+00',
            ends_at: '2027-01-30 00:00:00+00',
        },
        usage,
    });
    expect(wrapper.find('h1').text()).toBe('Plan');
    expect(wrapper.find('#plan-heading').text()).toBe('Creator pilot');
    expect(wrapper.find('section').attributes('aria-labelledby')).toBe('plan-heading');
    expect(wrapper.text()).toContain('Active');
    expect(wrapper.text()).toContain('1 Nov 2026');
    const meters = wrapper.findAll('.wd-usage-meter');
    expect(meters.map((meter) => meter.find('h4').text())).toEqual([
        'Client leads',
        'Client contacts',
        'Private invoice drafts',
        'Manual payment records',
    ]);
    expect(meters[0]!.text()).toContain('85% used');
    expect(meters[0]!.text()).toContain('3 left');
    expect(meters[2]!.text()).toContain('Limit reached');
    expect(meters[3]!.text()).toContain('Not included');
    expect(meters[3]!.find('.wd-usage-meter-figure').text()).toBe('1 existing record');
    expect(meters[3]!.find('.wd-usage-meter-track').exists()).toBe(false);
    expect(meters[2]!.find('.wd-usage-meter-figure').text()).toBe('10 of 10 used');
    expect(wrapper.find('.wd-plan-dates').text()).toMatch(/^Starts 1 Nov 2026, ends 30 Jan 2027$/);
    expect(wrapper.text()).toContain('Voided drafts and payments still count toward limits.');
});

it('calls the page Plan for Partner only', () => {
    for (const [kind, experience, title] of [
        ['creator', 'partner', 'Plan'],
        ['creator', 'professional', 'Workspace subscription'],
        ['brand', 'partner', 'Pilot entitlements'],
    ] as const) {
        page.props = { activeWorkspace: { kind, experience } };
        const wrapper = render(experience, { state: 'unassigned-development', plan: null, usage: [] });
        expect(wrapper.get('h1').text()).toBe(title);
        expect(wrapper.get('[data-head]').attributes('title')).toBe(title);
    }
});

it('shows the unassigned and pending activation states', () => {
    const pilot = render('partner', { state: 'unassigned-development', plan: null, usage: [] });
    expect(pilot.find('.wd-empty-state h3').text()).toBe('No limits configured');
    expect(pilot.find('.wd-badge').text()).toBe('No pilot assigned');
    expect(pilot.find('.wd-usage-meter').exists()).toBe(false);
    const professional = render('professional', { state: 'pending activation', plan: null, usage: [] });
    expect(professional.find('h1').text()).toBe('Workspace subscription');
    expect(professional.find('.wd-empty-state h3').text()).toBe('Activation is pending');
    expect(professional.find('.wd-badge').text()).toBe('Pending activation');
});

it('shows why work is paused on an inactive professional subscription', () => {
    const wrapper = render('professional', {
        state: 'expired',
        plan: {
            name: 'Annual',
            version: 1,
            assignment_version: 1,
            starts_at: '2025-11-01 00:00:00+00',
            ends_at: '2026-11-01 00:00:00+00',
        },
        usage,
    });
    expect(wrapper.get('.wd-plan-paused').classes()).toContain('is-danger');
    expect(wrapper.get('.wd-plan-paused').text()).toContain('Contact your administrator to renew access.');
    const notes = wrapper.findAll('.wd-usage-meter-note').map((note) => note.text());
    expect(notes.slice(0, 3)).toEqual(Array(3).fill('New records are paused while the subscription is inactive.'));
    expect(notes[3]).toBe("This plan doesn't allow new records.");
    expect(render('partner', { state: 'expired', plan: null, usage: [] }).find('.wd-plan-paused').exists()).toBe(false);
});
