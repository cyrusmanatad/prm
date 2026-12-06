import type { BadgeTone } from '../../components/StatusBadge.vue';
import { recordResourceLabel } from './resources';

export type UsageTone = 'ok' | 'near' | 'full' | 'excluded';
export type UsageRow = { resource: string; used: number; limit: number };

/** Share of a limit at which a resource is flagged as nearly used up. */
export const NEAR_LIMIT_SHARE = 0.8;

const groups = [
    {
        label: 'Client work',
        resources: ['pipeline_entries', 'brand_contacts', 'reminders', 'onboarding_requests', 'outreach_templates'],
    },
    { label: 'Finance', resources: ['invoice_drafts', 'manual_payments'] },
];

export function usageTone(row: UsageRow): UsageTone {
    if (row.limit <= 0) return 'excluded';
    if (row.used >= row.limit) return 'full';
    return row.used / row.limit >= NEAR_LIMIT_SHARE ? 'near' : 'ok';
}

/** Percentage of the limit used, capped at 100 for the meter. */
export function usagePercent(row: UsageRow): number {
    return row.limit <= 0 ? 0 : Math.min(100, Math.round((row.used / row.limit) * 100));
}

export function usageGroups(usage: UsageRow[]): { label: string; rows: (UsageRow & { label: string })[] }[] {
    const known = new Set(groups.flatMap((group) => group.resources));
    const withLabel = (row: UsageRow) => ({ ...row, label: recordResourceLabel(row.resource) });
    const result = groups.map((group) => ({
        label: group.label,
        rows: usage.filter((row) => group.resources.includes(row.resource)).map(withLabel),
    }));
    result.push({ label: 'Other records', rows: usage.filter((row) => !known.has(row.resource)).map(withLabel) });
    return result.filter((group) => group.rows.length > 0);
}

export function usageSummary(usage: UsageRow[]): { within: number; near: number; full: number } {
    const tones = usage.map(usageTone);
    return {
        within: tones.filter((tone) => tone === 'ok').length,
        near: tones.filter((tone) => tone === 'near').length,
        full: tones.filter((tone) => tone === 'full').length,
    };
}

export function entitlementState(state: string): { label: string; tone: BadgeTone } {
    return (
        {
            active: { label: 'Active', tone: 'success' as const },
            scheduled: { label: 'Scheduled', tone: 'neutral' as const },
            expired: { label: 'Expired', tone: 'danger' as const },
            'pending activation': { label: 'Pending activation', tone: 'warning' as const },
            'unassigned-development': { label: 'No pilot assigned', tone: 'neutral' as const },
        }[state] ?? { label: state, tone: 'neutral' as const }
    );
}

/** Why work is paused for an inactive professional subscription; empty while active. */
export function subscriptionPausedMessage(state: string): string {
    if (state === 'active') return '';
    const reason =
        state === 'scheduled'
            ? 'Access begins at the scheduled start time.'
            : state === 'expired'
              ? 'The subscription has ended. Contact your administrator to renew access.'
              : 'An administrator must activate this workspace.';
    return `${reason} You can read saved work, export authorized records and manage account security.`;
}

/** Parse a PostgreSQL timestamptz ("2026-11-01 00:00:00+00") or ISO string. */
export function parseTimestamp(value: string): Date | null {
    const iso = value
        .trim()
        .replace(' ', 'T')
        .replace(/([+-]\d{2})$/, '$1:00');
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(value: string): string {
    const date = parseTimestamp(value);
    return date
        ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
        : value;
}

const DAY = 86_400_000;

/** Term progress for the plan card; `now` is injectable for tests. */
export function termProgress(
    startsAt: string,
    endsAt: string,
    now: Date = new Date(),
): { percent: number; summary: string } | null {
    const start = parseTimestamp(startsAt);
    const end = parseTimestamp(endsAt);
    if (!start || !end || end <= start) return null;
    const plural = (count: number) => `${count} ${count === 1 ? 'day' : 'days'}`;
    if (now < start) return { percent: 0, summary: `Starts in ${plural(Math.ceil((+start - +now) / DAY))}` };
    if (now >= end) return { percent: 100, summary: `Ended ${formatDate(endsAt)}` };
    const total = Math.max(1, Math.ceil((+end - +start) / DAY));
    const elapsed = Math.min(total, Math.floor((+now - +start) / DAY) + 1);
    return {
        percent: Math.round(((+now - +start) / (+end - +start)) * 100),
        summary: `Day ${elapsed} of ${total} · ${plural(Math.max(0, Math.ceil((+end - +now) / DAY)))} left`,
    };
}
