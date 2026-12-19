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
    /** Who moved last and how far each one has come, for the side of the page. */
    recent: { title: string; rows: Relationship[] };
    /** How many things are late, for a Home whose headline is not the queue. Empty when nothing is. */
    late: string;
    /** A plan limit that is nearly reached. Nothing more can be added beyond it. */
    limit: { text: string; link: Note } | null;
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
    /** What "Move to a later day" moves. */
    moves?: string;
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
    /** The role lets this person change records. */
    allowed: boolean;
    /** The subscription of a Professional has ended: everyone reads, nobody writes. */
    ended: boolean;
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

/** One word for the people a creator sells to: the navigation of a Professional says "Clients". */
const wordsFor = (professional: boolean) =>
    professional
        ? { page: 'clients', one: 'client', many: 'clients', All: 'Clients' }
        : { page: 'leads', one: 'lead', many: 'leads', All: 'Leads' };

/**
 * Everything that waits, in order. A reminder and the next action of the same lead have their own dates and are closed
 * apart from each other, so they are two rows.
 */
function creatorQueue(
    { tasks }: CreatorHome,
    hub: ProfessionalHub | null,
    { now, allowed, ended, professional, removed, href }: Context,
) {
    const canWrite = allowed && !ended;
    const lead = wordsFor(professional);
    const step = (text: string) => (canWrite ? text : 'Open');
    const left = <Item extends { id: string }>(items: Item[]) => items.filter(({ id }) => !removed.has(id));

    const due = [
        ...left(tasks.reminders).map((reminder): QueueItem => {
            const at = new Date(reminder.due_at);
            return {
                id: reminder.id,
                name: reminder.lead ?? reminder.title,
                href: href(reminder.entry_id ? `${lead.page}/${reminder.entry_id}` : 'follow-ups'),
                detail: reminder.lead ? reminder.title : `Reminder without a ${lead.one}`,
                at,
                when: dueText(at, now),
                late: at < now,
                step: step('Mark done'),
                ...(canWrite && { reminder: reminder.title, moves: `“${reminder.title}”` }),
            };
        }),
        ...left(tasks.dueLeads).map((row): QueueItem => {
            const at = new Date(row.next_action_due);
            return {
                id: row.id,
                name: row.name,
                href: href(`${lead.page}/${row.id}`),
                detail: 'The next action is due',
                at,
                when: dueText(at, now),
                late: at < now,
                step: step(`Open ${lead.one}`),
                ...(canWrite && { moves: `Next action of ${row.name}` }),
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
                when: request.submitted_at ? dayName(at, now) : 'No date',
                late: false,
                step: step('Review answers'),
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
                      step: step('Read drafts'),
                  } satisfies QueueItem,
              ]
            : []),
    ].sort(byTime);

    const invoices = hub?.invoices?.dueWeek ?? 0;
    const money: QueueItem[] = invoices
        ? [
              {
                  id: 'invoices',
                  name: count(invoices, 'invoice draft'),
                  href: href('money'),
                  detail: 'Due today or in the next six days. Money has the names and amounts',
                  at: now,
                  when: 'This week',
                  late: false,
                  step: 'Open Money',
              },
          ]
        : [];

    const groups = [
        { title: 'Late', items: due.filter(({ late }) => late) },
        { title: 'Next 24 hours', items: due.filter(({ late }) => !late) },
        { title: 'Due this week', items: money },
        { title: 'Waiting for your answer', items: answers },
    ].filter(({ items }) => items.length);

    const hiddenLeads = tasks.leadsDue - tasks.dueLeads.length;
    const hidden = [
        {
            total: tasks.reminderTotal - tasks.reminders.length,
            one: 'more reminder is due',
            many: 'more reminders are due',
            page: 'follow-ups',
        },
        {
            total: hiddenLeads,
            one: `more ${lead.one} has a next action due`,
            many: `more ${lead.many} have a next action due`,
            page: lead.page,
        },
        {
            total: tasks.onboardingTotal - tasks.onboarding.length,
            one: 'more onboarding form waits for your answer',
            many: 'more onboarding forms wait for your answer',
            page: 'onboarding',
        },
    ].filter(({ total }) => total > 0);
    // Reminders come oldest first: if one that is shown is not late, no hidden one is.
    const exact = tasks.reminderTotal === tasks.reminders.length || due.some(({ late, reminder }) => !late && reminder);
    const late = due.filter((item) => item.late).length + hiddenLeads;
    const total = groups.flatMap(({ items }) => items).length + hidden.reduce((sum, row) => sum + row.total, 0);
    return {
        groups,
        more: hidden.map(({ total, one, many, page }) => ({ text: count(total, one, many), href: href(page) })),
        total,
        late: late
            ? `${exact ? opening(late) : `At least ${late}`} ${late === 1 ? 'thing is' : 'things are'} late. `
            : '',
        oldest: due.find(({ late }) => late),
        first: due[0] ?? money[0] ?? answers[0],
    };
}

export function creatorModel(home: CreatorHome, hub: ProfessionalHub | null, context: Context): HomeModel {
    const { now, allowed, ended, professional, href } = context;
    const canWrite = allowed && !ended;
    const { total, late, oldest, first: next, ...queue } = creatorQueue(home, hub, context);
    const lead = wordsFor(professional);
    const presence = professional ? { page: 'portfolio', name: 'portfolio' } : { page: 'media-kit', name: 'media kit' };

    const relationships = home.recent.map((row): Relationship => {
        const last = home.activity.find(({ entry_id }) => entry_id === row.id);
        return {
            id: row.id,
            name: row.name,
            href: href(`${lead.page}/${row.id}`),
            stage: row.stage,
            event: last ? eventText(last) : 'Updated',
            when: dayName(new Date(last?.occurred_at ?? row.updated_at), now),
            facts: money({ currency: row.currency, amount_minor: row.value_minor }),
        };
    });
    const recentTitle = professional ? 'Clients, last change first' : 'Leads, last change first';
    const { openLeads, openValue, partnerships } = home.metrics;
    const facts = [
        `${count(openLeads, `open ${lead.one}`)}${openValue.length ? ` worth ${moneyList(openValue)}` : ''}`,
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
            title: `${lead.All} by stage`,
            stages: home.stages,
            summary: `${facts.join('. ')}.`,
            link: { text: `All ${lead.many}`, href: href(lead.page) },
        },
        relationships: {
            title: recentTitle,
            rows: relationships,
            link: { text: `All ${lead.many}`, href: href(lead.page) },
        },
        recent: { title: recentTitle, rows: relationships },
        late,
        limit: hub && !ended ? limitNote(hub, context) : null,
        hub: hub && hubModel(hub, context),
        first:
            home.stages.some((stage) => stage.count > 0) || total
                ? null
                : !allowed
                  ? {
                        title: 'Nothing here yet',
                        text: `Others in this workspace add the ${lead.many}. What they add appears here.`,
                        steps: [],
                    }
                  : {
                        title: professional ? 'Start with one client' : 'Start with one brand',
                        text: professional
                            ? 'Add a client you are talking to. From then on, this page tells you what to do next.'
                            : 'Add a brand you are talking to. From then on, this page tells you what to do next.',
                        steps: [
                            {
                                title: `Add your first ${lead.one}`,
                                text: 'A name is enough. The value, the contact and the next action can follow.',
                                link: canWrite
                                    ? { text: `Add a ${lead.one}`, href: href(`${lead.page}/new`) }
                                    : undefined,
                            },
                            {
                                title: `Publish your ${presence.name}`,
                                text: 'One public page about your work, with a link that brings new enquiries in.',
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
    const known: Record<string, string> = {
        note: 'Note logged',
        call: 'Call logged',
        email: 'Email logged',
        chat: 'Chat logged',
        reply: 'Reply received',
        created: 'Added',
        updated: 'Details updated',
        snoozed: 'Next action moved',
    };
    return known[kind] ?? 'Updated';
}

const RESOURCES: Record<string, string> = {
    pipeline_entries: 'Clients',
    brand_contacts: 'Contacts',
    onboarding_requests: 'Onboarding requests',
};

const isNear = ({ used, limit }: { used: number; limit: number }) => used / limit >= 0.8;

/** Near the top only while it matters: at a limit, nothing more can be added. */
function limitNote({ subscription }: ProfessionalHub, { href }: Context): HomeModel['limit'] {
    const near = subscription.usage.filter(isNear);
    if (!near.length) return null;
    const list = near.map(
        ({ resource, used, limit }) => `${used} of ${limit} ${(RESOURCES[resource] ?? resource).toLowerCase()}`,
    );
    return {
        text: `Your plan is nearly full: ${new Intl.ListFormat('en-GB').format(list)}.`,
        link: { text: 'See the plan', href: href('settings') },
    };
}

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
            near: isNear({ used, limit }),
        })),
        planLink: { text: 'See the plan', href: href('settings') },
        money: invoices && [
            { text: count(invoices.drafts, 'invoice draft'), href: href('money') },
            { text: `${count(payments ?? 0, 'payment')} recorded`, href: href('money') },
        ],
        exports: ['Clients', 'Contacts', 'Reminders', ...(owner ? ['Invoices', 'Payments'] : [])],
    };
}

const reward = ({ amount_minor, currency, reward_text }: BrandHome['awards'][number]) =>
    amount_minor && currency ? money({ currency, amount_minor }) : (reward_text ?? 'a reward');

export function brandModel(home: BrandHome, { now, allowed: canWrite, href }: Context): HomeModel {
    const step = (text: string) => (canWrite ? text : 'Open');
    const row = (item: Omit<QueueItem, 'when' | 'late'>): QueueItem => ({
        ...item,
        when: dayName(item.at, now),
        late: false,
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
            ? `${oldest.name} has waited longest, since ${shortDay(oldest.at)}.`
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
            title: 'Partners, last active first',
            rows: home.partners.map((partner) => ({
                id: partner.id,
                name: partner.creator_name,
                href: href(`partners/${partner.id}`),
                event: [
                    partner.last_active && LAST_ACTIVE[partner.last_active.kind],
                    partner.paused
                        ? 'Workspace paused'
                        : partner.leads_total
                          ? `${count(partner.leads_total, 'lead')}${partner.leads_30d ? `, ${partner.leads_30d} in the last 30 days` : ''}`
                          : 'No lead registered yet',
                ]
                    .filter(Boolean)
                    .join('. '),
                when: partner.last_active
                    ? dayName(new Date(partner.last_active.at), now)
                    : `Joined ${dayName(new Date(partner.accepted_at), now)}`,
            })),
            link: {
                text: activePartners === 1 ? 'All partners' : `All ${activePartners} partners`,
                href: href('partners'),
            },
        },
        recent: {
            title: 'Leads, last change first',
            rows: home.activity.slice(0, 5).map((entry) => ({
                id: entry.id,
                name: entry.display_name,
                href: href(`leads/${entry.id}`),
                stage: entry.stage,
                event: `${entry.event === 'registered' ? 'Registered' : 'Updated'} by ${entry.partner_name}`,
                when: dayName(new Date(entry.shared_updated_at), now),
            })),
        },
        late: '',
        limit: null,
        hub: null,
        first:
            activePartners || decide.length || deliver.length || invitations
                ? null
                : !canWrite
                  ? {
                        title: 'Nothing here yet',
                        text: 'An owner or admin invites the partners. What they share with you collects here.',
                        steps: [],
                    }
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

const LAST_ACTIVE = { signed_in: 'Signed in', lead_registered: 'Registered a lead', lead_updated: 'Updated a lead' };

const lowerFirst = (text: string) => text.replace(/^A /, 'a ');
