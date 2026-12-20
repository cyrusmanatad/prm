import { stages, type StageValue } from '@weavdash/ui/stage';
import { eventText, isConversation, isStage, stageChange } from '../shared/events';
import { count, dayName, dueText, moneyList, type Money } from '../shared/format';
import type { Words } from '../shared/words';
import {
    HISTORY_LIMIT,
    type Lead,
    type LeadDetail,
    type LeadInput,
    type Listing,
    type OnboardingStatus,
    type Registration,
    type Reminder,
} from './types';

/** What the address of a list can hold. An empty text means "not set". */
export interface Filters {
    view: 'board' | 'table';
    q: string;
    stage: StageValue | '';
    /** Only leads whose next action is due. */
    due: boolean;
    /** Only for a Brand: the partner, the campaign, the last 30 days and the order. */
    partner: string;
    campaign: string;
    recent: boolean;
    sort: RegistrationSort;
}
/** The orders of GET /brand/lead-registrations. The first is the default. */
export const REGISTRATION_SORTS = {
    newest: 'Newest first',
    oldest: 'Oldest first',
    az: 'Name, A to Z',
    za: 'Name, Z to A',
} as const;
export type RegistrationSort = keyof typeof REGISTRATION_SORTS;

const text = (value: unknown) =>
    (typeof value === 'string' || typeof value === 'number' ? String(value) : '').slice(0, 160);

/** Reads the address of a list. Anything unknown is dropped. */
export function parseFilters(search: Record<string, unknown>, brand: boolean): Filters {
    const stage = text(search.stage);
    const sort = text(search.sort);
    const view = text(search.view);
    const on = (value: unknown) => text(value) === '1';
    return {
        // A Brand compares the leads of many partners; a creator moves their own.
        view: view === 'board' || view === 'table' ? view : brand ? 'table' : 'board',
        q: text(search.q),
        stage: isStage(stage) ? stage : '',
        due: !brand && on(search.due),
        partner: brand ? text(search.partner) : '',
        campaign: brand ? text(search.campaign) : '',
        recent: brand && on(search.recent),
        sort: brand && sort in REGISTRATION_SORTS ? (sort as RegistrationSort) : 'newest',
    };
}

/** What belongs in the address of a list. A setting that is not set is left out. */
export interface ListSearch {
    view?: Filters['view'];
    q?: string;
    stage?: StageValue;
    due?: 1;
    partner?: string;
    campaign?: string;
    recent?: 1;
    sort?: RegistrationSort;
}

/** Keeps what a list understands. The experience is not known here, so its defaults stay in. */
export function listSearch(search: Record<string, unknown>): ListSearch {
    const { view, sort } = search;
    const { q, stage, due } = parseFilters(search, false);
    const { partner, campaign, recent } = parseFilters(search, true);
    return {
        ...((view === 'board' || view === 'table') && { view }),
        ...(q.trim() && { q }),
        ...(stage && { stage }),
        ...(due && { due: 1 }),
        ...(partner && { partner }),
        ...(campaign && { campaign }),
        ...(recent && { recent: 1 }),
        ...(typeof sort === 'string' &&
            sort !== 'newest' &&
            sort in REGISTRATION_SORTS && { sort: sort as RegistrationSort }),
    };
}

export const isFiltered = ({ q, stage, due, partner, campaign, recent }: Filters) =>
    Boolean(q.trim() || stage || due || partner || campaign || recent);

/** Exact sums, one for each currency, in the order of their codes. Currencies are never added together. */
export function totalsOf(rows: { currency: string; value_minor: string }[]): Money[] {
    const sums = new Map<string, bigint>();
    for (const { currency, value_minor } of rows) sums.set(currency, (sums.get(currency) ?? 0n) + BigInt(value_minor));
    return [...sums]
        .filter(([, sum]) => sum > 0n)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([currency, sum]) => ({ currency, amount_minor: String(sum) }));
}

const countStages = (rows: { stage: StageValue }[]) => {
    const counts = Object.fromEntries(stages.map(({ value }) => [value, 0])) as Record<StageValue, number>;
    for (const { stage } of rows) counts[stage] += 1;
    return counts;
};

const has = (name: string, q: string) => name.toLowerCase().includes(q.trim().toLowerCase());

/** GET /pipeline: the leads that match, newest first, with the counts and totals of all of them. */
export function listLeads<Row extends Lead>(
    leads: Row[],
    { q, due, stage }: Pick<Filters, 'q' | 'due' | 'stage'>,
    now: Date,
) {
    const found = leads.filter((lead) => has(lead.brand_name, q) && (!due || isDue(lead, now)));
    const rows = stage ? found.filter((lead) => lead.stage === stage) : found;
    return {
        rows,
        total: rows.length,
        stageCounts: countStages(found),
        totals: totalsOf(rows.filter((lead) => lead.stage !== 'lost')),
    } satisfies Listing<Row>;
}

/** GET /brand/lead-registrations. */
export function listRegistrations(
    all: Registration[],
    { q, stage, partner, campaign, recent, sort }: Filters,
    now: Date,
): Listing<Registration> {
    const month = now.getTime() - 30 * 86_400_000;
    const found = all.filter(
        (row) =>
            has(row.display_name, q) &&
            (!partner || row.partnership_id === partner) &&
            (!campaign || row.campaign?.id === campaign) &&
            (!recent || new Date(row.registered_at).getTime() >= month),
    );
    const byDate = (a: Registration, b: Registration) => b.registered_at.localeCompare(a.registered_at);
    const byName = (a: Registration, b: Registration) => a.display_name.localeCompare(b.display_name);
    const order = {
        newest: byDate,
        oldest: (a: Registration, b: Registration) => byDate(b, a),
        az: byName,
        za: (a: Registration, b: Registration) => byName(b, a),
    }[sort];
    const rows = (stage ? found.filter((row) => row.stage === stage) : found).sort(order);
    return { rows, total: rows.length, stageCounts: countStages(found), totals: [] };
}

export const isDue = ({ next_action_due }: Pick<Lead, 'next_action_due'>, now: Date) =>
    next_action_due !== null && new Date(next_action_due) <= now;

/** The list in one sentence. Lost leads are counted apart, because their value is in no total. */
export function summaryOf(
    { total, stageCounts, totals }: Pick<Listing<unknown>, 'total' | 'stageCounts' | 'totals'>,
    filters: Filters,
    words: Words,
): string {
    const lost = filters.stage && filters.stage !== 'lost' ? 0 : stageCounts.lost;
    const open = total - lost;
    const worth = totals.length ? ` worth ${moneyList(totals)}` : '';
    if (!isFiltered(filters)) {
        return [`${count(open, `open ${words.one}`)}${worth}.`, lost ? `${lost} lost.` : ''].filter(Boolean).join(' ');
    }
    if (!total) {
        const onlyStage = filters.stage && !isFiltered({ ...filters, stage: '' });
        return onlyStage ? `No ${words.one} is in this stage.` : `No ${words.one} matches.`;
    }
    const found = `${count(total, words.one)} ${total === 1 ? 'matches' : 'match'}`;
    if (!open) return `${found}. The value of lost ${words.many} is not counted.`;
    if (lost) return `${found}. ${open} of them ${open === 1 ? 'is' : 'are'} open${worth && `,${worth}`}.`;
    return `${found}${worth && `,${worth}`}.`;
}

/** The stage that a narrow screen shows: the chosen one, or the first that has a lead. */
export const stageInView = (stage: StageValue | '', counts: Record<StageValue, number>): StageValue =>
    stage || (stages.find(({ value }) => counts[value] > 0)?.value ?? 'lead');

/* The history of one relationship. */

export interface ThreadEntry {
    id: string;
    at: Date;
    /** A conversation has a text of its own. A change is one line. */
    group: 'conversation' | 'change';
    kind: string;
    title: string;
    text?: string;
    /** The stage that a move led to. */
    stage?: StageValue;
    /** A finished reminder can be opened again. */
    reminder?: Reminder;
    link?: { text: string; href: string };
}
export interface ThreadDay {
    day: string;
    entries: ThreadEntry[];
    /** How long nothing was logged before this day, when that was long. */
    silence?: string;
}
export type Show = 'all' | ThreadEntry['group'];

export const ONBOARDING: Record<
    OnboardingStatus,
    { label: string; variant: 'neutral' | 'success' | 'warning' | 'danger' }
> = {
    draft: { label: 'Invited', variant: 'neutral' },
    submitted: { label: 'Awaiting review', variant: 'warning' },
    correction: { label: 'Correction requested', variant: 'neutral' },
    accepted: { label: 'Accepted', variant: 'success' },
    revoked: { label: 'Revoked', variant: 'danger' },
};

/** The answers of a client and their acceptance, as entries of the thread. */
function onboardingSteps(
    { id, submitted_at, accepted_at }: NonNullable<LeadDetail['onboarding']>,
    href: (page: string) => string,
): ThreadEntry[] {
    const step = (name: string, at: string, title: string) => ({
        id: `${id}-${name}`,
        at: new Date(at),
        group: 'change' as const,
        kind: 'onboarding',
        title,
        link: { text: 'Read the answers', href: href(`onboarding/${id}`) },
    });
    return [
        ...(submitted_at ? [step('submitted', submitted_at, 'Onboarding answers received')] : []),
        ...(accepted_at ? [step('accepted', accepted_at, 'Onboarding answers accepted')] : []),
    ];
}

/**
 * Everything that happened, newest first: the entries of the lead, with what other records say about the same
 * relationship. `complete` is false if the server has older entries than it sent.
 */
export function historyOf(lead: LeadDetail, reminders: Reminder[], now: Date, href: (page: string) => string) {
    const complete = lead.activities.length <= HISTORY_LIMIT;
    const sent = lead.activities.slice(0, HISTORY_LIMIT);
    const entries = sent.map((activity): ThreadEntry => {
        const talk = isConversation(activity.kind);
        const to = stageChange(activity.body)?.to;
        return {
            id: activity.id,
            at: new Date(activity.occurred_at),
            group: talk ? 'conversation' : 'change',
            kind: activity.kind,
            title: talk ? KINDS[activity.kind as keyof typeof KINDS] : eventText(activity, now),
            ...(talk && { text: activity.body }),
            ...(to && isStage(to) && { stage: to }),
        };
    });
    const others: ThreadEntry[] = [
        ...reminders
            .filter(({ completed_at }) => completed_at)
            .map((reminder) => ({
                id: reminder.id,
                at: new Date(reminder.completed_at!),
                group: 'change' as const,
                kind: 'reminder',
                title: `Reminder done: ${reminder.title}`,
                reminder,
            })),
        ...(lead.onboarding
            ? [
                  {
                      id: lead.onboarding.id,
                      at: new Date(lead.onboarding.created_at),
                      group: 'change' as const,
                      kind: 'onboarding',
                      title: 'Onboarding started',
                      link: { text: 'Open onboarding', href: href(`onboarding/${lead.onboarding.id}`) },
                  },
                  ...onboardingSteps(lead.onboarding, href),
              ]
            : []),
        ...lead.sharing.map(({ brand_name, registered_at }) => ({
            id: `shared-${brand_name}`,
            at: new Date(registered_at),
            group: 'change' as const,
            kind: 'shared',
            title: `Shared with ${brand_name}`,
        })),
    ];
    // Below the last entry that was sent, something is missing in between.
    const oldest = entries.at(-1)?.at;
    const known = complete || !oldest ? others : others.filter(({ at }) => at >= oldest);
    // The sort is stable, so entries of the same moment stay in the order of the server.
    return { complete, entries: [...entries, ...known].sort((a, b) => b.at.getTime() - a.at.getTime()) };
}

export const KINDS = { note: 'Note', call: 'Call', email: 'Email', chat: 'Chat', reply: 'Reply received' };

const DAY = 86_400_000;
const SILENCE = 21;

/** Entries by day. The long pauses between them are only true if `all` entries are there, not for a part of them. */
export function daysOf(entries: ThreadEntry[], now: Date, all = true): ThreadDay[] {
    const days: ThreadDay[] = [];
    let previous: Date | undefined;
    for (const entry of entries) {
        const name = dayName(entry.at, now);
        const day = entry.at.getFullYear() === now.getFullYear() ? name : `${name} ${entry.at.getFullYear()}`;
        const last = days.at(-1);
        if (last?.day === day) {
            last.entries.push(entry);
        } else {
            const quiet = all && previous ? Math.floor((previous.getTime() - entry.at.getTime()) / DAY) : 0;
            days.push({ day, entries: [entry], ...(quiet >= SILENCE && { silence: silence(quiet) }) });
        }
        previous = entry.at;
    }
    return days;
}
const silence = (days: number) =>
    days < 60
        ? `${count(Math.round(days / 7), 'week')} without an entry`
        : `${count(Math.round(days / 30), 'month')} without an entry`;

/** What comes next, soonest first: the date of the next action and the open reminders. */
export interface Ahead {
    id: string;
    at: Date;
    when: string;
    late: boolean;
    title: string;
    reminder?: Reminder;
}
export function aheadOf(lead: Lead, reminders: Reminder[], now: Date): Ahead[] {
    const item = (id: string, date: string, title: string, reminder?: Reminder): Ahead => {
        const at = new Date(date);
        return { id, at, when: dueText(at, now), late: at < now, title, reminder };
    };
    return [
        ...(lead.next_action_due ? [item('next-action', lead.next_action_due, 'Next action')] : []),
        ...reminders
            .filter(({ completed_at }) => !completed_at)
            .map((reminder) => item(reminder.id, reminder.due_at, reminder.title, reminder)),
    ].sort((a, b) => a.at.getTime() - b.at.getTime());
}

/* The form. */

export interface LeadForm {
    brand_name: string;
    amount: string;
    currency: string;
    contact_name: string;
    contact_email: string;
    next_action_due: string;
    notes: string;
}
export type FormErrors = Partial<Record<keyof LeadForm, string>>;

export const CURRENCIES = [
    'EUR',
    'USD',
    'GBP',
    'PHP',
    'JPY',
    'SGD',
    'AUD',
    'CAD',
    'HKD',
    'CNY',
    'KRW',
    'THB',
    'MYR',
    'IDR',
    'VND',
    'INR',
    'AED',
];

const digits = (currency: string) =>
    new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;

/** The exact number of minor units, or null if the text is not an amount of this currency. */
export function toMinor(amount: string, currency: string): string | null {
    const places = digits(currency);
    const [, whole, fraction = ''] = /^(\d+)(?:\.(\d+))?$/.exec(amount.trim().replace(/,(?=\d{3}(\D|$))/g, '')) ?? [];
    if (!whole || fraction.length > places) return null;
    const minor = String(BigInt(whole + fraction.padEnd(places, '0')));
    return minor.length <= 18 ? minor : null;
}
export function fromMinor(minor: string, currency: string): string {
    const places = digits(currency);
    const padded = minor.padStart(places + 1, '0');
    const whole = padded.slice(0, padded.length - places);
    const fraction = padded.slice(padded.length - places);
    return Number(fraction) ? `${whole}.${fraction}` : whole;
}

export const emptyForm = (currency: string): LeadForm => ({
    brand_name: '',
    amount: '',
    currency,
    contact_name: '',
    contact_email: '',
    next_action_due: '',
    notes: '',
});

export const formOf = (lead: LeadDetail): LeadForm => ({
    brand_name: lead.brand_name,
    // An empty value is stored as 0, so 0 is shown as empty.
    amount: lead.value_minor === '0' ? '' : fromMinor(lead.value_minor, lead.currency),
    currency: lead.currency,
    contact_name: lead.contact_name ?? '',
    contact_email: lead.contact_email ?? '',
    next_action_due: lead.next_action_due?.slice(0, 16) ?? '',
    notes: lead.notes,
});

/** What would be refused, and what to do about it. The limits are those of PipelineController. */
export function checkForm(form: LeadForm, words: Words): FormErrors {
    const errors: FormErrors = {};
    const name = form.brand_name.trim();
    if (!name) errors.brand_name = `Enter the name of the ${words.one === 'client' ? 'client' : 'brand'}.`;
    else if (name.length > 160) errors.brand_name = 'Use 160 characters or fewer.';
    if (form.amount.trim() && toMinor(form.amount, form.currency) === null) {
        errors.amount = digits(form.currency)
            ? 'Enter an amount such as 1200 or 1200.50.'
            : `Enter a whole amount. ${form.currency} has no decimals.`;
    }
    if (form.contact_name.length > 120) errors.contact_name = 'Use 120 characters or fewer.';
    const email = form.contact_email.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errors.contact_email = email.includes('@')
            ? 'Add an ending, such as name@brand.com.'
            : 'Enter a full address, such as name@brand.com.';
    }
    if (form.notes.length > 5000) errors.notes = 'Use 5,000 characters or fewer.';
    return errors;
}

export const inputOf = (form: LeadForm): LeadInput => ({
    brand_name: form.brand_name.trim(),
    contact_name: form.contact_name.trim() || null,
    contact_email: form.contact_email.trim() || null,
    notes: form.notes,
    value_minor: form.amount.trim() ? (toMinor(form.amount, form.currency) ?? '0') : '0',
    currency: form.currency,
    next_action_due: form.next_action_due ? `${form.next_action_due}:00` : null,
});

/** Everything PATCH /pipeline takes, with another next action. Laravel wants all of it, also when only the date changes. */
export const withNext = (lead: LeadDetail, due: Date | null): LeadInput => ({
    ...inputOf(formOf(lead)),
    next_action_due: due && `${fieldValue(due)}:00`,
});

const FORM_KEYS = [
    'brand_name',
    'amount',
    'currency',
    'contact_name',
    'contact_email',
    'next_action_due',
    'notes',
] as const;
export const sameForm = (a: LeadForm, b: LeadForm) => FORM_KEYS.every((key) => a[key] === b[key]);

/**
 * Someone else saved first. Fields that were not touched take the latest value, the others keep what was typed.
 * `clashes` are the fields that both changed, with the value that is saved now.
 */
export function mergeForm(base: LeadForm, mine: LeadForm, latest: LeadForm) {
    const form = { ...mine };
    const clashes: FormErrors = {};
    for (const key of FORM_KEYS) {
        if (latest[key] === base[key] || latest[key] === mine[key]) continue;
        if (mine[key] === base[key]) form[key] = latest[key];
        else clashes[key] = latest[key];
    }
    return { form, clashes };
}

/** Leads with the same name, if any. The product allows them, so this only informs. */
export const sameName = <Row extends { brand_name: string }>(leads: Row[], name: string) =>
    leads.find((lead) => lead.brand_name.trim().toLowerCase() === name.trim().toLowerCase());

/** Nine o'clock some days from now, as the product sets it. */
export const inDays = (now: Date, days: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 9);
/** The value of a field for a date and time. */
export const fieldValue = (date: Date) => {
    const pad = (value: number) => String(value).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};
export const DELAYS = [
    { text: 'Tomorrow', days: 1 },
    { text: 'In three days', days: 3 },
    { text: 'In a week', days: 7 },
];

export interface ReminderInput {
    title: string;
    due: Date;
}
