import { expect, test } from 'vitest';
import { isView } from '../src/app/view';
import { foundRecords } from '../src/layouts/command-menu';
import { creatorHome } from '../src/mock/creator';
import { startRecords } from '../src/mock/leads';
import { registrationsOf } from '../src/mock/registrations';
import { createStore } from '../src/mock/store';
import { clock } from '../src/mock/workspaces';
import {
    aheadOf,
    checkForm,
    daysOf,
    emptyForm,
    formOf,
    fromMinor,
    historyOf,
    inDays,
    inputOf,
    isDue,
    listLeads,
    listRegistrations,
    listSearch,
    mergeForm,
    parseFilters,
    sameName,
    summaryOf,
    toMinor,
    totalsOf,
    withNext,
} from '../src/screens/leads/model';
import { eventText } from '../src/screens/shared/events';
import { dueText } from '../src/screens/shared/format';
import { wordsFor } from '../src/screens/shared/words';

const words = wordsFor(false);
const filters = (search: Record<string, unknown> = {}, brand = false) => parseFilters(search, brand);
const normal = () => startRecords('partner', 'normal');
const store = (options = {}) => createStore(normal(), { delay: 0, ...options });
const find = (from: ReturnType<typeof store>, id: string) => from.get().leads.find((lead) => lead.id === id)!;

test('the address of a list keeps what it understands and drops the rest', () => {
    expect(listSearch({ view: 'table', q: 12, stage: 'pitched', due: 1, sort: 'az', role: 'owner', x: 'y' })).toEqual({
        view: 'table',
        q: '12',
        stage: 'pitched',
        due: 1,
        sort: 'az',
    });
    expect(listSearch({ view: 'cards', q: ' ', stage: 'won', due: 'yes', sort: 'newest', partner: {} })).toEqual({});
    expect(filters().view).toBe('board');
    expect(filters({}, true).view).toBe('table');
    expect(filters({ sort: 'az', partner: 'p1' }).partner, 'a creator has no such filter').toBe('');
});

test('a list to return to must show the same view, whatever the next save would do', () => {
    expect(isView('/partner/leads?stage=pitched&save=fails', '/partner/leads', {})).toBe(true);
    expect(isView('/partner/leads?role=viewer', '/partner/leads', {})).toBe(false);
    expect(isView('/partner/leads/fernhollow', '/partner/leads', {})).toBe(false);
});

test('the counts of the stages ignore the stage filter, and totals leave out lost leads', () => {
    const { leads } = normal();
    const all = listLeads(leads, filters(), clock);
    const pitched = listLeads(leads, filters({ stage: 'pitched' }), clock);
    expect(pitched.rows.map(({ stage }) => stage)).toEqual(['pitched', 'pitched', 'pitched']);
    expect(pitched.stageCounts).toEqual(all.stageCounts);
    expect(all.totals).toEqual([
        { currency: 'EUR', amount_minor: '1248000' },
        { currency: 'USD', amount_minor: '230000' },
    ]);
    expect(listLeads(leads, filters({ stage: 'lost' }), clock).totals).toEqual([]);
});

test('search looks at names only, and due means now or earlier', () => {
    const { leads } = normal();
    expect(listLeads(leads, filters({ q: ' TEA ' }), clock).rows.map(({ id }) => id)).toEqual(['marrowby-tea']);
    expect(listLeads(leads, filters({ q: 'Vintner' }), clock).total).toBe(0);
    expect(
        listLeads(leads, filters({ due: 1 }), clock)
            .rows.map(({ id }) => id)
            .sort(),
    ).toEqual(['fernhollow', 'marrowby-tea']);
    expect(isDue({ next_action_due: '2026-12-17T09:20:00' }, clock)).toBe(true);
    expect(isDue({ next_action_due: '2026-12-17T09:21:00' }, clock)).toBe(false);
    expect(dueText(new Date('2026-12-17T09:00:00'), clock)).toBe('Since 09:00');
});

test('currencies are added exactly and never together', () => {
    const rows = [
        { currency: 'USD', value_minor: '900719925474099301' },
        { currency: 'USD', value_minor: '2' },
        { currency: 'EUR', value_minor: '5' },
        { currency: 'GBP', value_minor: '0' },
    ];
    expect(totalsOf(rows)).toEqual([
        { currency: 'EUR', amount_minor: '5' },
        { currency: 'USD', amount_minor: '900719925474099303' },
    ]);
});

test('the summary says what is open, what matches and what has no total', () => {
    const { leads } = normal();
    const say = (search: Record<string, unknown>) =>
        summaryOf(listLeads(leads, filters(search), clock), filters(search), words);
    expect(say({})).toBe('14 open leads worth €12,480 and US$2,300. 2 lost.');
    expect(say({ stage: 'pitched' })).toBe('3 leads match, worth €2,140 and US$900.');
    expect(say({ stage: 'lost' })).toBe('2 leads match. The value of lost leads is not counted.');
    expect(say({ q: 'tallow' })).toBe('1 lead matches. The value of lost leads is not counted.');
    expect(say({ q: 'zebra' })).toBe('No lead matches.');
});

test('a Brand filters by partner, campaign and month, and orders by name or date', () => {
    const list = (search: Record<string, unknown>) =>
        listRegistrations(registrationsOf('normal'), filters(search, true), clock);
    expect(list({}).rows[0]?.display_name).toBe('Gullwick Guesthouse');
    expect(list({ sort: 'oldest' }).rows[0]?.display_name).toBe('Cobbleyard Wine Bar');
    expect(list({ sort: 'az' }).rows[0]?.display_name).toBe('Amberhythe Rooms');
    expect(list({ partner: 'tomas-rell' }).total).toBe(7);
    expect(list({ campaign: 'winter-tables' }).total).toBe(2);
    expect(list({ recent: 1 }).total).toBe(5);
});

test('a move adds one entry and one version, and Home follows', async () => {
    const desk = store();
    const before = find(desk, 'fernhollow');
    expect(await desk.move('fernhollow', before.version, 'negotiating')).toEqual({ ok: true, value: undefined });
    const after = find(desk, 'fernhollow');
    expect(after).toMatchObject({ stage: 'negotiating', version: before.version + 1 });
    expect(eventText(after.activities[0]!)).toBe('Moved from Pitched to Negotiating');
    const home = creatorHome('partner', 'normal', 'owner', desk.get());
    expect(home.stages.find(({ value }) => value === 'negotiating')?.count).toBe(4);
    expect(home.recent[0]?.id).toBe('fernhollow');
});

test('a write with an old version is refused and changes nothing', async () => {
    const desk = store();
    const { version } = find(desk, 'fernhollow');
    await desk.move('fernhollow', version, 'lost');
    expect(await desk.log('fernhollow', version, 'note', 'Late')).toEqual({ ok: false, problem: 'conflict' });
    expect(find(desk, 'fernhollow').activities[0]?.kind).toBe('stage');
});

test('trouble happens once: a failure saves nothing, a conflict leaves the change of someone else', async () => {
    const desk = store();
    const { version, stage } = find(desk, 'fernhollow');
    let used = 0;
    desk.arm('fails', () => (used += 1));
    expect(await desk.move('fernhollow', version, 'active')).toEqual({ ok: false, problem: 'failed' });
    expect(find(desk, 'fernhollow')).toMatchObject({ version, stage });
    desk.arm('conflict', () => (used += 1));
    expect(await desk.move('fernhollow', version, 'negotiating')).toEqual({ ok: false, problem: 'conflict' });
    expect(find(desk, 'fernhollow').stage, 'not the stage that was asked for').toBe('onboarded');
    expect((await desk.move('fernhollow', version + 1, 'negotiating')).ok).toBe(true);
    expect(used).toBe(2);
});

test('a reply clears the next action, and a lead with onboarding history is kept', async () => {
    const desk = store();
    await desk.log('fernhollow', find(desk, 'fernhollow').version, 'reply', 'Yes');
    expect(find(desk, 'fernhollow').next_action_due).toBeNull();
    const refused = await desk.remove('harbourlane-coffee', find(desk, 'harbourlane-coffee').version);
    expect(refused).toMatchObject({ ok: false, problem: 'refused' });
    await desk.remove('fernhollow', find(desk, 'fernhollow').version);
    expect(desk.get().leads).toHaveLength(15);
    expect(desk.get().reminders.filter(({ pipeline_entry_id }) => pipeline_entry_id === 'fernhollow')).toEqual([]);
});

test('reminders are set, finished, opened again and moved', async () => {
    const desk = store();
    const added = await desk.addReminder('fernhollow', 'Call Ada', inDays(clock, 3));
    const id = added.ok ? added.value : '';
    const row = () => desk.get().reminders.find((item) => item.id === id)!;
    expect(row().due_at).toBe('2026-12-20T09:00:00');
    await desk.finishReminder(id, 1);
    expect(row().completed_at).not.toBeNull();
    expect((await desk.reopenReminder(id, 1)).ok, 'the version has moved on').toBe(false);
    await desk.reopenReminder(id, 2);
    await desk.snoozeReminder(id, 3, inDays(clock, 7));
    expect(row()).toMatchObject({ completed_at: null, due_at: '2026-12-24T09:00:00', version: 4 });
});

test('a new lead needs a name, comes first, and a full plan refuses it', async () => {
    const form = { ...emptyForm('EUR'), brand_name: '  Nettlebank Tiles ', amount: '1,250.5' };
    expect(checkForm(form, words)).toEqual({});
    const desk = store();
    const added = await desk.create(inputOf(form), 'brindlecote');
    expect(added.ok).toBe(true);
    expect(desk.get().leads[0]).toMatchObject({
        brand_name: 'Nettlebank Tiles',
        stage: 'lead',
        value_minor: '125050',
        contact_name: null,
        sharing: [{ brand_name: 'Brindlecote Ceramics' }],
    });
    const full = store({ isFull: () => true });
    expect(await full.create(inputOf(form), null)).toMatchObject({ ok: false, problem: 'refused' });
    expect(full.get().leads).toHaveLength(16);
    expect(sameName(desk.get().leads, ' nettlebank TILES')).toBeDefined();
});

test('the form names what is wrong and how to mend it', () => {
    const form = { ...emptyForm('JPY'), amount: '12.5', contact_email: 'ada@' };
    expect(checkForm(form, words)).toEqual({
        brand_name: 'Enter the name of the brand.',
        amount: 'Enter a whole amount. JPY has no decimals.',
        contact_email: 'Add an ending, such as name@brand.com.',
    });
    expect(toMinor('1200', 'JPY')).toBe('1200');
    expect(toMinor('-5', 'EUR')).toBeNull();
    expect(toMinor('1,20', 'EUR'), 'a comma is not a decimal point').toBeNull();
    expect(fromMinor('5', 'EUR')).toBe('0.05');
    expect(fromMinor('145000', 'EUR')).toBe('1450');
});

test('after a conflict untouched fields take the latest value and typed ones stay', () => {
    const base = formOf(normal().leads.find(({ id }) => id === 'fernhollow')!);
    const { form, clashes } = mergeForm(
        base,
        { ...base, notes: 'Mine', amount: '900' },
        { ...base, amount: '1060', contact_name: 'Ada V.' },
    );
    expect(form).toMatchObject({ notes: 'Mine', amount: '900', contact_name: 'Ada V.' });
    expect(clashes).toEqual({ amount: '1060' });
});

test('the thread joins what several records say, newest first, and says where it ends', () => {
    const { leads, reminders } = normal();
    const history = (id: string) => {
        const lead = leads.find((row) => row.id === id)!;
        return historyOf(
            lead,
            reminders.filter(({ pipeline_entry_id }) => pipeline_entry_id === id),
            clock,
            (page) => `/${page}`,
        );
    };
    const { entries, complete } = history('pellwick-paper');
    expect(complete).toBe(true);
    expect(entries.map(({ at }) => at.getTime())).toEqual(entries.map(({ at }) => at.getTime()).sort((a, b) => b - a));
    expect(entries.map(({ kind }) => kind)).toEqual(expect.arrayContaining(['shared', 'reminder', 'stage', 'reply']));
    expect(daysOf(entries, clock).filter(({ silence }) => silence)).toHaveLength(1);

    const long = history('quillon-outdoor');
    expect(long.complete).toBe(false);
    expect(long.entries, 'nothing from before the oldest entry that was sent').toHaveLength(50);
});

test('what comes next is in order, with the late ones first', () => {
    const { leads, reminders } = normal();
    const lead = leads.find(({ id }) => id === 'fernhollow')!;
    const own = reminders.filter(({ pipeline_entry_id }) => pipeline_entry_id === 'fernhollow');
    expect(aheadOf(lead, own, clock).map(({ title, when, late }) => [title, when, late])).toEqual([
        ['Next action', '2 days late', true],
        ['Send the revised rate card', '1 day late', true],
    ]);
});

test('every invented lead has its own address, and no reminder points to nothing', () => {
    for (const volume of ['normal', 'busy'] as const) {
        for (const kind of ['partner', 'professional'] as const) {
            const { leads, reminders } = startRecords(kind, volume);
            const ids = new Set(leads.map(({ id }) => id));
            expect(ids.size).toBe(leads.length);
            for (const { pipeline_entry_id } of reminders) {
                if (pipeline_entry_id) expect(ids).toContain(pipeline_entry_id);
            }
        }
        const registered = registrationsOf(volume);
        expect(new Set(registered.map(({ id }) => id)).size).toBe(registered.length);
    }
});

test('the command menu finds records from two letters on, six at most', () => {
    const rows = Array.from({ length: 9 }, (_, index) => ({ id: `${index}`, label: `Tea ${index}`, href: '/' }));
    const find = { label: 'Leads', search: () => rows };
    expect(foundRecords(find, 't')).toEqual([]);
    expect(foundRecords(undefined, 'tea')).toEqual([]);
    const [group] = foundRecords(find, 'tea');
    expect(group?.label).toBe('Leads, 6 of 9');
    expect(group?.commands).toHaveLength(6);
});

test('a pause is only told when every entry is there', () => {
    const lead = startRecords('partner', 'normal').leads.find(({ id }) => id === 'quillon-outdoor')!;
    const { entries } = historyOf(lead, [], clock, (page) => page);
    expect(daysOf(entries, clock).some(({ silence }) => silence)).toBe(true);
    const changes = entries.filter(({ group }) => group === 'change');
    expect(daysOf(changes, clock, false).some(({ silence }) => silence)).toBe(false);
});

test('snoozing refuses a date that has passed, and a full update takes it', async () => {
    const desk = store();
    const past = inDays(clock, -3);
    const lead = find(desk, 'fernhollow');
    expect(await desk.snooze(lead.id, lead.version, past)).toMatchObject({ ok: false, problem: 'refused' });
    const [reminder] = desk.get().reminders;
    expect(await desk.snoozeReminder(reminder!.id, reminder!.version, past)).toMatchObject({ problem: 'refused' });
    expect(find(desk, 'fernhollow').version).toBe(lead.version);
    expect((await desk.update(lead.id, lead.version, withNext(lead, past))).ok).toBe(true);
    expect(new Date(find(desk, 'fernhollow').next_action_due!)).toEqual(past);
});

test('an empty stage is not a search without a result', () => {
    const leads = normal().leads.filter(({ stage }) => stage !== 'onboarded');
    const say = (search: Record<string, unknown>) =>
        summaryOf(listLeads(leads, filters(search), clock), filters(search), words);
    expect(say({ stage: 'onboarded' })).toBe('No lead is in this stage.');
    expect(say({ stage: 'onboarded', q: 'zebra' })).toBe('No lead matches.');
});
