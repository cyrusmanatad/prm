<script setup lang="ts">
import '../../../css/home.css';
import { computed, onMounted, ref, type Component } from 'vue';
import { Link, router } from '@inertiajs/vue3';
import {
    ArrowRight,
    ArrowUpRight,
    Bell,
    ClipboardList,
    Flag,
    Link2,
    MessageCircle,
    Pencil,
    RefreshCw,
    UserPlus,
    UserRound,
    Users,
    X,
    Zap,
} from '@lucide/vue';
import EmptyState from '../../components/EmptyState.vue';
import { firstName, useGreeting } from '../../composables/useGreeting';
import FilterChips, { type FilterChip } from '../../components/FilterChips.vue';
import StatusBadge, { type BadgeTone } from '../../components/StatusBadge.vue';
import { money } from '../pipeline/money';
import { changeText, activityLabels, conversationKinds } from '../pipeline/activity';
import { relativeTime } from '../portals/activity';
import type { BrandHome, CreatorHome, HomeProps, HomeStage, Money } from './types';

/** `accountName` greets the signed-in person; the workspace is already named in the header (D47). */
const props = defineProps<HomeProps & { accountName?: string }>();
const { today, greeting } = useGreeting();
const name = computed(() => firstName(props.accountName));

type Task = { key: string; label: string; href: string };
type Metric = { label: string; value: string; lines?: string[]; scope: string; href?: string; attention?: boolean };
type Cell = { text: string; href?: string; stage?: string; muted?: boolean; numeric?: boolean; overdue?: boolean };
type ActivityIcon = 'stage' | 'conversation' | 'details' | 'registered';
type ActivityRow = { id: string; name: string; text: string; href: string; at: string | null; icon: ActivityIcon };

const brand = computed<BrandHome | null>(() => (props.experience === 'brand' ? props.home : null));
const creator = computed<CreatorHome | null>(() => (props.experience !== 'brand' ? props.home : null));
const professional = computed(() => props.experience === 'professional');
const base = computed(() => (professional.value ? '/professional' : '/partner'));
const leadsHref = computed(() => (professional.value ? '/professional/leads' : '/partner/leads'));

const stageColors: Record<string, string> = {
    lead: 'var(--wd-stage-lead)',
    pitched: 'var(--wd-stage-pitched)',
    negotiating: 'var(--wd-stage-negotiating)',
    onboarded: 'var(--wd-stage-onboarded)',
    active: 'var(--wd-brand)',
    'repeat-client': 'var(--wd-brand-hover)',
    lost: 'var(--wd-muted)',
};
const stageName = (value: string) => props.home.stages.find((stage) => stage.value === value)?.label ?? value;
const count = (value: number, one: string, many = `${one}s`) =>
    `${value.toLocaleString('en')} ${value === 1 ? one : many}`;
/** One line per currency: amounts in different currencies are never added together (UXR-10). */
const moneyLines = (totals: Money[]) => totals.map((total) => money(total.amount_minor, total.currency));
const dateTime = (value: string | null) =>
    value
        ? new Date(value).toLocaleString('en-US', {
              month: 'short',
              day: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
          })
        : '';
const shortDate = (value: string | null) =>
    value ? new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const dayDate = (time: number) => new Date(time).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const startOfDay = (time: number) => {
    const date = new Date(time);
    date.setHours(0, 0, 0, 0);
    return date.getTime();
};
/** Whole calendar days from `time` to today; positive is in the past. */
const daysAgo = (time: number, now = Date.now()) => Math.round((startOfDay(now) - startOfDay(time)) / 86_400_000);
const initials = (name: string) =>
    name
        .split(/\s+/)
        .filter((word) => /^[\p{L}\p{N}]/u.test(word))
        .slice(0, 2)
        .map((word) => word[0]!.toUpperCase())
        .join('') || '•';
const avatarTones = ['brand', 'mint', 'sand', 'lilac', 'paper'];
const avatarTone = (key: string) => avatarTones[[...key].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 5];

/* ---------- Needs attention (Partner and Professional) ---------- */

type Item = { key: string; kind: 'reminder' | 'next'; title?: string; at: number; due: string | null };
type Group = { key: string; name: string; href: string; linked: boolean; items: Item[]; at: number };
type Day = { key: string; label: string; badge: { label: string; tone: BadgeTone }; groups: Group[] };
type Other = { key: string; label: string; detail?: string; href: string; icon: Component };

const filter = ref<'all' | 'reminders' | 'next'>('all');
const work = computed(() => creator.value?.tasks);
const now = Date.now();

/** Reminders and due next actions, one group per lead (matched on the pipeline entry), oldest first. */
const groups = computed<Group[]>(() => {
    if (!work.value) return [];
    const map = new Map<string, Group>();
    const add = (key: string, group: Omit<Group, 'items' | 'at'>, item: Item) => {
        const entry = map.get(key) ?? { ...group, items: [], at: Infinity };
        entry.items.push(item);
        entry.at = Math.min(entry.at, item.at);
        map.set(key, entry);
    };
    if (filter.value !== 'next')
        for (const reminder of work.value.reminders) {
            const item: Item = {
                key: `reminder-${reminder.id}`,
                kind: 'reminder',
                title: reminder.title,
                at: new Date(reminder.due_at).getTime(),
                due: reminder.due_at,
            };
            if (reminder.entry_id && reminder.lead)
                add(
                    reminder.entry_id,
                    {
                        key: reminder.entry_id,
                        name: reminder.lead,
                        href: `${leadsHref.value}?entry=${reminder.entry_id}`,
                        linked: true,
                    },
                    item,
                );
            else
                add(
                    item.key,
                    {
                        key: item.key,
                        name: reminder.lead ?? reminder.title,
                        href: `${base.value}/contacts?state=due`,
                        linked: !!reminder.lead,
                    },
                    item,
                );
        }
    if (filter.value !== 'reminders')
        for (const lead of work.value.dueLeads ?? [])
            add(
                lead.id,
                { key: lead.id, name: lead.name, href: `${leadsHref.value}?entry=${lead.id}`, linked: true },
                {
                    key: `lead-${lead.id}`,
                    kind: 'next',
                    at: lead.next_action_due ? new Date(lead.next_action_due).getTime() : now,
                    due: lead.next_action_due,
                },
            );
    const list = [...map.values()];
    for (const group of list) group.items.sort((a, b) => a.at - b.at || (a.kind === 'reminder' ? -1 : 1));
    return list.sort((a, b) => a.at - b.at);
});

/** Grouped by the calendar day of each lead's oldest item. */
const days = computed<Day[]>(() => {
    const out: Day[] = [];
    for (const group of groups.value) {
        const key = new Date(startOfDay(group.at)).toISOString();
        let day = out.find((entry) => entry.key === key);
        if (!day) {
            const ago = daysAgo(group.at, now);
            const badge: Day['badge'] =
                ago > 0
                    ? { label: `${count(ago, 'day')} overdue`, tone: 'danger' }
                    : ago === 0 && group.at < now
                      ? { label: 'Overdue today', tone: 'danger' }
                      : ago === 0
                        ? { label: 'Due today', tone: 'warning' }
                        : { label: ago === -1 ? 'Due tomorrow' : 'Upcoming', tone: 'neutral' };
            day = { key, label: `Due ${dayDate(group.at)}`, badge, groups: [] };
            out.push(day);
        }
        day.groups.push(group);
    }
    return out;
});
/** A chip names its own due day only when it differs from the day it is listed under. */
const itemDue = (item: Item, group: Group) =>
    item.due && startOfDay(item.at) !== startOfDay(group.at) ? `due ${dayDate(item.at)}` : '';

const itemLabel = (item: Item, group: Group) => {
    if (item.kind === 'next') return 'Next action';
    const title = group.linked || item.title !== group.name ? `Reminder: ${item.title}` : 'Reminder';
    return group.linked ? title : `${title} · not linked to a lead`;
};

const others = computed<Other[]>(() => {
    if (!work.value || filter.value !== 'all') return [];
    return [
        ...work.value.onboarding.map((request) => ({
            key: `onboarding-${request.id}`,
            label: `Review onboarding: ${request.lead ?? request.label}`,
            detail: request.submitted_at ? `Submitted ${shortDate(request.submitted_at)}` : undefined,
            href: `${base.value}/onboarding?request=${request.id}`,
            icon: ClipboardList,
        })),
        ...(work.value.approvals
            ? [
                  {
                      key: 'approvals',
                      label: `${count(work.value.approvals, 'follow-up draft')} waiting for your approval`,
                      href: professional.value ? '/professional/automation' : '/automation',
                      icon: Zap,
                  },
              ]
            : []),
        // Older payloads without the named leads keep the single count.
        ...(!work.value.dueLeads && work.value.leadsDue
            ? [
                  {
                      key: 'leads-due',
                      label: `${count(work.value.leadsDue, professional.value ? 'client lead' : 'lead')} with a next action due`,
                      href: `${leadsHref.value}?due=1`,
                      icon: Flag,
                  },
              ]
            : []),
    ];
});
const chips = computed<FilterChip[]>(() => {
    if (!work.value) return [];
    const reminders = work.value.reminders.length;
    const next = work.value.dueLeads?.length ?? 0;
    const extra = work.value.onboarding.length + (work.value.approvals ? 1 : 0);
    return [
        { value: 'all', label: 'All', count: reminders + next + extra },
        { value: 'reminders', label: 'Reminders', count: reminders },
        { value: 'next', label: 'Next actions', count: next },
    ];
});
/** The badge counts every due item, not only the rows loaded here. */
const dueTotal = computed(() => (work.value ? work.value.reminderTotal + work.value.leadsDue : 0));
const anyOverdue = computed(() => groups.value.some((group) => group.at < now) || !!work.value?.leadsDue);
const hasWork = computed(() => chips.value[0]?.count || !!(work.value && !work.value.dueLeads && work.value.leadsDue));
const tasksMore = computed(() => {
    if (!work.value) return [];
    const { reminderTotal, reminders, leadsDue, dueLeads } = work.value;
    return [
        ...(reminderTotal > reminders.length
            ? [{ href: `${base.value}/contacts?state=due`, label: `View all due reminders (${reminderTotal})` }]
            : []),
        ...(dueLeads && leadsDue > dueLeads.length
            ? [{ href: `${leadsHref.value}?due=1`, label: `View all leads with a next action due (${leadsDue})` }]
            : []),
    ];
});

/* ---------- Brand tasks: unchanged ---------- */
const brandTasks = computed<Task[]>(() => {
    if (!brand.value) return [];
    const { pendingInvitations, updatedWeek, registeredRecent } = brand.value.tasks;
    return [
        ...(pendingInvitations
            ? [
                  {
                      key: 'invitations',
                      label: `${count(pendingInvitations, 'partner invitation')} awaiting acceptance`,
                      href: '/brand',
                  },
              ]
            : []),
        ...(updatedWeek
            ? [
                  {
                      key: 'updated',
                      label: `${count(updatedWeek, 'registered lead')} updated this week`,
                      href: '/brand/lead-registrations',
                  },
              ]
            : []),
        ...(registeredRecent
            ? [
                  {
                      key: 'recent',
                      label: `${count(registeredRecent, 'lead')} registered in the last 30 days`,
                      href: '/brand/lead-registrations?window=30d',
                  },
              ]
            : []),
    ];
});

/* ---------- Contextual prompt ---------- */
const prompt = computed<{ title: string; body: string; href: string; action: string; icon: Component } | null>(() => {
    if (brand.value) {
        return brand.value.canManage
            ? {
                  title: 'Invite partners with a reusable join link',
                  body: 'Create a partner sign-up link or send personal invitations from the Partner hub. Partners who join appear in your roster.',
                  href: '/brand',
                  action: 'Open Partner hub',
                  icon: Link2,
              }
            : null;
    }
    const published = creator.value!.profilePublished;
    if (professional.value)
        return {
            title: published ? 'Share your client inquiry link' : 'Publish your profile / portfolio',
            body: published
                ? 'Share a lead link from your profile. Client inquiries arrive in Client leads, ready for follow-up.'
                : 'Publish your profile and create a lead link. Client inquiries arrive in Client leads, ready for follow-up.',
            href: '/professional/profile',
            action: 'Open Profile / portfolio',
            icon: UserRound,
        };
    return {
        title: published ? 'Collect brand leads with your media kit link' : 'Publish your media kit',
        body: published
            ? 'Share a lead link from your media kit in your bio. Brands that enquire land in My leads, ready to pitch.'
            : 'Publish your media kit and create a lead link. Brands that enquire land in My leads, ready to pitch.',
        href: '/partner/media-kit',
        action: 'Open media kit',
        icon: Users,
    };
});
const PROMPT_KEY = computed(() => `weavdash.home.prompt.${props.experience}`);
const promptDismissed = ref(false);
onMounted(() => {
    // A display preference only; storage may be unavailable.
    try {
        promptDismissed.value = window.localStorage.getItem(PROMPT_KEY.value) === 'dismissed';
    } catch {
        promptDismissed.value = false;
    }
});
function dismissPrompt(): void {
    promptDismissed.value = true;
    try {
        window.localStorage.setItem(PROMPT_KEY.value, 'dismissed');
    } catch {
        // Hidden for this page view only.
    }
    document.getElementById('home-stages-title')?.focus();
}

/* ---------- Figures ---------- */
const metrics = computed<Metric[]>(() => {
    if (brand.value) {
        const figures = brand.value.metrics;
        return [
            {
                label: 'Active partners',
                value: figures.activePartners.toLocaleString('en'),
                scope: 'Partnerships currently active',
                href: '/brand',
            },
            {
                label: 'Registered leads',
                value: figures.leadsRegistered.toLocaleString('en'),
                scope: 'Leads partners registered with you',
                href: '/brand/lead-registrations',
            },
            {
                label: 'Registered (30 days)',
                value: figures.registeredRecent.toLocaleString('en'),
                scope: 'Registrations in the last 30 days',
                href: '/brand/lead-registrations?window=30d',
            },
            {
                label: 'Partners with leads',
                value: figures.partnersWithLeads.toLocaleString('en'),
                scope: 'Partners with at least one registration',
            },
        ];
    }
    const figures = creator.value!.metrics;
    const client = professional.value ? 'client leads' : 'leads';
    return [
        {
            label: professional.value ? 'Open client leads' : 'Open leads',
            value: figures.openLeads.toLocaleString('en'),
            scope: 'Every stage except Lost',
            href: leadsHref.value,
        },
        {
            label: 'Open pipeline value',
            value: figures.openValue.length ? moneyLines(figures.openValue).join(' · ') : '—',
            lines: figures.openValue.length ? moneyLines(figures.openValue) : undefined,
            scope: figures.openValue.length ? `Value of open ${client}, per currency` : `No open ${client} yet`,
        },
        {
            label: 'Reminders due',
            value: figures.remindersDue.toLocaleString('en'),
            scope: 'Overdue or due in the next 7 days',
            href: `${base.value}/contacts?state=due`,
            attention: figures.remindersDue > 0,
        },
        {
            label: 'Onboarding to review',
            value: figures.onboardingReview.toLocaleString('en'),
            scope: 'Submitted forms awaiting your review',
            href: `${base.value}/onboarding?status=submitted`,
        },
        ...(figures.partnerships !== null
            ? [
                  {
                      label: 'Brand partnerships',
                      value: figures.partnerships.toLocaleString('en'),
                      scope: 'Active partnerships with Brands',
                      href: '/partner/brand-sharing',
                  },
              ]
            : []),
    ];
});

/* ---------- Leads by stage ---------- */
const chart = computed(() => {
    const stages: HomeStage[] = props.home.stages;
    const total = stages.reduce((sum, stage) => sum + stage.count, 0);
    const unit = brand.value ? 'registered lead' : professional.value ? 'client lead' : 'lead';
    return {
        title: brand.value
            ? 'Registered leads by stage'
            : professional.value
              ? 'Client leads by stage'
              : 'Leads by stage',
        total,
        unit,
        stages,
        summary: stages.map((stage) => `${stage.label} ${stage.count}`).join(', '),
        href: brand.value ? '/brand/lead-registrations' : leadsHref.value,
        link: brand.value ? 'Lead registrations' : professional.value ? 'Client leads' : 'My leads',
    };
});

/* ---------- Recently updated ---------- */
const recent = computed<{ title: string; columns: string[]; rows: Cell[][]; href: string; empty: string }>(() => {
    if (brand.value)
        return {
            title: 'Recently registered leads',
            columns: ['Lead', 'Partner', 'Stage', 'Registered'],
            rows: brand.value.recent.map((row) => [
                { text: row.name, href: `/brand/lead-registrations/${row.id}` },
                { text: row.partner_name },
                { text: stageName(row.stage), stage: row.stage },
                { text: shortDate(row.registered_at), muted: true },
            ]),
            href: '/brand/lead-registrations',
            empty: 'Leads your partners register with you will appear here.',
        };
    return {
        title: professional.value ? 'Recently updated client leads' : 'Recently updated leads',
        columns: [professional.value ? 'Client' : 'Brand', 'Stage', 'Value', 'Next action'],
        rows: creator.value!.recent.map((row) => [
            { text: row.name, href: `${leadsHref.value}?entry=${row.id}` },
            { text: stageName(row.stage), stage: row.stage },
            { text: money(row.value_minor, row.currency), numeric: true },
            {
                text: row.next_action_due ? dateTime(row.next_action_due) : 'None set',
                muted: true,
                overdue: !!row.next_action_due && new Date(row.next_action_due).getTime() < now,
            },
        ]),
        href: leadsHref.value,
        empty: professional.value
            ? 'Client leads you add or capture will appear here.'
            : 'Leads you add or capture will appear here.',
    };
});

/* ---------- Recent activity ---------- */
const ACTIVITY_SHOWN = 6;
const activityExpanded = ref(false);
const activity = computed<ActivityRow[]>(() => {
    if (brand.value)
        return brand.value.activity.map((row) => ({
            id: row.id,
            name: row.display_name,
            text:
                row.event === 'updated'
                    ? `${row.partner_name} updated shared details`
                    : `Registered by ${row.partner_name}`,
            href: `/brand/lead-registrations/${row.id}`,
            at: row.event === 'updated' ? row.shared_updated_at : row.registered_at,
            icon: row.event === 'updated' ? 'details' : 'registered',
        }));
    return creator.value!.activity.map((row) => {
        let text: string;
        let icon: ActivityIcon = 'details';
        if ((conversationKinds as readonly string[]).includes(row.kind)) {
            text = `${activityLabels[row.kind] ?? row.kind} logged`;
            icon = 'conversation';
        } else {
            const change = changeText(
                { id: row.id, kind: row.kind, body: row.body, occurred_at: row.occurred_at ?? '' },
                stageName,
            );
            text = change.value ? `${change.lead} ${change.value}` : change.lead;
            if (row.kind === 'stage') icon = 'stage';
        }
        return {
            id: row.id,
            name: row.name,
            text,
            href: `${leadsHref.value}?entry=${row.entry_id}`,
            at: row.occurred_at,
            icon,
        };
    });
});
const activityIcons: Record<ActivityIcon, Component> = {
    stage: ArrowRight,
    conversation: MessageCircle,
    details: Pencil,
    registered: UserPlus,
};
const dayLabel = (at: string | null) => {
    if (!at) return 'Earlier';
    const ago = daysAgo(new Date(at).getTime());
    if (ago <= 0) return 'Today';
    if (ago === 1) return 'Yesterday';
    if (ago < 30) return `${ago} days ago`;
    return shortDate(at);
};
const activityDays = computed(() => {
    const shown = activityExpanded.value ? activity.value : activity.value.slice(0, ACTIVITY_SHOWN);
    const out: { label: string; rows: ActivityRow[] }[] = [];
    for (const row of shown) {
        const label = dayLabel(row.at);
        const last = out[out.length - 1];
        if (last?.label === label) last.rows.push(row);
        else out.push({ label, rows: [row] });
    }
    return out;
});

const refreshing = ref(false);
function refresh(): void {
    router.reload({
        only: ['home'],
        onStart: () => {
            refreshing.value = true;
        },
        onFinish: () => {
            refreshing.value = false;
        },
    });
}
</script>

<template>
    <div class="wd-home">
        <header class="wd-home-heading">
            <div>
                <p class="wd-home-date">{{ today }}</p>
                <h1>{{ name ? `${greeting}, ${name}` : greeting }}</h1>
            </div>
            <div class="wd-home-updated">
                <span aria-live="polite"
                    >Workspace overview ·
                    {{ refreshing ? 'Refreshing…' : `Updated ${relativeTime(home.clock).toLowerCase()}` }}</span
                >
                <button
                    type="button"
                    class="wd-home-icon-button wd-home-refresh"
                    :disabled="refreshing"
                    @click="refresh"
                >
                    <RefreshCw :size="18" aria-hidden="true" /><span class="wd-sr-only">Refresh overview</span>
                </button>
            </div>
        </header>

        <section class="wd-home-metrics" aria-labelledby="home-overview-title">
            <h2 id="home-overview-title" class="wd-sr-only">Workspace overview</h2>
            <article
                v-for="metric in metrics"
                :key="metric.label"
                class="wd-stat-card"
                :class="{ 'is-attention': metric.attention, 'has-link': metric.href }"
            >
                <h3>{{ metric.label }}</h3>
                <p v-if="metric.lines" class="wd-stat-value wd-home-money">
                    <span v-for="line in metric.lines" :key="line">{{ line }}</span>
                </p>
                <p v-else class="wd-stat-value">{{ metric.value }}</p>
                <p class="wd-hint">{{ metric.scope }}</p>
                <Link
                    v-if="metric.href"
                    :href="metric.href"
                    class="wd-home-metric-link"
                    v-bind="{
                        'aria-label': `View ${metric.label.toLowerCase()}`,
                        title: `View ${metric.label.toLowerCase()}`,
                    }"
                    ><ArrowUpRight :size="18" aria-hidden="true"
                /></Link>
            </article>
        </section>

        <div class="wd-home-layout">
            <section
                class="wd-home-card wd-home-tasks"
                :class="{ 'is-attention': creator }"
                aria-labelledby="home-tasks-title"
            >
                <template v-if="creator">
                    <div class="wd-home-tasks-header">
                        <h2 id="home-tasks-title">Needs attention</h2>
                        <StatusBadge
                            v-if="dueTotal"
                            :label="`${dueTotal.toLocaleString('en')} due`"
                            :tone="anyOverdue ? 'danger' : 'warning'"
                        />
                        <FilterChips
                            v-if="hasWork"
                            class="wd-home-filter"
                            label="Show"
                            compact
                            :chips="chips"
                            :current="filter"
                            @select="filter = $event as typeof filter"
                        />
                    </div>

                    <div v-if="days.length || others.length" class="wd-home-attention">
                        <div v-for="day in days" :key="day.key" class="wd-home-day">
                            <h3 class="wd-home-day-title">
                                {{ day.label }}<StatusBadge :label="day.badge.label" :tone="day.badge.tone" />
                            </h3>
                            <ul class="wd-home-groups">
                                <li v-for="group in day.groups" :key="group.key" class="wd-home-group">
                                    <span
                                        class="wd-home-avatar"
                                        :class="`is-${avatarTone(group.key)}`"
                                        aria-hidden="true"
                                        >{{ initials(group.name) }}</span
                                    >
                                    <div class="wd-home-group-body">
                                        <p class="wd-home-group-name">{{ group.name }}</p>
                                        <ul class="wd-home-items">
                                            <li
                                                v-for="item in group.items"
                                                :key="item.key"
                                                class="wd-home-item"
                                                :title="item.due ? `Due ${dateTime(item.due)}` : undefined"
                                            >
                                                <component
                                                    :is="item.kind === 'reminder' ? Bell : Flag"
                                                    :size="13"
                                                    aria-hidden="true"
                                                />
                                                <span>{{ itemLabel(item, group) }}</span>
                                                <span v-if="itemDue(item, group)" class="wd-home-item-due">{{
                                                    ` · ${itemDue(item, group)}`
                                                }}</span>
                                                <span v-if="item.due" class="wd-sr-only">{{
                                                    `, ${item.at < now ? 'overdue, was due' : 'due'} ${dateTime(item.due)}`
                                                }}</span>
                                            </li>
                                        </ul>
                                    </div>
                                    <Link
                                        :href="group.href"
                                        class="wd-button wd-button-secondary wd-home-open"
                                        v-bind="{ 'aria-label': `Open ${group.name}` }"
                                        >Open</Link
                                    >
                                </li>
                            </ul>
                        </div>
                        <div v-if="others.length" class="wd-home-day">
                            <h3 class="wd-home-day-title">Waiting for review</h3>
                            <ul class="wd-home-others">
                                <li v-for="other in others" :key="other.key">
                                    <Link :href="other.href" class="wd-home-task"
                                        ><span class="wd-home-other-icon" aria-hidden="true"
                                            ><component :is="other.icon" :size="16" /></span
                                        ><span class="wd-home-task-label">{{ other.label }}</span
                                        ><span v-if="other.detail" class="wd-home-task-detail"
                                            ><span class="wd-sr-only">, </span>{{ other.detail }}</span
                                        ></Link
                                    >
                                </li>
                            </ul>
                        </div>
                    </div>
                    <p v-else-if="hasWork" class="wd-home-muted wd-home-attention-empty">
                        {{ filter === 'reminders' ? 'No reminders are due.' : 'No next actions are due.' }}
                    </p>
                    <p v-else class="wd-home-muted wd-home-attention-empty">
                        Nothing needs attention. No reminders or next actions are overdue and nothing is waiting for
                        review.
                        <Link :href="leadsHref" class="wd-home-link">{{
                            professional ? 'Open Client leads' : 'Open My leads'
                        }}</Link>
                    </p>
                    <div v-if="tasksMore.length" class="wd-home-tasks-more">
                        <Link v-for="more in tasksMore" :key="more.href" :href="more.href" class="wd-home-link"
                            >{{ more.label }}<ArrowRight :size="16" aria-hidden="true"
                        /></Link>
                    </div>
                </template>

                <template v-else>
                    <h2 id="home-tasks-title">Your tasks</h2>
                    <ul v-if="brandTasks.length" class="wd-home-task-list">
                        <li v-for="task in brandTasks" :key="task.key">
                            <Link :href="task.href" class="wd-home-task wd-home-chip"
                                ><span class="wd-home-task-label">{{ task.label }}</span></Link
                            >
                        </li>
                    </ul>
                    <p v-else class="wd-home-muted">Nothing needs your attention right now.</p>
                </template>
            </section>

            <section
                v-if="prompt && !promptDismissed"
                class="wd-home-card wd-home-prompt"
                aria-labelledby="home-prompt-title"
            >
                <span class="wd-home-prompt-icon" aria-hidden="true"><component :is="prompt.icon" :size="22" /></span>
                <h2 id="home-prompt-title">{{ prompt.title }}</h2>
                <p>{{ prompt.body }}</p>
                <Link :href="prompt.href" class="wd-button wd-button-primary wd-home-prompt-action"
                    >{{ prompt.action }}<ArrowRight :size="18" aria-hidden="true"
                /></Link>
                <button type="button" class="wd-home-icon-button wd-home-dismiss" @click="dismissPrompt">
                    <X :size="18" aria-hidden="true" /><span class="wd-sr-only">Dismiss: {{ prompt.title }}</span>
                </button>
            </section>

            <section class="wd-home-card wd-home-stages" aria-labelledby="home-stages-title">
                <div class="wd-home-card-title">
                    <h2 id="home-stages-title" tabindex="-1">{{ chart.title }}</h2>
                    <Link :href="chart.href" class="wd-home-link">{{ chart.link }}</Link>
                </div>
                <div
                    v-if="chart.total"
                    class="wd-home-stage-bar"
                    role="img"
                    :aria-label="`${chart.title}: ${chart.summary}`"
                >
                    <span
                        v-for="stage in chart.stages.filter((item) => item.count)"
                        :key="stage.value"
                        :class="{ 'is-lost': stage.value === 'lost' }"
                        :style="{
                            flexGrow: stage.count,
                            background: stage.value === 'lost' ? undefined : stageColors[stage.value],
                        }"
                    />
                </div>
                <div v-else class="wd-home-stage-bar is-empty" aria-hidden="true" />
                <ul class="wd-home-stage-list">
                    <li
                        v-for="stage in chart.stages"
                        :key="stage.value"
                        :class="{ 'is-lost': stage.value === 'lost' && !brand }"
                    >
                        <span
                            class="wd-home-dot"
                            :style="{ background: stageColors[stage.value] }"
                            aria-hidden="true"
                        />
                        <span class="wd-home-stage-name"
                            >{{ stage.label
                            }}<span v-if="stage.value === 'lost' && !brand" class="wd-home-stage-note">
                                · not in pipeline</span
                            ></span
                        >
                        <span class="wd-home-stage-count">{{ count(stage.count, chart.unit) }}</span>
                        <span v-if="!brand" class="wd-home-stage-value" :class="{ 'is-empty': !stage.totals.length }">
                            <template v-if="stage.totals.length"
                                ><span v-for="line in moneyLines(stage.totals)" :key="line">{{ line }}</span></template
                            >
                            <template v-else>—</template>
                        </span>
                    </li>
                </ul>
            </section>

            <section class="wd-home-card wd-home-recent" aria-labelledby="home-recent-title">
                <div class="wd-home-card-header">
                    <h2 id="home-recent-title">{{ recent.title }}</h2>
                    <Link :href="recent.href" class="wd-home-link"
                        >View all<span class="wd-sr-only">{{ ` ${recent.title.toLowerCase()}` }}</span></Link
                    >
                </div>
                <div v-if="recent.rows.length" class="overflow-x-auto wd-home-table-scroll">
                    <table class="wd-data-table wd-home-table">
                        <caption>
                            {{
                                recent.title
                            }}
                        </caption>
                        <thead>
                            <tr>
                                <th
                                    v-for="(column, index) in recent.columns"
                                    :key="column"
                                    scope="col"
                                    :class="{ 'is-numeric': recent.rows[0]?.[index]?.numeric }"
                                >
                                    {{ column }}
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="(row, index) in recent.rows" :key="index">
                                <td
                                    v-for="(cell, column) in row"
                                    :key="column"
                                    :class="{ 'is-muted': cell.muted, 'is-numeric': cell.numeric }"
                                >
                                    <Link v-if="cell.href" :href="cell.href" class="wd-home-record">{{
                                        cell.text
                                    }}</Link>
                                    <span v-else-if="cell.stage" class="wd-home-pill"
                                        ><span
                                            class="wd-home-dot"
                                            :style="{ background: stageColors[cell.stage] }"
                                            aria-hidden="true"
                                        />{{ cell.text }}</span
                                    >
                                    <template v-else
                                        >{{ cell.text }}<StatusBadge v-if="cell.overdue" label="Overdue" tone="danger"
                                    /></template>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
                <EmptyState v-else title="Nothing here yet" :description="recent.empty" />
            </section>

            <section class="wd-home-card wd-home-activity-card" aria-labelledby="home-activity-title">
                <h2 id="home-activity-title">Recent activity</h2>
                <p class="wd-home-muted">
                    {{
                        brand
                            ? 'Registrations and shared-detail updates from your partners.'
                            : 'Changes and logged conversations across your leads in this workspace.'
                    }}
                </p>
                <div v-if="activity.length" id="home-activity-list">
                    <div v-for="day in activityDays" :key="day.label">
                        <h3 class="wd-home-activity-day">{{ day.label }}</h3>
                        <ol class="wd-home-activity">
                            <li v-for="item in day.rows" :key="item.id">
                                <span class="wd-home-activity-icon" :class="`is-${item.icon}`" aria-hidden="true"
                                    ><component :is="activityIcons[item.icon]" :size="14"
                                /></span>
                                <span class="wd-home-activity-text"
                                    ><Link :href="item.href" class="wd-home-record">{{ item.name }}</Link
                                    ><span class="wd-sr-only">: </span><span>{{ item.text }}</span></span
                                >
                                <time v-if="item.at" :datetime="item.at" class="wd-sr-only">{{
                                    dateTime(item.at)
                                }}</time>
                            </li>
                        </ol>
                    </div>
                    <button
                        v-if="activity.length > ACTIVITY_SHOWN"
                        type="button"
                        class="wd-home-link wd-home-more"
                        aria-controls="home-activity-list"
                        :aria-expanded="activityExpanded"
                        @click="activityExpanded = !activityExpanded"
                    >
                        {{ activityExpanded ? 'Show fewer' : `Show ${activity.length - ACTIVITY_SHOWN} more` }}
                    </button>
                </div>
                <EmptyState
                    v-else
                    title="No activity yet"
                    :description="
                        brand
                            ? 'Activity appears when partners register or update leads with you.'
                            : 'Activity appears as you add leads, change stages and log conversations.'
                    "
                />
            </section>
        </div>
    </div>
</template>
