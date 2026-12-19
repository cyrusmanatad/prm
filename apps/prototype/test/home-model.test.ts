import { expect, test } from 'vitest';
import { CHOICES } from '../src/app/view';
import { filterCommands } from '../src/layouts/command-menu';
import { brandHome } from '../src/mock/brand';
import { creatorHome, professionalHub } from '../src/mock/creator';
import { clock } from '../src/mock/workspaces';
import { money, moneyList } from '../src/screens/home/format';
import { brandModel, creatorModel, type Context, type HomeModel } from '../src/screens/home/model';

const context = (change: Partial<Context> = {}): Context => ({
    now: clock,
    canWrite: true,
    owner: true,
    professional: false,
    removed: new Set(),
    href: (page) => `/partner/${page}`,
    ...change,
});
const names = (model: HomeModel) =>
    model.queue.groups.map(({ title, items }) => [title, ...items.map(({ name }) => name)]);

test('a lead with a reminder and a due action is one row, at its oldest date, and late comes first', () => {
    const model = creatorModel(creatorHome('partner', 'normal', 'owner'), null, context());
    expect(names(model)).toEqual([
        ['Late', 'Fernhollow', 'Marrowby Tea'],
        ['Next 24 hours', 'Pellwick Paper', 'Renew the equipment insurance'],
        ['Waiting for your answer', 'Harbourlane Coffee', '2 follow-up drafts'],
    ]);
    expect(model.headline).toBe('Six things need you');
    expect(model.queue.groups[0]?.items[0]?.when).toBe('2 days late');
});

test('a finished reminder leaves the next action of its lead in the queue', () => {
    const home = creatorHome('partner', 'normal', 'owner');
    const model = creatorModel(home, null, context({ removed: new Set(['r1']) }));
    expect(model.queue.groups[0]?.items[0]).toMatchObject({ name: 'Fernhollow', detail: 'The next action is due' });
    const rest = [...home.tasks.reminders, ...home.tasks.dueLeads].map(({ id }) => id);
    const done = creatorModel({ ...home, tasks: { ...home.tasks, onboarding: [], approvals: 0 } }, null, {
        ...context(),
        removed: new Set(rest),
    });
    expect(done.headline).toBe('Nothing is waiting for you');
    expect(done.first).toBeNull();
});

test('the headline of a busy workspace counts what is not shown, and links lead to it', () => {
    const { headline, queue } = creatorModel(creatorHome('partner', 'busy', 'owner'), null, context());
    const rows = queue.groups.flatMap(({ items }) => items).length;
    expect(queue.more.map(({ text }) => text)).toEqual([
        '8 more reminders are due',
        '6 more leads have a next action due',
    ]);
    expect(headline).toBe(`${rows + 14} things need you`);
});

test('someone who may not write gets no action, only a way to open', () => {
    const creator = creatorModel(creatorHome('partner', 'normal', 'viewer'), null, context({ canWrite: false }));
    const brand = brandModel(brandHome('normal', 'member'), context({ canWrite: false }));
    for (const { queue } of [creator, brand]) {
        for (const item of queue.groups.flatMap(({ items }) => items)) {
            expect(item).toMatchObject({ step: 'Open', movable: false });
            expect(item.reminder).toBeUndefined();
        }
    }
    expect(creator.headline).toBe('Five things are waiting');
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
    expect(hub('admin')?.exports).toEqual(['Leads', 'Contacts', 'Reminders']);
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
