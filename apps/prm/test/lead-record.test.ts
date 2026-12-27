import { expect, test } from 'vitest';
import { leadRecord, type LeadDetail } from '../src/features/leads/api/schemas';
import { daysOf, historyOf } from '../src/features/leads/record/history';
import { recorded } from './support/recorded';

const { entry: lead } = leadRecord.parse(recorded('get-pipeline-entry/success').body);
const now = new Date(2026, 1, 1, 12);
const activity = (kind: LeadDetail['activities'][number]['kind'], body: string, at: Date) => ({
    id: `${kind}-${at.getTime()}`,
    kind,
    body,
    occurred_at: at.toISOString(),
});
const titles = (activities: LeadDetail['activities']) =>
    historyOf({ ...lead, activities, onboarding: null, sharing: [] }, now).entries.map(({ title }) => title);

test('joins the activities with onboarding and sharing, newest first', () => {
    const { entries, complete } = historyOf(lead, now);
    expect(complete).toBe(true);
    expect(entries.map(({ title, text }) => text ?? title)).toEqual([
        'Onboarding started',
        'Asked for rates.',
        'Added',
        'Shared with Sample Brand',
    ]);
});

test('puts the sentences of Laravel in plain words', () => {
    const at = new Date(2026, 0, 31, 10);
    expect(
        titles([
            activity('stage', 'Stage changed from pitched to repeat-client.', at),
            activity('snoozed', `Next action moved to ${new Date(2026, 1, 3, 9).toISOString()}.`, at),
            activity('snoozed', 'Another sentence.', at),
            activity('updated', 'Lead details updated.', at),
        ]),
    ).toEqual([
        'Moved from Pitched to Repeat Client',
        'Next action moved to Tue 3 Feb, 09:00',
        'Another sentence.',
        'Details updated',
    ]);
});

test('a full answer can miss older entries, so nothing older is mixed in', () => {
    const activities = Array.from({ length: 50 }, (_, index) =>
        activity('note', `Note ${index}`, new Date(2026, 0, 31, 12, 59 - index)),
    );
    const { entries, complete } = historyOf({ ...lead, activities }, now);
    expect(complete).toBe(false);
    expect(entries).toHaveLength(50);
});

test('groups by day and names a long silence, but not between chosen entries', () => {
    const { entries } = historyOf(
        {
            ...lead,
            onboarding: null,
            sharing: [],
            activities: [
                activity('note', 'c', new Date(2026, 1, 1, 9)),
                activity('note', 'b', new Date(2026, 1, 1, 8)),
                activity('note', 'a', new Date(2025, 11, 1, 8)),
            ],
        },
        now,
    );
    const days = daysOf(entries, now, true);
    expect(days.map(({ day, entries: rows, silence }) => [day, rows.length, silence])).toEqual([
        ['Today', 2, undefined],
        ['Mon 1 Dec 2025', 1, '2 months without an entry'],
    ]);
    expect(daysOf(entries, now, false).some(({ silence }) => silence)).toBe(false);
});
