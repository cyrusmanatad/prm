import { expect, test } from 'vitest';
import { CHOICES } from '../src/app/view';
import { filterCommands } from '../src/layouts/command-menu';
import { brandHome } from '../src/mock/brand';
import { creatorHome, professionalHub } from '../src/mock/creator';
import { clock } from '../src/mock/workspaces';
import { money, moneyList } from '../src/screens/shared/format';
import { brandModel, creatorModel, type Context, type HomeModel } from '../src/screens/home/model';

const context = (change: Partial<Context> = {}): Context => ({
    now: clock,
    allowed: true,
    ended: false,
    owner: true,
    professional: false,
    removed: new Set(),
    href: (page) => `/partner/${page}`,
    ...change,
});
const names = (model: HomeModel) =>
    model.queue.groups.map(({ title, items }) => [title, ...items.map(({ name }) => name)]);

const late = (model: HomeModel) => model.queue.groups.find(({ title }) => title === 'Late')?.items ?? [];

test('a reminder and the next action of the same lead are two rows, each with its own date and step', () => {
    const model = creatorModel(creatorHome('partner', 'normal', 'owner'), null, context());
    expect(names(model)).toEqual([
        ['Late', 'Fernhollow', 'Fernhollow', 'Marrowby Tea'],
        ['Next 24 hours', 'Pellwick Paper', 'Renew the equipment insurance'],
        ['Waiting for your answer', 'Harbourlane Coffee', '2 follow-up drafts'],
    ]);
    expect(model.headline).toBe('Seven things need you');
    expect(late(model)[0]).toMatchObject({ detail: 'The next action is due', when: '2 days late', step: 'Open lead' });
    expect(late(model)[1]).toMatchObject({
        detail: 'Send the revised rate card',
        when: '1 day late',
        step: 'Mark done',
        moves: '“Send the revised rate card”',
    });
});

test('finishing or moving one of the two takes only that row away, and the headline follows', () => {
    const home = creatorHome('partner', 'normal', 'owner');
    const without = (...ids: string[]) => creatorModel(home, null, context({ removed: new Set(ids) }));
    expect(late(without('r1')).map(({ detail }) => detail)).toEqual([
        'The next action is due',
        'The next action is due',
    ]);
    expect(late(without('fernhollow')).map(({ name, detail }) => [name, detail])).toEqual([
        ['Fernhollow', 'Send the revised rate card'],
        ['Marrowby Tea', 'The next action is due'],
    ]);
    expect(without('r1').headline).toBe('Six things need you');
    const done = creatorModel(
        { ...home, tasks: { ...home.tasks, onboarding: [], onboardingTotal: 0, approvals: 0 } },
        null,
        context({ removed: new Set([...home.tasks.reminders, ...home.tasks.dueLeads].map(({ id }) => id)) }),
    );
    expect(done.headline).toBe('Nothing is waiting for you');
    expect(done.first).toBeNull();
});

test('the headline of a busy workspace counts what is not shown, and links lead to it', () => {
    const home = creatorHome('partner', 'busy', 'owner');
    home.tasks.onboardingTotal += 4;
    const model = creatorModel(home, null, context());
    const rows = model.queue.groups.flatMap(({ items }) => items).length;
    expect(model.queue.more.map(({ text }) => text)).toEqual([
        '8 more reminders are due',
        '6 more leads have a next action due',
        '4 more onboarding forms wait for your answer',
    ]);
    expect(model.headline).toBe(`${rows + 18} things need you`);
    expect(model.late).toBe(`${late(model).length + 6} things are late. `);
});

test('the number of late things is a minimum when reminders that are not shown may be late', () => {
    const home = creatorHome('partner', 'busy', 'owner');
    home.tasks.reminders = home.tasks.reminders.filter(({ due_at }) => new Date(due_at) < clock);
    expect(creatorModel(home, null, context()).late).toBe('At least 14 things are late. ');
    expect(creatorModel(creatorHome('partner', 'empty', 'owner'), null, context()).late).toBe('');
});

test('a form without a date does not claim to be from today', () => {
    const home = creatorHome('partner', 'normal', 'owner');
    home.tasks.onboarding[0]!.submitted_at = null;
    const answers = creatorModel(home, null, context()).queue.groups.at(-1)?.items;
    expect(answers?.find(({ name }) => name === 'Harbourlane Coffee')?.when).toBe('No date');
});

test('logged conversations are named for what they are', () => {
    const home = creatorHome('partner', 'normal', 'owner');
    const kinds = ['note', 'chat', 'snoozed', 'created', 'something-new'];
    home.activity = home.recent.map(({ id, name }, index) => ({
        id,
        name,
        entry_id: id,
        kind: kinds[index] ?? '',
        body: '',
        occurred_at: '2026-12-17T08:00:00',
    }));
    expect(creatorModel(home, null, context()).recent.rows.map(({ event }) => event)).toEqual([
        'Note logged',
        'Chat logged',
        'Next action moved',
        'Added',
        'Updated',
    ]);
});

test('someone who may not write gets no action, only a way to open', () => {
    const creator = creatorModel(creatorHome('partner', 'normal', 'viewer'), null, context({ allowed: false }));
    const ended = creatorModel(
        creatorHome('professional', 'normal', 'owner'),
        professionalHub('normal', 'owner', 'paused'),
        context({ professional: true, ended: true }),
    );
    const brand = brandModel(brandHome('normal', 'member'), context({ allowed: false }));
    for (const { queue } of [creator, ended, brand]) {
        for (const item of queue.groups.flatMap(({ items }) => items)) {
            expect(item.step).toMatch(/^Open( Money)?$/);
            expect(item).not.toHaveProperty('reminder');
            expect(item).not.toHaveProperty('moves');
        }
    }
    expect(creator.headline).toBe('Six things are waiting');
    expect(brand.notes, 'invitations are hidden from a member').toEqual([]);
});

test('a Brand sees its decisions, oldest first, and approved rewards apart from them', () => {
    const model = brandModel(brandHome('normal', 'owner'), context());
    expect(names(model)).toEqual([
        ['Waiting for your decision', 'Tomas Rell', 'Juniper Hale', 'Ines Okafor-Vale', 'Priya Dunmore'],
        ['Approved, not yet delivered', 'Kofi Lanstrom'],
    ]);
    expect(model.headline).toBe('Four decisions are waiting');
});

test('a Brand starts with first steps only when nothing at all is there, and only for who can invite', () => {
    const empty = brandHome('empty', 'owner');
    const { awards, setup } = brandHome('normal', 'owner');
    expect(brandModel(empty, context()).first?.steps).toHaveLength(3);
    expect(brandModel(empty, context({ allowed: false })).first?.steps).toEqual([]);
    for (const change of [
        { awards: awards.filter(({ state }) => state === 'pending') },
        { awards: awards.filter(({ state }) => state === 'approved') },
        { setup },
        { tasks: { pendingInvitations: 1 } },
    ]) {
        expect(brandModel({ ...empty, ...change }, context()).first).toBeNull();
    }
});

test('a viewer of an empty workspace is not asked to add anything', () => {
    const { first } = creatorModel(creatorHome('partner', 'empty', 'viewer'), null, context({ allowed: false }));
    expect(first).toMatchObject({ title: 'Nothing here yet', steps: [] });
});

test('the partners of a Brand say what they did last, also when that was only a sign-in', () => {
    const home = brandHome('normal', 'owner');
    home.partners[3] = { ...home.partners[3]!, paused: true, leads_total: null, leads_30d: null, last_active: null };
    expect(
        brandModel(home, context())
            .relationships.rows.slice(1, 4)
            .map(({ event, when }) => [event, when]),
    ).toEqual([
        ['Updated a lead. 7 leads, 2 in the last 30 days', 'Today'],
        ['Signed in. 3 leads', 'Yesterday'],
        ['Workspace paused', 'Joined Mon 18 May'],
    ]);
});

test('Professional Home has the invoices due this week, and a limit only when it is nearly reached', () => {
    const model = (volume: 'normal' | 'busy', role: 'owner' | 'admin', ended = false) =>
        creatorModel(
            creatorHome('professional', volume, role),
            professionalHub(volume, role, ended ? 'paused' : 'normal'),
            context({ professional: true, owner: role === 'owner', ended }),
        );
    const week = (home: HomeModel) => home.queue.groups.find(({ title }) => title === 'Due this week')?.items;
    expect(week(model('normal', 'owner'))?.map(({ name }) => name)).toEqual(['1 invoice draft']);
    expect(week(model('normal', 'admin')), 'invoices belong to the owner').toBeUndefined();
    expect(model('normal', 'owner').limit).toBeNull();
    expect(model('busy', 'owner').limit?.text).toBe(
        'Your plan is nearly full: 169 of 200 clients and 41 of 50 onboarding requests.',
    );
    expect(model('busy', 'owner', true).limit, 'nothing can be added after the end').toBeNull();
});

test('a Professional reads about clients, never about leads', () => {
    for (const volume of CHOICES.data) {
        const model = creatorModel(
            creatorHome('professional', volume, 'owner'),
            professionalHub(volume, 'owner', 'normal'),
            context({ professional: true }),
        );
        expect(JSON.stringify(model).replace(/"stage":"lead"|"value":"lead"/g, '')).not.toMatch(/\bleads?\b/i);
    }
});

test('the Hub shows money and finance exports only to the owner', () => {
    const hub = (role: 'owner' | 'admin') =>
        creatorModel(
            creatorHome('professional', 'busy', role),
            professionalHub('busy', role, 'normal'),
            context({ professional: true, owner: role === 'owner' }),
        ).hub;
    expect(hub('owner')?.money).toHaveLength(2);
    expect(hub('owner')?.exports).toContain('Invoices');
    expect(hub('admin')?.money).toBeNull();
    expect(hub('admin')?.exports).toEqual(['Clients', 'Contacts', 'Reminders']);
    expect(hub('owner')?.usage.map(({ near }) => near)).toEqual([true, false, true]);
});

test('the invented figures add up', () => {
    for (const volume of CHOICES.data) {
        const { metrics, stages } = creatorHome('partner', volume, 'owner');
        const open = stages.filter(({ value }) => value !== 'lost');
        expect(open.reduce((sum, stage) => sum + stage.count, 0)).toBe(metrics.openLeads);
        for (const { currency, amount_minor } of metrics.openValue) {
            const sum = open
                .flatMap(({ totals }) => totals)
                .filter((total) => total.currency === currency)
                .reduce((total, row) => total + Number(row.amount_minor), 0);
            expect(String(sum)).toBe(amount_minor);
        }
        const brand = brandHome(volume, 'owner');
        expect(brand.stages.reduce((sum, stage) => sum + stage.count, 0)).toBe(brand.metrics.leadsRegistered);
    }
});

test('amounts are exact, and currencies stay apart', () => {
    expect(money({ currency: 'EUR', amount_minor: '145050' })).toBe('€1,450.50');
    expect(money({ currency: 'JPY', amount_minor: '1200' })).toBe('JP¥1,200');
    expect(
        moneyList([
            { currency: 'EUR', amount_minor: '100000' },
            { currency: 'USD', amount_minor: '5000' },
        ]),
    ).toBe('€1,000 and US$50');
});

test('the command menu matches every word, in any order', () => {
    const groups = [
        { label: 'Go to', commands: [{ id: 'leads', label: 'Leads', href: '/leads' }] },
        { label: 'Create', commands: [{ id: 'new', label: 'Add a lead', href: '/leads/new' }] },
    ];
    const ids = (query: string) =>
        filterCommands(groups, query).flatMap(({ commands }) => commands.map(({ id }) => id));
    expect(ids('')).toEqual(['leads', 'new']);
    expect(ids('LEAD add')).toEqual(['new']);
    expect(ids('zebra')).toEqual([]);
});
