import { InfiniteQueryObserver } from '@tanstack/react-query';
import { describe, expect, test } from 'vitest';
import {
    followed,
    newestOf,
    uniqueLeads,
    withLead,
    withNewer,
    type LeadPages,
} from '../src/features/leads/api/known-lead';
import { leadListQuery } from '../src/features/leads/api/queries';
import { leadList, type Lead, type LeadList } from '../src/features/leads/api/schemas';
import { orderOf, orderSearch, toggled, type LeadSearch } from '../src/features/leads/lib/search';
import { shortName } from '../src/features/leads/lib/short-name';
import { wordsFor } from '../src/features/leads/lib/words';
import {
    activityDay,
    failureText,
    firstNewLead,
    firstStage,
    isRefusedCursor,
    summaryOf,
} from '../src/features/leads/list/model';
import { keepOrder, orderAfter, type Order } from '../src/features/leads/list/order';
import { ApiError, type ErrorCode } from '../src/lib/errors/api-error';
import { A, Backend, createBrowser, refusal } from './support/backend';
import { changed, lead, leadId } from './support/lead-lists';
import { recorded } from './support/recorded';

const leads = wordsFor({ experience: 'partner' });
const clients = wordsFor({ experience: 'professional' });
const answer = (name: string) => leadList.parse(recorded(`get-pipeline/${name}`).body);
const counts = (values: Partial<Record<LeadList['counts'][number]['stage'], number>>) =>
    Object.entries(values).map(([stage, count]) => ({ stage, count }) as LeadList['counts'][number]);
const totals = (...amounts: [string, string][]) =>
    amounts.map(([currency, amount_minor]) => ({ currency, amount_minor, count: 1 }));

describe('a list with what is known about a lead', () => {
    const entries = [
        lead(1, { stage: 'pitched', value_minor: '9007199254740993', currency: 'PHP', version: 2 }),
        lead(2, { stage: 'lost', value_minor: '500', currency: 'EUR', version: 2 }),
    ];
    const list = (stage: LeadList['filters']['stage'] = '') => {
        const shown = entries.filter((entry) => stage === '' || entry.stage === stage);
        const page = leadList.parse(
            changed('get-pipeline/first-page', () => ({
                entries: shown,
                counts: counts(stage === '' ? { pitched: 1, lost: 1 } : shown[0] ? { [stage]: 1 } : {}),
                stageCounts: counts({ pitched: 1, lost: 1 }),
                totals: stage === 'lost' || !shown[0] ? [] : totals(['PHP', '9007199254740993']),
                filters: { q: '', stage, due: false },
            })).body,
        );
        return { pages: [page], pageParams: [null] };
    };
    const [first, second] = entries as [Lead, Lead];

    test('has the numbers that fit its rows, to the last digit', () => {
        const page = withLead(list(), { ...first, stage: 'lost' }).pages[0]!;
        expect(page).toMatchObject({ counts: counts({ lost: 2 }), stageCounts: counts({ lost: 2 }), totals: [] });
        const found = withLead(list(), { ...second, stage: 'active', version: 3 }).pages[0]!;
        expect(found.entries.map(({ stage }) => stage)).toEqual(['pitched', 'active']);
        expect(found.totals).toEqual(totals(['EUR', '500'], ['PHP', '9007199254740993']));
        const worth = withLead(list(), { ...first, value_minor: '9007199254740995', version: 3 }).pages[0]!;
        expect(worth.totals).toEqual(totals(['PHP', '9007199254740995']));
    });

    test('loses a lead of another stage, but still counts it at its stage', () => {
        const page = withLead(list('pitched'), { ...first, stage: 'active' }).pages[0]!;
        expect(page).toMatchObject({ entries: [], counts: [], totals: [] });
        expect(page.stageCounts).toEqual(expect.arrayContaining(counts({ lost: 1, active: 1 })));
    });

    test('stays as it is when it knows a newer version, or not the lead', () => {
        const data = list();
        expect(withLead(data, { ...first, stage: 'lost', version: 1 })).toBe(data);
        expect(withLead(data, lead(9, { version: 9 }))).toBe(data);
    });

    test('gives up a lead that another column read later, and changes nothing else', () => {
        const pitched = list('pitched');
        const active = withLead(list('active'), { ...first, stage: 'active', version: 3 }, first);
        const newest = newestOf([pitched, active, undefined]);
        expect(newest.get(first.id)).toMatchObject({ stage: 'active', version: 3 });
        const page = withNewer(pitched, newest).pages[0]!;
        expect(page).toMatchObject({ entries: [], counts: [], totals: [] });
        expect(withNewer(active, newest)).toBe(active);
        // The same version is the same lead.
        expect(withNewer(pitched, newestOf([pitched, list('active')]))).toBe(pitched);
    });

    describe('that it does not show', () => {
        const before = first;
        const after: Lead = { ...first, stage: 'active' };

        test('shows it at the start and counts it when it comes in, and once only', () => {
            const comes = withLead(list('active'), after, before);
            expect(comes.pages[0]).toMatchObject({ entries: [after], counts: counts({ active: 1 }) });
            // Its place there is a guess, and one that was shown before has a real one.
            expect(comes.guessed).toEqual([first.id]);
            expect(withLead(list(), after).guessed).toBeUndefined();
            expect(comes.pages[0]!.totals).toEqual(totals(['PHP', '9007199254740993']));
            const stages = expect.arrayContaining(counts({ lost: 1, active: 1 })) as unknown;
            expect(comes.pages[0]!.stageCounts).toEqual(stages);
            // The answer is known while the move still counts as running.
            const known = withLead(list('active'), { ...after, version: 3 }, before);
            expect(withLead(known, after, before)).toBe(known);
            const gone = withLead(list('lost'), { ...after, version: 3 }, before);
            expect(gone.pages[0]).toMatchObject({ entries: [second], counts: counts({ lost: 1 }) });
            expect(gone.pages[0]!.stageCounts).toEqual(stages);
            expect(withLead(gone, after, before)).toBe(gone);
        });

        test('counts one that is on a later page, and does not show it', () => {
            const data = list();
            const page = data.pages[0]!;
            const loaded = { ...data, pages: [{ ...page, entries: [second], nextCursor: 'more' }] };
            const next = withLead(loaded, after, before).pages[0]!;
            expect(next.entries).toEqual([second]);
            expect(next.counts).toEqual(expect.arrayContaining(counts({ lost: 1, active: 1 })));
        });

        test('leaves it out when the search or the time does not fit', () => {
            const data = list('active');
            const page = data.pages[0]!;
            const listWith = (filters: Partial<LeadList['filters']>) => ({
                ...data,
                pages: [{ ...page, filters: { ...page.filters, ...filters } }],
            });
            for (const filters of [{ q: 'aster' }, { due: true }]) {
                const other = listWith(filters);
                expect(withLead(other, { ...after, next_action_due: null }, before)).toBe(other);
            }
            const due = { ...after, next_action_due: '2020-01-01T00:00:00+00:00' };
            expect(withLead(listWith({ q: 'LEAD 1', due: true }), due, before).pages[0]!.entries).toEqual([due]);
        });
    });
});

describe('the order of the rows', () => {
    const rows = (...numbers: number[]) => numbers.map((number) => ({ id: `${number}` }));
    const ids = (...numbers: number[]) => numbers.map(String);
    const search = {};
    const page = (...numbers: number[]) => ({ entries: rows(...numbers) });
    /** The order after this was drawn. */
    const drawn = (before: Order<object> | null, turn: number, ...pages: { entries: { id: string }[] }[]) =>
        orderAfter(before, { search, turn, pages }, uniqueLeads(pages as Pick<LeadList, 'entries'>[]));
    const start = drawn(null, 0, page(1, 2, 3));
    const shown = (order: Order<object>, ...numbers: number[]) =>
        keepOrder(order.ids, rows(...numbers)).map(({ id }) => Number(id));

    test('stays, and new leads stand where Laravel has them', () => {
        expect(shown(start, 3, 1, 2)).toEqual([1, 2, 3]);
        expect(shown(start, 9, 3, 1, 8, 2, 7)).toEqual([9, 1, 2, 8, 3, 7]);
        expect(shown(start, 3, 9)).toEqual([3, 9]);
        expect(shown(start)).toEqual([]);
    });

    test('has every lead once, whatever comes', () => {
        const all = [1, 2, 3, 4, 5, 6];
        for (let mask = 0; mask < 64; mask += 1) {
            const known = all.filter((_, index) => mask & (1 << index)).reverse();
            expect(shown({ ...start, ids: ids(...known, 9) }, ...all).sort()).toEqual(all);
        }
    });

    test('is kept until it is the turn of Laravel', () => {
        const kept = drawn(start, 0, page(2, 9, 1, 3));
        expect(kept.ids).toEqual(ids(1, 9, 2, 3));
        expect(orderAfter(kept, { search, turn: 0, pages: kept.pages }, [])).toBe(kept);
        expect(drawn(kept, 1, page(2, 9, 1, 3)).ids).toEqual(ids(2, 9, 1, 3));
    });

    test('is kept by a next page, which knows the place of the leads that it brings', () => {
        const kept = { ...start, ids: ids(2, 1, 3) };
        expect(drawn(kept, 0, page(1, 2, 3), page(4)).ids).toEqual(ids(2, 1, 3, 4));
        // One that was shown comes again, because it changed. It stands there, and no other row moves.
        expect(drawn(kept, 0, page(1, 2, 3), page(4, 2, 5)).ids).toEqual(ids(1, 3, 4, 2, 5));
        // Two pages between two drawings.
        expect(drawn(kept, 0, page(1, 2, 3), page(4, 2), page(5)).ids).toEqual(ids(1, 3, 4, 2, 5));
    });

    test('is that of Laravel in another list', () => {
        expect(orderAfter(start, { search: { q: 'a' }, turn: 0, pages: [] }, rows(3, 2)).ids).toEqual(ids(3, 2));
    });

    test('has a place for a lead that left and comes back', () => {
        const left = drawn(start, 0, page(3, 1));
        expect(shown(left, 3, 1)).toEqual([1, 3]);
        expect(shown(left, 2, 3, 1)).toEqual([1, 2, 3]);
    });
});

test('a long name is cut between letters', () => {
    expect(shortName('Aster Coffee')).toBe('Aster Coffee');
    expect(shortName('Aster Coffee', 6)).toBe('Aster…');
    expect(shortName('🌱🌱🌱', 2)).toBe('🌱🌱…');
});

describe('the summary', () => {
    test('names one exact total for each currency and counts lost leads apart', () => {
        expect(summaryOf(answer('success'), {}, leads)).toBe(
            '2 open leads worth ₱25,000 and US$9,999,999,999,999,999.99. 1 lost.',
        );
        expect(summaryOf(answer('first-page'), {}, clients)).toBe('27 open clients.');
    });

    test('says how many match the filters', () => {
        const say = (stages: Parameters<typeof counts>[0], search: LeadSearch) =>
            summaryOf({ counts: counts(stages), totals: totals(['PHP', '100']) }, search, leads);
        expect(summaryOf(answer('filtered'), { q: 'aster' }, leads)).toBe('1 lead matches, worth ₱25,000.');
        expect(say({ lead: 3, lost: 2 }, { q: 'a' })).toBe('5 leads match. 3 of them are open, worth ₱1.');
        expect(say({ lost: 2 }, { stage: 'lost' })).toBe('2 leads match. The value of lost leads is not counted.');
        expect(say({}, { stage: 'pitched' })).toBe('No lead is in this stage.');
        expect(say({}, { stage: 'pitched', due: true })).toBe('No lead matches.');
    });
});

test('a narrow board starts with the first stage that has a lead', () => {
    expect(firstStage(counts({ lost: 2, onboarded: 1, active: 3 }))).toBe('onboarded');
    expect(firstStage([])).toBe('lead');
});

test('a lead that comes twice is shown once, as the later page has it', () => {
    const pages = [
        { entries: [lead(1), lead(2)] },
        { entries: [lead(1, { version: 2, brand_name: 'Renamed' }), lead(3)] },
    ];
    expect(uniqueLeads(pages).map(({ brand_name }) => brand_name)).toEqual(['Lead 2', 'Renamed', 'Lead 3']);
});

test('the first new lead is looked for below the known ones first', () => {
    const shown = [leadId(1), leadId(2)];
    expect(firstNewLead(shown, [lead(9), lead(1), lead(2), lead(3), lead(4)])).toBe(leadId(3));
    expect(firstNewLead(shown, [lead(9), lead(1)])).toBe(leadId(9));
    expect(firstNewLead(shown, [lead(2), lead(1)])).toBeNull();
});

test('the order in the address leaves out what is usual', () => {
    expect(orderOf({})).toEqual({ sort: 'activity', direction: 'desc' });
    expect(orderOf({ sort: 'brand' })).toEqual({ sort: 'brand', direction: 'asc' });
    expect(orderSearch({ sort: 'activity', direction: 'desc' })).toEqual({});
    expect(orderSearch({ sort: 'activity', direction: 'asc' })).toEqual({ direction: 'asc' });
    expect(orderSearch({ sort: 'next_action', direction: 'desc' })).toEqual({
        sort: 'next_action',
        direction: 'desc',
    });
    const byName = toggled(orderOf({}), 'brand');
    expect(byName).toEqual({ sort: 'brand', direction: 'asc' });
    expect(toggled(byName, 'brand')).toEqual({ sort: 'brand', direction: 'desc' });
});

test('the day of the last activity has a year when it is another one', () => {
    const now = new Date(2027, 0, 1, 12);
    const day = (...date: [number, number, number]) => activityDay(new Date(...date), now);
    expect([day(2027, 0, 1), day(2026, 11, 31), day(2026, 11, 30)]).toEqual(['Today', 'Yesterday', '30 December 2026']);
    expect(activityDay(new Date(2026, 0, 9), new Date(2026, 5, 1))).toBe('Fri 9 Jan');
});

const error = (code: ErrorCode, details: { fieldErrors?: Record<string, string[]>; retryAfter?: number } = {}) =>
    new ApiError({ code, status: 400, method: 'GET', requestId: 'server-id', route: '/pipeline', ...details });

test('only a refused cursor starts again from the first page', () => {
    expect(isRefusedCursor(error('not_found'))).toBe(true);
    expect(isRefusedCursor(error('validation_failed', { fieldErrors: { cursor: ['No'] } }))).toBe(true);
    expect(isRefusedCursor(error('validation_failed', { fieldErrors: { q: ['No'] } }))).toBe(false);
    expect(isRefusedCursor(error('server_error'))).toBe(false);
    expect(isRefusedCursor(null)).toBe(false);
});

test('a failure says when to try again', () => {
    expect(failureText(error('rate_limited', { retryAfter: 30 }))).toBe(
        'WeavDash was asked too often. Try again in 30 seconds.',
    );
    expect(failureText(error('rate_limited'))).toBe('Too many attempts. Wait a moment and try again.');
    expect(failureText(error('server_error'))).toBe('Something went wrong. Please try again.');
});

test('the cache itself notes whose turn the order is, also when nothing is drawn', async () => {
    const backend = new Backend();
    let works = true;
    backend.on('GET /pipeline', (request) => {
        const isFirst = !new URL(request.url).searchParams.has('cursor');
        if (!works) return refusal('rate_limited', 429);
        const first = changed('get-pipeline/first-page', () => ({ nextCursor: 'opaque.cursor-1' }), A);
        return backend.inWorkspace(request, isFirst ? first.body : recorded('get-pipeline/last-page', A).body);
    });
    const tab = createBrowser(backend).openTab();
    await tab.session.start(A);
    const query = leadListQuery(tab.api, tab.open().scope, {});
    const list = new InfiniteQueryObserver(tab.queryClient, { ...query, retry: false });
    const leave = list.subscribe(() => {});
    const now = () => tab.queryClient.getQueryData<LeadPages>(query.queryKey);
    /** As `useWrite` does it. */
    const change = () => {
        tab.queryClient.setQueryData(query.queryKey, (data) => data && followed(data));
        return tab.queryClient.invalidateQueries({ queryKey: query.queryKey });
    };
    await list.refetch();
    const start = now()!.turn!;

    await change();
    expect(now()).toMatchObject({ turn: start, follows: false });
    // Two changes with one read.
    void change();
    await change();
    expect(now()).toMatchObject({ turn: start, follows: false });
    // A change while the list is read for another reason, which is given up.
    void list.refetch();
    await change();
    expect(now()).toMatchObject({ turn: start, follows: false });
    // The read after a change fails and is repeated.
    works = false;
    await change();
    expect(now()).toMatchObject({ turn: start, follows: true });
    works = true;
    await list.refetch();
    expect(now()).toMatchObject({ turn: start, follows: false });
    await list.fetchNextPage();
    expect(now()!.pages).toHaveLength(2);
    expect(now()).toMatchObject({ turn: start, follows: false });

    // Another reason: the turn of Laravel, also when the answer is the same.
    await list.refetch();
    expect(now()).toMatchObject({ turn: start + 1, follows: false });
    leave();
    // A list that is not on the screen is read when it is shown again.
    await change();
    expect(now()).toMatchObject({ turn: start + 1, follows: true });
    await tab.queryClient.fetchInfiniteQuery({ ...query, pages: 2 });
    expect(now()).toMatchObject({ turn: start + 1, follows: false });
    tab.close();
});

test('the pages of a list follow the cursor of Laravel, with the filters of the address', async () => {
    const backend = new Backend();
    const first = changed('get-pipeline/first-page', () => ({ nextCursor: 'opaque.cursor-1' }), A);
    backend.on('GET /pipeline', (request) => {
        const isFirst = !new URL(request.url).searchParams.has('cursor');
        return backend.inWorkspace(request, isFirst ? first.body : recorded('get-pipeline/last-page', A).body);
    });
    const tab = createBrowser(backend).openTab();
    await tab.session.start(A);
    const search: LeadSearch = { q: 'a&b', due: true, sort: 'brand' };
    const query = leadListQuery(tab.api, tab.open().scope, search);
    await tab.queryClient.fetchInfiniteQuery({ ...query, pages: 2 });

    const sent = backend.sent('GET /pipeline').map(({ url }) => Object.fromEntries(new URL(url).searchParams));
    const filters = { q: 'a&b', due: '1', sort: 'brand' };
    expect(sent).toEqual([filters, { ...filters, cursor: 'opaque.cursor-1' }]);
    expect(query.queryKey.slice(0, 4)).toEqual(['ws', A, 'leads', 'list']);
    tab.close();
});
