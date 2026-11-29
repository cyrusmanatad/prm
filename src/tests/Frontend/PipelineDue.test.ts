import { describe, expect, it } from 'vitest';
import { describeDue } from '../../resources/js/features/pipeline/leadFields';

describe('next action wording (UXR-14)', () => {
    const now = new Date(2026, 10, 27, 15, 0);
    it('names the day, time and distance in the product date style', () => {
        expect(describeDue('2026-12-01T09:00', now)).toBe('Tue 1 Dec, 9:00 AM · in 4 days');
        expect(describeDue('2026-11-28T09:00', now)).toBe('Sat 28 Nov, 9:00 AM · tomorrow');
        expect(describeDue('2026-11-27T17:30', now)).toBe('Fri 27 Nov, 5:30 PM · today');
        expect(describeDue('2026-11-25T09:00', now)).toBe('Wed 25 Nov, 9:00 AM · 2 days ago');
    });
    it('adds the year outside the current one and ignores empty or invalid values', () => {
        expect(describeDue('2027-02-03T09:00', now)).toBe('Wed 3 Feb 2027, 9:00 AM · in 68 days');
        expect(describeDue('', now)).toBe('');
        expect(describeDue('not a date', now)).toBe('');
    });
});
