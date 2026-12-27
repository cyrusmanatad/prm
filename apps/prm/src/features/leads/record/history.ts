import { stages } from '@weavdash/ui/stage';
import { count, dayAndTime, dayName } from '../../../lib/format';
import { leadStage, type LeadDetail, type LeadStage } from '../api/schemas.ts';

export const stageName = (value: string) => stages.find((stage) => stage.value === value)?.label ?? value;

type Kind = LeadDetail['activities'][number]['kind'];
/** What a person logs. Everything else is recorded by WeavDash. */
const CONVERSATIONS: Partial<Record<Kind, string>> = {
    note: 'Note',
    call: 'Call',
    email: 'Email',
    chat: 'Chat',
    reply: 'Reply received',
};

export interface HistoryEntry {
    id: string;
    at: Date;
    /** A conversation has a text of its own. A change is one line. */
    group: 'conversation' | 'change';
    kind: Kind | 'onboarding' | 'shared';
    title: string;
    text?: string;
    /** The stage that a move led to. */
    stage?: LeadStage;
}
export interface HistoryDay {
    day: string;
    entries: HistoryEntry[];
    /** How long nothing was logged before this day, when that was long. */
    silence?: string;
}
export type Show = 'all' | HistoryEntry['group'];

/** One line for a change. Laravel stores fixed sentences for a move and for a new date. */
function changeTitle(kind: Kind, body: string, now: Date): Pick<HistoryEntry, 'title' | 'stage'> {
    const [, from, to] = /^Stage changed from (\S+) to (\S+)\.$/.exec(body) ?? [];
    if (from && to) {
        const stage = leadStage.safeParse(to).data;
        return { title: `Moved from ${stageName(from)} to ${stageName(to)}`, ...(stage && { stage }) };
    }
    const moved = new Date(/^Next action moved to (.+)\.$/.exec(body)?.[1] ?? NaN);
    if (!Number.isNaN(moved.getTime())) return { title: `Next action moved to ${dayAndTime(moved, now)}` };
    return { title: kind === 'created' ? 'Added' : kind === 'updated' ? 'Details updated' : body };
}

/** GET /pipeline/{entry} sends no more activities than this. */
const LIMIT = 50;

/**
 * Everything that happened, newest first: the activities, the start of the onboarding and the Brands it is shared with.
 * `complete` is false if there can be older entries than the server sent.
 */
export function historyOf(lead: LeadDetail, now: Date): { complete: boolean; entries: HistoryEntry[] } {
    const complete = lead.activities.length < LIMIT;
    const activities = lead.activities.map(({ id, kind, body, occurred_at }): HistoryEntry => {
        const talk = CONVERSATIONS[kind];
        const at = new Date(occurred_at);
        if (talk) return { id, at, kind, group: 'conversation', title: talk, text: body };
        return { id, at, kind, group: 'change', ...changeTitle(kind, body, now) };
    });
    const change = (id: string, date: string, kind: HistoryEntry['kind'], title: string): HistoryEntry => ({
        id,
        at: new Date(date),
        group: 'change',
        kind,
        title,
    });
    const { onboarding, sharing } = lead;
    const others = [
        ...(onboarding ? [change(onboarding.id, onboarding.created_at, 'onboarding', 'Onboarding started')] : []),
        ...sharing.map(({ brand_name, registered_at }, index) =>
            change(`shared-${index}`, registered_at, 'shared', `Shared with ${brand_name}`),
        ),
    ];
    // Below the last activity that was sent, something can be missing in between.
    const oldest = activities.at(-1)?.at;
    const known = complete || !oldest ? others : others.filter(({ at }) => at >= oldest);
    // The sort is stable, so activities of the same moment stay in the order of the server.
    return { complete, entries: [...activities, ...known].sort((a, b) => b.at.getTime() - a.at.getTime()) };
}

const DAY = 86_400_000;
const LONG_SILENCE = 21;
const silenceOf = (days: number) =>
    `${days < 60 ? count(Math.round(days / 7), 'week') : count(Math.round(days / 30), 'month')} without an entry`;

/** Entries by day. The long pauses between them are only true if `isAll` entries are there, not for a part of them. */
export function daysOf(entries: HistoryEntry[], now: Date, isAll: boolean): HistoryDay[] {
    const days: HistoryDay[] = [];
    let later: Date | undefined;
    for (const entry of entries) {
        const name = dayName(entry.at, now);
        const day = entry.at.getFullYear() === now.getFullYear() ? name : `${name} ${entry.at.getFullYear()}`;
        const last = days.at(-1);
        if (last?.day === day) {
            last.entries.push(entry);
        } else {
            const quiet = isAll && later ? Math.floor((later.getTime() - entry.at.getTime()) / DAY) : 0;
            days.push({ day, entries: [entry], ...(quiet >= LONG_SILENCE && { silence: silenceOf(quiet) }) });
        }
        later = entry.at;
    }
    return days;
}
