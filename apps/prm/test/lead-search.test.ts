import { expect, test } from 'vitest';
import { leadSearch } from '../src/features/leads';

test('keeps what Laravel accepts', () => {
    const search = { q: 'aster', stage: 'pitched', due: true, sort: 'brand', direction: 'desc' };
    expect(leadSearch.parse(search)).toEqual(search);
    expect(leadSearch.parse({ q: 2026 })).toEqual({ q: '2026' });
    expect(leadSearch.parse({ q: '  aster ' })).toEqual({ q: 'aster' });
});

test('drops what Laravel would refuse, one value at a time', () => {
    const wrong = { q: 'x'.repeat(161), stage: 'unknown', due: 'maybe', sort: 'value', direction: 'up', other: 1 };
    expect(JSON.stringify(leadSearch.parse(wrong))).toBe('{}');
    expect(leadSearch.parse({ ...wrong, stage: 'lost' })).toEqual({ stage: 'lost' });
    expect(JSON.stringify(leadSearch.parse({ q: ' ', due: false }))).toBe('{}');
});
