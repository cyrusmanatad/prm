import { afterEach, expect, it, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { nextTick } from 'vue';
import HomeView from '../../resources/js/features/home/HomeView.vue';
import type { BrandHome, CreatorHome, HomeStage } from '../../resources/js/features/home/types';

const router = vi.hoisted(() => ({ reload: vi.fn() }));
vi.mock('@inertiajs/vue3', () => ({
    usePage: () => ({ url: '/partner/home', props: {} }),
    Link: { props: ['href'], template: '<a :href="href"><slot /></a>' },
    router,
}));
const wrappers: VueWrapper[] = [];
afterEach(() => {
    wrappers.splice(0).forEach((wrapper) => wrapper.unmount());
    window.localStorage.clear();
    vi.useRealTimers();
});

const stageNames = ['Lead', 'Pitched', 'Negotiating', 'Onboarded', 'Active', 'Repeat Client', 'Lost'];
const stages = (counts: number[], totals: HomeStage['totals'][] = []): HomeStage[] =>
    stageNames.map((label, index) => ({
        value: label.toLowerCase().replace(' ', '-'),
        label,
        count: counts[index] ?? 0,
        totals: totals[index] ?? [],
    }));

function creator(overrides: Partial<CreatorHome> = {}): CreatorHome {
    return {
        clock: new Date().toISOString(),
        tasks: {
            reminders: [
                { id: 'r1', title: 'Call back', due_at: '2020-01-01T00:00:00Z', lead: 'Cedar Coffee' },
                { id: 'r2', title: 'Send deck', due_at: '2999-01-01T00:00:00Z', lead: null },
            ],
            reminderTotal: 9,
            onboarding: [{ id: 'o1', label: 'Intake', lead: 'Lumen Skin', submitted_at: '2026-11-20T00:00:00Z' }],
            onboardingTotal: 1,
            leadsDue: 2,
        },
        metrics: {
            openLeads: 5,
            openValue: [
                { currency: 'PHP', amount_minor: '1234500' },
                { currency: 'USD', amount_minor: '9900' },
            ],
            remindersDue: 4,
            onboardingReview: 1,
            partnerships: 3,
        },
        stages: stages([2, 1, 0, 1, 1, 0, 3], [[{ currency: 'PHP', amount_minor: '1000000' }]]),
        recent: [
            {
                id: 'e1',
                name: 'Cedar Coffee',
                stage: 'negotiating',
                currency: 'PHP',
                value_minor: '1000000',
                next_action_due: null,
                updated_at: '2026-11-23T00:00:00Z',
            },
        ],
        activity: [
            {
                id: 'a1',
                kind: 'stage',
                entry_id: 'e1',
                name: 'Cedar Coffee',
                body: 'Stage changed from pitched to negotiating.',
                occurred_at: '2026-11-23T00:00:00Z',
            },
            { id: 'a2', kind: 'note', entry_id: 'e1', name: 'Cedar Coffee', body: '', occurred_at: null },
        ],
        profilePublished: false,
        ...overrides,
    };
}

function brand(overrides: Partial<BrandHome> = {}): BrandHome {
    return {
        clock: new Date().toISOString(),
        tasks: { pendingInvitations: null, updatedWeek: 1, registeredRecent: 0 },
        metrics: { activePartners: 4, leadsRegistered: 6, registeredRecent: 0, partnersWithLeads: 2 },
        stages: stages([6]),
        recent: [],
        activity: [
            {
                id: 'g1',
                display_name: 'Harbor Hotel',
                stage: 'lead',
                partner_name: 'Cedar Creator',
                registered_at: '2026-11-20T00:00:00Z',
                shared_updated_at: '2026-11-22T00:00:00Z',
                event: 'updated',
            },
        ],
        canManage: false,
        ...overrides,
    };
}

function view(props: Record<string, unknown>) {
    const wrapper = mount(HomeView, {
        props: { accountName: 'Jordan Reyes', ...props } as never,
        attachTo: document.body,
    });
    wrappers.push(wrapper);
    return wrapper;
}

it('shows Partner figures, stacked currencies and all seven stored stages without inventing figures', () => {
    const wrapper = view({ experience: 'partner', home: creator() });
    // Different currencies are listed one per line, never added together (UXR-10).
    const money = wrapper.get('.wd-home-money');
    expect(money.findAll('span').map((line) => line.text())).toEqual(['PHP 12,345.00', 'USD 99.00']);
    expect(wrapper.text()).toContain('Brand partnerships');
    // Only Reminders due is tinted, because it asks for action.
    const tinted = wrapper.findAll('.wd-stat-card.is-attention');
    expect(tinted.map((card) => card.get('h3').text())).toEqual(['Reminders due']);
    expect(wrapper.findAll('.wd-home-stage-list li')).toHaveLength(7);
    expect(wrapper.get('.wd-home-stage-bar').attributes('aria-label')).toBe(
        'Leads by stage: Lead 2, Pitched 1, Negotiating 0, Onboarded 1, Active 1, Repeat Client 0, Lost 3',
    );
    // Lost is set apart as outside the pipeline.
    expect(wrapper.get('.wd-home-stage-list li.is-lost').text()).toContain('Lost · not in pipeline');
    expect(wrapper.get('.wd-home-table a').attributes('href')).toBe('/partner/leads?entry=e1');
    expect(wrapper.text()).not.toMatch(/vs last quarter|Build with AI|unread/i);
    // The prompt points at the existing media-kit lead link.
    expect(wrapper.get('.wd-home-prompt a').attributes('href')).toBe('/partner/media-kit');
    // Everything is on one page: no view tabs and no unavailable Feed tab.
    expect(wrapper.findAll('[role="tab"]')).toHaveLength(0);
    expect(wrapper.text()).not.toContain('Feed');
});

it('groups activity by day, names conversation kinds only and shows six entries until expanded', async () => {
    const day = 86_400_000;
    const rows = Array.from({ length: 8 }, (_, index) => ({
        id: `x${index}`,
        kind: 'note',
        entry_id: 'e1',
        name: `Lead ${index}`,
        body: '',
        occurred_at: new Date(Date.now() - (index < 2 ? day : 6 * day)).toISOString(),
    }));
    const wrapper = view({ experience: 'partner', home: creator({ activity: [...creator().activity, ...rows] }) });
    const card = wrapper.get('.wd-home-activity-card');
    expect(card.text()).toContain('Cedar Coffee: Stage Pitched → Negotiating');
    // Logged conversations name their kind only; their text stays in the lead drawer.
    expect(card.text()).toContain('Cedar Coffee: Note logged');
    expect(card.findAll('.wd-home-activity-day').map((heading) => heading.text())).toContain('Yesterday');
    expect(card.findAll('.wd-home-activity li')).toHaveLength(6);
    const more = card.get('button.wd-home-more');
    expect(more.text()).toBe('Show 4 more');
    expect(more.attributes('aria-expanded')).toBe('false');
    await more.trigger('click');
    expect(card.findAll('.wd-home-activity li')).toHaveLength(10);
    expect(more.attributes('aria-expanded')).toBe('true');
    expect(more.text()).toBe('Show fewer');
});

it('refreshes only the Home data and dismisses the prompt as a display preference', async () => {
    const wrapper = view({
        experience: 'professional',
        home: creator({ profilePublished: true, metrics: { ...creator().metrics, partnerships: null } }),
    });
    expect(wrapper.get('.wd-home-prompt h2').text()).toBe('Share your client inquiry link');
    expect(wrapper.get('.wd-home-prompt a').attributes('href')).toBe('/professional/profile');
    expect(wrapper.text()).not.toContain('Brand partnerships');
    await wrapper.get('button.wd-home-refresh').trigger('click');
    expect(router.reload).toHaveBeenCalledWith(expect.objectContaining({ only: ['home'] }));
    await wrapper.get('.wd-home-dismiss').trigger('click');
    expect(wrapper.find('.wd-home-prompt').exists()).toBe(false);
    expect(window.localStorage.getItem('weavdash.home.prompt.professional')).toBe('dismissed');
    // Focus moves to the next card rather than being lost.
    expect(document.activeElement?.id).toBe('home-stages-title');
});

it('labels Brand figures as relationships or registrations and hides invitation figures from other roles', async () => {
    const wrapper = view({ experience: 'brand', home: brand() });
    const metrics = wrapper.findAll('.wd-stat-card h3').map((heading) => heading.text());
    expect(metrics).toEqual(['Active partners', 'Registered leads', 'Registered (30 days)', 'Partners with leads']);
    expect(wrapper.findAll('.wd-stat-card.is-attention')).toHaveLength(0);
    expect(wrapper.text()).not.toContain('invitation');
    // Non-managers get no invitation prompt.
    expect(wrapper.find('.wd-home-prompt').exists()).toBe(false);
    expect(wrapper.text()).toContain('Registered leads by stage');
    expect(wrapper.find('.wd-home-stage-value').exists()).toBe(false);
    expect(wrapper.text()).not.toContain('not in pipeline');
    expect(wrapper.text()).toContain('Leads your partners register with you will appear here.');
    expect(wrapper.get('#home-tasks-title').text()).toBe('Your tasks');
    expect(wrapper.get('.wd-home-task').attributes('href')).toBe('/brand/lead-registrations');
    expect(wrapper.get('.wd-home-activity-card').text()).toContain(
        'Harbor Hotel: Cedar Creator updated shared details',
    );

    const manager = view({
        experience: 'brand',
        home: brand({ canManage: true, tasks: { pendingInvitations: 2, updatedWeek: 0, registeredRecent: 3 } }),
    });
    expect(manager.findAll('.wd-home-task').map((task) => task.text())).toEqual([
        '2 partner invitations awaiting acceptance',
        '3 leads registered in the last 30 days',
    ]);
    expect(manager.get('.wd-home-prompt a').attributes('href')).toBe('/brand');
});

function attention() {
    const base = creator();
    return creator({
        tasks: {
            ...base.tasks,
            reminders: [
                { id: 'r2', title: 'Send deck', due_at: '2999-01-01T00:00:00Z', lead: null, entry_id: null },
                { id: 'r1', title: 'Call back', due_at: '2020-01-02T09:00:00Z', lead: 'Cedar Coffee', entry_id: 'e1' },
            ],
            reminderTotal: 12,
            leadsDue: 9,
            dueLeads: [
                { id: 'e1', name: 'Cedar Coffee', next_action_due: '2020-01-05T09:00:00Z' },
                { id: 'e9', name: 'Harbor Hotel', next_action_due: '2020-01-01T09:00:00Z' },
            ],
            approvals: 2,
        },
    });
}

it('groups what needs attention by lead and day, oldest first, each opening its record', () => {
    const wrapper = view({ experience: 'partner', home: attention() });
    expect(wrapper.get('#home-tasks-title').text()).toBe('Needs attention');
    // The badge counts every due item, not only the rows loaded on Home.
    expect(wrapper.get('.wd-home-tasks-header .wd-badge').text()).toBe('21 due');
    expect(wrapper.get('.wd-home-tasks-header .wd-badge').classes()).toContain('wd-badge-danger');

    const days = wrapper.findAll('.wd-home-day-title').map((title) => title.text());
    expect(days[0]).toMatch(/^Due Jan 1.*days overdue$/);
    expect(days[1]).toMatch(/^Due Jan 2.*days overdue$/);
    expect(days.at(-1)).toBe('Waiting for review');

    const groups = wrapper.findAll('.wd-home-group');
    expect(groups.map((group) => group.get('.wd-home-group-name').text())).toEqual([
        'Harbor Hotel',
        'Cedar Coffee',
        'Send deck',
    ]);
    // Cedar Coffee's reminder and next action share one row; the later item names its own day.
    expect(groups[1]!.findAll('.wd-home-item').map((item) => item.text())).toEqual([
        expect.stringMatching(/^Reminder: Call back, overdue, was due Jan 2/),
        expect.stringMatching(/^Next action · due Jan 5, overdue, was due Jan 5/),
    ]);
    expect(groups[2]!.text()).toContain('Reminder · not linked to a lead');
    expect(wrapper.findAll('.wd-home-open').map((link) => link.attributes('href'))).toEqual([
        '/partner/leads?entry=e9',
        '/partner/leads?entry=e1',
        '/partner/contacts?state=due',
    ]);
    expect(wrapper.get('.wd-home-open').attributes('aria-label')).toBe('Open Harbor Hotel');
    // Each figure links through a top-right icon named for its destination.
    expect(wrapper.get('.wd-stat-card a').attributes('aria-label')).toBe('View open leads');
    expect(wrapper.get('.wd-stat-card a').text()).toBe('');
    expect(wrapper.findAll('.wd-home-others a').map((link) => link.attributes('href'))).toEqual([
        '/partner/onboarding?request=o1',
        '/automation',
    ]);
    expect(wrapper.text()).toContain('2 follow-up drafts waiting for your approval');
    expect(wrapper.text()).toContain('View all due reminders (12)');
    expect(wrapper.text()).toContain('View all leads with a next action due (9)');
});

it('filters to reminders or next actions with counts and an empty message per filter', async () => {
    const wrapper = view({ experience: 'partner', home: attention() });
    const chips = wrapper.findAll('.wd-filter-chips button');
    expect(chips.map((chip) => chip.text())).toEqual(['All 6', 'Reminders 2', 'Next actions 2']);
    expect(chips[0]!.attributes('aria-pressed')).toBe('true');

    await chips[1]!.trigger('click');
    expect(wrapper.findAll('.wd-home-item').map((item) => item.text().split(',')[0])).toEqual([
        'Reminder: Call back',
        'Reminder · not linked to a lead',
    ]);
    expect(wrapper.find('.wd-home-others').exists()).toBe(false);

    await chips[2]!.trigger('click');
    expect(wrapper.findAll('.wd-home-group-name').map((name) => name.text())).toEqual(['Harbor Hotel', 'Cedar Coffee']);

    const none = view({
        experience: 'partner',
        home: creator({ tasks: { ...attention().tasks, dueLeads: [], leadsDue: 0 } }),
    });
    await none.findAll('.wd-filter-chips button')[2]!.trigger('click');
    expect(none.get('.wd-home-attention-empty').text()).toBe('No next actions are due.');
});

it('says when nothing needs attention and links to the leads board', () => {
    const wrapper = view({
        experience: 'professional',
        home: creator({
            tasks: {
                reminders: [],
                reminderTotal: 0,
                onboarding: [],
                onboardingTotal: 0,
                leadsDue: 0,
                dueLeads: [],
                approvals: 0,
            },
        }),
    });
    expect(wrapper.findAll('.wd-home-group')).toHaveLength(0);
    expect(wrapper.find('.wd-home-tasks-header .wd-badge').exists()).toBe(false);
    expect(wrapper.find('.wd-filter-chips').exists()).toBe(false);
    const empty = wrapper.get('.wd-home-attention-empty');
    expect(empty.text()).toContain('Nothing needs attention.');
    expect(empty.get('a').attributes('href')).toBe('/professional/leads');
});

it('marks overdue next actions in the recent leads table and keeps values on one line', () => {
    const base = creator();
    const wrapper = view({
        experience: 'partner',
        home: creator({ recent: [{ ...base.recent[0]!, next_action_due: '2020-01-01T09:00:00Z' }] }),
    });
    const cells = wrapper.findAll('.wd-home-table td');
    expect(cells[2]!.classes()).toContain('is-numeric');
    expect(cells[3]!.text()).toContain('Overdue');
});

it.each([
    [0, 'Good morning'],
    [11, 'Good morning'],
    [12, 'Good afternoon'],
    [17, 'Good afternoon'],
    [18, 'Good evening'],
    [23, 'Good evening'],
])('greets the signed-in person by first name at local hour %i (D47)', (hour, greeting) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 17, hour, 0));
    const wrapper = view({ experience: 'partner', home: creator() });
    expect(wrapper.get('h1').text()).toBe(`${greeting}, Jordan`);
    expect(wrapper.get('.wd-home-date').text()).toBe('Tuesday 17 November');
});

it('turns the greeting at noon and evening, the date at midnight, and stops its clock on unmount', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 17, 11, 59));
    const wrapper = mount(HomeView, {
        props: { accountName: 'Jordan Reyes', experience: 'brand', home: brand() } as never,
    });
    expect(wrapper.get('h1').text()).toBe('Good morning, Jordan');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(wrapper.get('h1').text()).toBe('Good afternoon, Jordan');
    vi.setSystemTime(new Date(2026, 10, 17, 17, 59));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(wrapper.get('h1').text()).toBe('Good evening, Jordan');
    vi.setSystemTime(new Date(2026, 10, 17, 23, 59));
    await vi.advanceTimersByTimeAsync(60_000);
    await nextTick();
    expect(wrapper.get('h1').text()).toBe('Good morning, Jordan');
    expect(wrapper.get('.wd-home-date').text()).toBe('Wednesday 18 November');
    wrapper.unmount();
    expect(vi.getTimerCount()).toBe(0);
});

it('greets without a name when the account has none', () => {
    const wrapper = view({ experience: 'partner', home: creator(), accountName: '  ' });
    expect(wrapper.get('h1').text()).toMatch(/^Good (morning|afternoon|evening)$/);
});
