import { expect, test } from 'vitest';
import { leadSearch } from '../src/features/leads';
import { queryOf, viewOf } from '../src/features/leads/lib/search';

test('keeps what Laravel accepts', () => {
    const search = { view: 'table', q: 'aster', stage: 'pitched', due: true, sort: 'brand', direction: 'desc' };
    expect(leadSearch.parse(search)).toEqual(search);
    expect(leadSearch.parse({ q: 2026 })).toEqual({ q: '2026' });
    expect(leadSearch.parse({ q: '  aster ' })).toEqual({ q: 'aster' });
});

test('drops what Laravel would refuse, one value at a time', () => {
    const wrong = {
        view: 'list',
        q: 'x'.repeat(161),
        stage: 'unknown',
        due: 'maybe',
        sort: 'value',
        direction: 'up',
        other: 1,
    };
    expect(JSON.stringify(leadSearch.parse(wrong))).toBe('{}');
    expect(leadSearch.parse({ ...wrong, stage: 'lost' })).toEqual({ stage: 'lost' });
    expect(JSON.stringify(leadSearch.parse({ q: ' ', due: false }))).toBe('{}');
});

test('opens on the board, which has no order and never tells Laravel of the view', () => {
    const search = leadSearch.parse({ q: 'aster', due: true, sort: 'brand', direction: 'desc' });
    expect(viewOf(search)).toBe('board');
    expect(queryOf(search)).toEqual({ q: 'aster', due: true });
    expect(queryOf({ ...search, view: 'table' })).toEqual(search);
});
