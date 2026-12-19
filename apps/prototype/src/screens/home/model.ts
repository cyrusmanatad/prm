import { stages, type StageValue } from '@weavdash/ui/stage';
import { count, dayName, daysAgo, fullDate, money, moneyList, opening, shortDay, time } from './format';
import type { BrandHome, CreatorHome, ProfessionalHub, StageCount } from './types';

/** What both directions of Home show. They differ in order and weight, never in facts. */
export interface HomeModel {
    /** The state of the desk in one sentence, and where to start. */
    headline: string;
    start: string;
    queue: { groups: QueueGroup[]; more: Note[] };
    /** True but not urgent: one line and a place to go. */
    notes: Note[];
    pipeline: { title: string; stages: StageCount[]; summary: string; link: Note };
    relationships: { title: string; rows: Relationship[]; link: Note };
    lately: Relationship[];
    hub: Hub | null;
    /** The first steps of a workspace without records. */
    first: { title: string; text: string; steps: { title: string; text: string; link?: Note }[] } | null;
}

export interface Note {
    text: string;
    href: string;
    /** The part that is the link. Without it, the whole text is. */
    link?: string;
}

export interface QueueGroup {
    title: string;
    items: QueueItem[];
}

export interface QueueItem {
    id: string;
    name: string;
    href: string;
    detail: string;
    at: Date;
    when: string;
    late: boolean;
    step: string;
    /** A reminder is closed here. Every other step leads to the record. */
    reminder?: string;
    /** A due reminder or next action can move to a later day. */
    movable: boolean;
}

export interface Relationship {
    id: string;
    name: string;
    href: string;
    event: string;
    when: string;
    stage?: StageValue;
    facts?: string;
}

export interface Hub {
    plan: string;
    active: boolean;
    planText: string;
    usage: { label: string; used: number; limit: number; near: boolean }[];
    planLink: Note;
    money: { text: string; href: string }[] | null;
    exports: string[];
}

export interface Context {
    now: Date;
    canWrite: boolean;
    owner: boolean;
    professional: boolean;
    /** Queue items finished or moved on this page. */
    removed: ReadonlySet<string>;
    /** The address of a page, such as `leads/fernhollow`, in this workspace. */
    href: (page: string) => string;
}

const stageName = (value: string) => stages.find((stage) => stage.value === value)?.label ?? value;
const byTime = (a: { at: Date }, b: { at: Date }) => a.at.getTime() - b.at.getTime();

function dueText(at: Date, now: Date): string {
    const days = daysAgo(at, now);
    if (at >= now) return `${dayName(at, now)} ${time(at)}`;
    return days === 0 ? `Since ${time(at)}` : `${count(days, 'day')} late`;
}

/** "Good morning" belongs to the page; this says what is there. */
function creatorQueue({ tasks }: CreatorHome, { now, canWrite, professional, removed, href }: Context) {
    const leads = professional ? 'clients' : 'leads';
    const reminders = tasks.reminders.filter(({ id }) => !removed.has(id));
    const dueLeads = tasks.dueLeads.filter(({ id }) => !removed.has(id));
    const step = (text: string) => (canWrite ? text : 'Open');

    const due = [
        ...reminders.map((reminder): QueueItem => {
            const at = new Date(reminder.due_at);
            // A lead appears once, at its oldest date, with both things it waits for.
            const next = dueLeads.find(({ id }) => id === reminder.entry_id);
            const oldest = next && new Date(next.next_action_due) < at ? new Date(next.next_action_due) : at;
            return {
                id: reminder.id,
                name: reminder.lead ?? reminder.title,
                href: href(reminder.entry_id ? `${leads}/${reminder.entry_id}` : 'follow-ups'),
                detail: reminder.lead
                    ? `${reminder.title}${next ? '. Its next action is due too' : ''}`
                    : 'Reminder without a lead',
                at: oldest,
                when: dueText(oldest, now),
                late: oldest < now,
                step: step('Mark done'),
                reminder: canWrite ? reminder.title : undefined,
                movable: canWrite,
            };
        }),
        ...dueLeads
            .filter(({ id }) => !reminders.some(({ entry_id }) => entry_id === id))
            .map((lead): QueueItem => {
                const at = new Date(lead.next_action_due);
                return {
                    id: lead.id,
                    name: lead.name,
                    href: href(`${leads}/${lead.id}`),
                    detail: 'The next action is due',
                    at,
                    when: dueText(at, now),
                    late: at < now,
                    step: step('Open lead'),
                    movable: canWrite,
                };
            }),
    ].sort(byTime);

    const answers = [
        ...tasks.onboarding.map((request): QueueItem => {
            const at = request.submitted_at ? new Date(request.submitted_at) : now;
            return {
                id: request.id,
                name: request.lead,
                href: href(`onboarding/${request.id}`),
                detail: `Sent you the onboarding form “${request.label}”`,
                at,
                when: dayName(at, now),
                late: false,
                step: step('Review answers'),
                movable: false,
            };
        }),
        ...(tasks.approvals
            ? [
                  {
                      id: 'drafts',
                      name: count(tasks.approvals, 'follow-up draft'),
                      href: href('follow-ups'),
                      detail: 'Nothing is sent until you approve the exact text',
                      at: now,
                      when: 'Any time',
                      late: false,
                      step: 'Read drafts',
                      movable: false,
                  } satisfies QueueItem,
              ]
            : []),
    ].sort(byTime);

    const groups = [
        { title: 'Late', items: due.filter(({ late }) => late) },
        { title: 'Next 24 hours', items: due.filter(({ late }) => !late) },
        { title: 'Waiting for your answer', items: answers },
    ].filter(({ items }) => items.length);

    const hidden = [
        {
            total: tasks.reminderTotal - tasks.reminders.length,
            one: 'more reminder is due',
            many: 'more reminders are due',
            page: 'follow-ups',
        },
        {
            total: tasks.leadsDue - tasks.dueLeads.length,
            one: 'more lead has a next action due',
            many: 'more leads have a next action due',
            page: leads,
        },
    ].filter(({ total }) => total > 0);
    const total = groups.flatMap(({ items }) => items).length + hidden.reduce((sum, row) => sum + row.total, 0);
    return {
        groups,
        more: hidden.map(({ total, one, many, page }) => ({ text: count(total, one, many), href: href(page) })),
        total,
        oldest: due.find(({ late }) => late),
        first: due[0] ?? answers[0],
    };
}

export function creatorModel(home: CreatorHome, hub: ProfessionalHub | null, context: Context): HomeModel {
    const { now, canWrite, professional, href } = context;
    const { total, oldest, first: next, ...queue } = creatorQueue(home, context);
    const leads = professional ? 'clients' : 'leads';
    const lead = professional ? 'client lead' : 'lead';
    const presence = professional ? { page: 'portfolio', name: 'portfolio' } : { page: 'media-kit', name: 'media kit' };

    const relationships = home.recent.map((row): Relationship => {
        const last = home.activity.find(({ entry_id }) => entry_id === row.id);
        return {
            id: row.id,
            name: row.name,
            href: href(`${leads}/${row.id}`),
            stage: row.stage,
            event: last ? eventText(last) : 'Details updated',
            when: dayName(new Date(last?.occurred_at ?? row.updated_at), now),
            facts: money({ currency: row.currency, amount_minor: row.value_minor }),
        };
    });
    const { openLeads, openValue, partnerships } = home.metrics;
    const facts = [
        `${count(openLeads, `open ${lead}`)}${openValue.length ? ` worth ${moneyList(openValue)}` : ''}`,
        partnerships === null ? '' : count(partnerships, 'brand partnership'),
    ].filter(Boolean);

    return {
        headline: total
            ? `${opening(total)} ${total === 1 ? 'thing' : 'things'} ${canWrite ? (total === 1 ? 'needs you' : 'need you') : total === 1 ? 'is waiting' : 'are waiting'}`
            : 'Nothing is waiting for you',
        start: oldest
            ? `${canWrite ? 'Start with' : 'The oldest is'} ${oldest.name}: ${oldest.when.toLowerCase()}.`
            : next
              ? `Nothing is late. Next is ${next.name}.`
              : 'No reminder, next action, form or draft is due in the next 24 hours.',
        queue,
        notes: home.profilePublished
            ? []
            : [
                  {
                      text: `Your ${presence.name} is not published yet.`,
                      link: `Open ${presence.name}`,
                      href: href(presence.page),
                  },
              ],
        pipeline: {
            title: professional ? 'Client leads by stage' : 'Leads by stage',
            stages: home.stages,
            summary: `${facts.join('. ')}.`,
            link: { text: 'All leads', href: href(leads) },
        },
        relationships: {
            title: professional ? 'Clients you worked on last' : 'Brands you worked on last',
            rows: relationships,
            link: { text: 'All leads', href: href(leads) },
        },
        lately: home.activity.slice(0, 5).map((row) => ({
            id: row.id,
            name: row.name,
            href: href(`${leads}/${row.entry_id}`),
            event: eventText(row),
            when: dayName(new Date(row.occurred_at), now),
        })),
        hub: hub && hubModel(hub, context),
        first:
            home.stages.some((stage) => stage.count > 0) || total
                ? null
                : {
                      title: professional ? 'Start with one client' : 'Start with one brand',
                      text: professional
                          ? 'Add a client you are talking to. From then on, this page tells you what to do next.'
                          : 'Add a brand you are talking to. From then on, this page tells you what to do next.',
                      steps: [
                          {
                              title: professional ? 'Add your first client lead' : 'Add your first lead',
                              text: 'A name is enough. The value, the contact and the next action can follow.',
                              link: canWrite ? { text: `Add a ${lead}`, href: href(`${leads}/new`) } : undefined,
                          },
                          {
                              title: `Publish your ${presence.name}`,
                              text: 'One public page about your work, with a link that brings enquiries in as leads.',
                              link: { text: `Open ${presence.name}`, href: href(presence.page) },
                          },
                          {
                              title: 'Send the onboarding form',
                              text: 'When you agree to work together, one link collects the details you need.',
                          },
                      ],
                  },
    };
}

function eventText({ kind, body }: CreatorHome['activity'][number]): string {
    const change = /^Stage changed from (\S+) to (\S+)\.$/.exec(body);
    if (change) return `Moved from ${stageName(change[1] ?? '')} to ${stageName(change[2] ?? '')}`;
    return (
        { reply: 'Reply received', email: 'Email logged', call: 'Call logged', created: 'Added as a lead' }[kind] ??
        'Details updated'
    );
}

const RESOURCES: Record<string, string> = {
    pipeline_entries: 'Client leads',
    brand_contacts: 'Contacts',
    onboarding_requests: 'Onboarding requests',
};

/** What the Professional Hub shows today and Home does not: the plan with its limits, money and exports. */
function hubModel({ subscription, invoices, payments }: ProfessionalHub, { owner, href }: Context): Hub {
    const active = subscription.state === 'active';
    const ends = fullDate(new Date(subscription.plan.ends_at));
    return {
        plan: subscription.plan.name,
        active,
        planText: active ? `Runs until ${ends}` : `Ended on ${ends}`,
        usage: subscription.usage.map(({ resource, used, limit }) => ({
            label: RESOURCES[resource] ?? resource,
            used,
            limit,
            near: used / limit >= 0.8,
        })),
        planLink: { text: 'See the plan', href: href('settings') },
        money: invoices && [
            {
                text: `${count(invoices.drafts, 'invoice draft')}${invoices.dueWeek ? `, ${invoices.dueWeek} due this week` : ''}`,
                href: href('money'),
            },
            { text: `${count(payments ?? 0, 'payment')} recorded`, href: href('money') },
        ],
        exports: ['Leads', 'Contacts', 'Reminders', ...(owner ? ['Invoices', 'Payments'] : [])],
    };
}

const reward = ({ amount_minor, currency, reward_text }: BrandHome['awards'][number]) =>
    amount_minor && currency ? money({ currency, amount_minor }) : (reward_text ?? 'a reward');

export function brandModel(home: BrandHome, { now, canWrite, href }: Context): HomeModel {
    const step = (text: string) => (canWrite ? text : 'Open');
    const row = (item: Omit<QueueItem, 'when' | 'late' | 'movable'>): QueueItem => ({
        ...item,
        when: dayName(item.at, now),
        late: false,
        movable: false,
    });
    const decide = [
        ...home.awards
            .filter(({ state }) => state === 'pending')
            .map((award) =>
                row({
                    id: award.id,
                    name: award.partner_name,
                    href: href(`rewards/${award.id}`),
                    detail: `Claims ${lowerFirst(reward(award))} for ${count(award.lead_count, 'lead')}, from “${award.incentive_title}”`,
                    at: new Date(award.claimed_at),
                    step: step('Review claim'),
                }),
            ),
        ...home.setup.flatMap((partner) => {
            const common = { name: partner.partner_name, at: new Date(partner.updated_at) };
            const page = href(`setup-reviews/${partner.partnership_id}`);
            return [
                ...(partner.contract === 'submitted'
                    ? [
                          row({
                              ...common,
                              id: `contract-${partner.partnership_id}`,
                              href: page,
                              detail: 'Sent you a signed contract',
                              step: step('Check contract'),
                          }),
                      ]
                    : []),
                ...(partner.payout_changed
                    ? [
                          row({
                              ...common,
                              id: `payout-${partner.partnership_id}`,
                              href: page,
                              detail: 'Changed the payout method. Confirm it before you pay',
                              step: step('Confirm change'),
                          }),
                      ]
                    : []),
            ];
        }),
    ].sort(byTime);
    const deliver = home.awards
        .filter(({ state }) => state === 'approved')
        .map((award) =>
            row({
                id: award.id,
                name: award.partner_name,
                href: href(`rewards/${award.id}`),
                detail: `${reward(award)} from “${award.incentive_title}” is approved`,
                at: new Date(award.decided_at ?? award.claimed_at),
                step: step('Record delivery'),
            }),
        );
    const invitations = home.tasks.pendingInvitations;
    const { activePartners, leadsRegistered, registeredRecent } = home.metrics;
    const [oldest] = decide;

    return {
        headline: decide.length
            ? `${opening(decide.length)} ${decide.length === 1 ? 'decision is' : 'decisions are'} waiting`
            : 'No decision is waiting',
        start: oldest
            ? canWrite
                ? `${oldest.name} has waited longest, since ${shortDay(oldest.at)}.`
                : 'An owner or admin decides. You can read every request.'
            : 'New claims, signed contracts and payout changes appear here.',
        queue: {
            groups: [
                { title: canWrite ? 'Waiting for your decision' : 'Waiting for an owner or admin', items: decide },
                { title: 'Approved, not yet delivered', items: deliver },
            ].filter(({ items }) => items.length),
            more: [],
        },
        notes: invitations
            ? [
                  {
                      text: `${count(invitations, 'invitation is', 'invitations are')} not accepted yet.`,
                      link: 'See invitations',
                      href: href('partners'),
                  },
              ]
            : [],
        pipeline: {
            title: 'Registered leads by stage',
            stages: home.stages,
            summary: `${count(leadsRegistered, 'lead')} registered by your partners, ${registeredRecent} in the last 30 days.`,
            link: { text: 'All leads', href: href('leads') },
        },
        relationships: {
            title: 'Partners you heard from last',
            rows: home.partners.map((partner) => ({
                id: partner.id,
                name: partner.creator_name,
                href: href(`partners/${partner.id}`),
                event: partner.leads_total
                    ? `${count(partner.leads_total, 'lead')}${partner.leads_recent ? `, ${partner.leads_recent} in the last 30 days` : ''}`
                    : 'No lead registered yet',
                when: partner.shared_at
                    ? dayName(new Date(partner.shared_at), now)
                    : `Joined ${dayName(new Date(partner.accepted_at), now)}`,
            })),
            link: {
                text: activePartners === 1 ? 'All partners' : `All ${activePartners} partners`,
                href: href('partners'),
            },
        },
        lately: home.activity.map((entry) => ({
            id: entry.id,
            name: entry.display_name,
            href: href(`leads/${entry.id}`),
            event: `${entry.event === 'registered' ? 'Registered' : 'Updated'} by ${entry.partner_name}`,
            when: dayName(new Date(entry.shared_updated_at), now),
        })),
        hub: null,
        first: activePartners
            ? null
            : {
                  title: 'Start with one partner',
                  text: 'Invite a creator who already speaks for you. What they share with you collects here.',
                  steps: [
                      {
                          title: 'Invite your first partner',
                          text: 'By email, or with a join link that you can use again.',
                          link: canWrite ? { text: 'Invite a partner', href: href('partners/new') } : undefined,
                      },
                      {
                          title: 'Partners register their leads',
                          text: 'They choose which leads you see. Their private notes stay private.',
                      },
                      {
                          title: 'You decide on rewards',
                          text: 'Offer a reward, check each claim and record when you have delivered it.',
                      },
                  ],
              },
    };
}

const lowerFirst = (text: string) => text.replace(/^A /, 'a ');
