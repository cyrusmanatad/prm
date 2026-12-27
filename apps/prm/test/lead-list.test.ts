import { describe, expect, test } from 'vitest';
import { uniqueLeads, withLead } from '../src/features/leads/api/known-lead';
import { leadListQuery } from '../src/features/leads/api/queries';
import { leadList, type Lead, type LeadList } from '../src/features/leads/api/schemas';
import { orderOf, orderSearch, toggled, type LeadSearch } from '../src/features/leads/lib/search';
import { wordsFor } from '../src/features/leads/lib/words';
import { activityDay, failureText, firstNewLead, isRefusedCursor, summaryOf } from '../src/features/leads/list/model';
import { ApiError, type ErrorCode } from '../src/lib/errors/api-error';
import { A, Backend, createBrowser } from './support/backend';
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
                counts: counts(stage === '' ? { pitched: 1, lost: 1 } : { [stage]: 1 }),
                stageCounts: counts({ pitched: 1, lost: 1 }),
                totals: stage === 'lost' ? [] : totals(['PHP', '9007199254740993']),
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
