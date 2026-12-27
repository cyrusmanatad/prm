import { expect, test } from 'vitest';
import { dueText, money } from '../src/lib/format';

test.each([
    ['PHP', '2500000', '₱25,000'],
    ['PHP', '2500050', '₱25,000.50'],
    ['PHP', '5', '₱0.05'],
    ['PHP', '0', '₱0'],
    ['JPY', '1234', 'JP¥1,234'],
    ['USD', '999999999999999999', 'US$9,999,999,999,999,999.99'],
])('money in %s: %s is %s', (currency, amount_minor, text) => {
    expect(money({ currency, amount_minor })).toBe(text);
});

test('when something is due', () => {
    const now = new Date(2026, 11, 27, 12, 0);
    const at = (day: number, hour: number) => dueText(new Date(2026, 11, day, hour), now);
    expect([at(28, 9), at(27, 9), at(25, 9)]).toEqual(['Tomorrow 09:00', 'Since 09:00', '2 days late']);
});
