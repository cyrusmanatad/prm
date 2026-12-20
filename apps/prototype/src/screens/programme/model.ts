import { stages, type StageValue } from '@weavdash/ui/stage';
import { stageName } from '../shared/events';
import { count, dayName, fullDate, money, type Money } from '../shared/format';
import type { Registration } from '../leads/types';
import type {
    Claim,
    ClaimState,
    ContractState,
    Offer,
    OfferTerms,
    Partnership,
    PayoutMethod,
    Programme,
    Reward,
    Setup,
    SharedLead,
} from './types';

/* The rules and words that both sides share. Nothing here knows React or the store. */

const ORDER: StageValue[] = ['lead', 'pitched', 'negotiating', 'onboarded', 'active', 'repeat-client'];
/** Stages that an offer can ask for. */
export const RULE_STAGES = stages.filter(({ value }) => ORDER.includes(value) && value !== 'lead');
/** Whether a stage is as far as the rule asks, or further. Lost never is. */
export const meets = (stage: StageValue, rule: StageValue) =>
    ORDER.includes(stage) && ORDER.indexOf(stage) >= ORDER.indexOf(rule);

/** A date without a time, from the server or from a date field. */
export const dayOf = (date: string) => new Date(`${date.slice(0, 10)}T00:00:00`);
export const dateText = (date: string) => fullDate(dayOf(date));
export const isoDay = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

// ----- Rewards ------------------------------------------------------------------------------

export const REWARD_TYPES = { cash: 'Money', non_cash: 'Something else', percent: 'A percentage' } as const;

export const rewardText = (reward: Partial<Pick<Reward, 'reward_text' | 'amount_minor' | 'currency'>> | RewardLike) =>
    reward.amount_minor && reward.currency
        ? money({ amount_minor: reward.amount_minor, currency: reward.currency })
        : (reward.reward_text ?? 'Reward not described yet');
interface RewardLike {
    amount_minor: string | null;
    currency: string | null;
    reward_text: string | null;
}

/** What has to happen for one reward: "2 registered leads that reach Pitched or later". */
export function ruleText({ leads_per_award, rule_stage }: Pick<OfferTerms, 'leads_per_award' | 'rule_stage'>) {
    return leads_per_award === 1
        ? `one registered lead that reaches ${stageName(rule_stage)} or later`
        : `${leads_per_award} registered leads that reach ${stageName(rule_stage)} or later`;
}

export const datesText = ({ starts_on, ends_on }: Pick<OfferTerms, 'starts_on' | 'ends_on'>) =>
    starts_on && ends_on ? `${dateText(starts_on)} to ${dateText(ends_on)}` : 'No dates yet';

export const OFFER_STATES = {
    draft: { label: 'Draft', variant: 'neutral' },
    shared: { label: 'Open', variant: 'success' },
    ended: { label: 'Ended', variant: 'neutral' },
} as const;

/** Open for claims today. A shared offer can be before or after its dates. */
export const isOpen = ({ state, starts_on, ends_on }: Offer, now: Date) =>
    state === 'shared' && Boolean(starts_on && ends_on) && isoDay(now) >= starts_on! && isoDay(now) <= ends_on!;

export function offerState(offer: Offer, now: Date): { label: string; variant: 'neutral' | 'success' | 'warning' } {
    if (offer.state !== 'shared' || isOpen(offer, now)) return OFFER_STATES[offer.state];
    return isoDay(now) < (offer.starts_on ?? '')
        ? { label: 'Starts later', variant: 'neutral' }
        : { label: 'Dates are over', variant: 'neutral' };
}

export const CLAIM_STATES: Record<
    ClaimState,
    { label: string; variant: 'warning' | 'accent' | 'success' | 'neutral' }
> = {
    pending: { label: 'Waiting for a decision', variant: 'warning' },
    approved: { label: 'Approved, not delivered', variant: 'accent' },
    fulfilled: { label: 'Delivered', variant: 'success' },
    rejected: { label: 'Refused', variant: 'neutral' },
    cancelled: { label: 'Cancelled', variant: 'neutral' },
};
export const CANCELLED = {
    withdrawn: 'A lead behind it is no longer shared.',
    source_deleted: 'A lead behind it was deleted.',
    partnership_ended: 'The partnership ended.',
};

/** Inside a sentence: "today", "yesterday" or "on Fri 11 Dec". */
export function onDay(date: string, now: Date) {
    const day = dayName(new Date(date), now);
    return ['Today', 'Yesterday'].includes(day) ? day.toLowerCase() : `on ${day}`;
}

const granted = ({ state }: Claim) => state === 'approved' || state === 'fulfilled';
/** A claim that still holds its leads: they cannot support a second one for the same offer. */
export const holds = (claim: Claim) => claim.state === 'pending' || granted(claim);

/** How often an offer was awarded: to one partner, and to all of them together. */
export function grantedOf(claims: Claim[], offer: string, partnership?: string) {
    const rows = claims.filter((claim) => claim.offer_id === offer && granted(claim));
    return { total: rows.length, partner: rows.filter((claim) => claim.partnership_id === partnership).length };
}

const full = (number: number, cap: number | null) => cap !== null && number >= cap;
export const capText = (cap: number | null) => (cap === null ? 'No limit' : `${cap} at most`);
export const givenText = (given: number, cap: number | null) =>
    cap === null ? `${given} given, no limit` : `${given} of ${cap} given`;
/** Whether one more approval would go over a limit. */
export const capReached = (claims: Claim[], offer: Offer, partnership: string) => {
    const { total, partner } = grantedOf(claims, offer.id, partnership);
    return full(partner, offer.cap_per_partner) || full(total, offer.cap_total);
};

export interface Candidate {
    lead: SharedLead;
    eligible: boolean;
    /** Why it cannot be used, in words. */
    reason: string;
}

/** The leads of one partnership, seen from an offer: which can support a claim, and why the others cannot. */
export function candidatesOf(offer: Offer, partnership: string, { shared, claims }: Programme): Candidate[] {
    const used = new Set(
        claims.filter((claim) => claim.offer_id === offer.id && holds(claim)).flatMap((claim) => claim.leads),
    );
    const usedIds = new Set([...used].map(({ registration_id }) => registration_id));
    return shared
        .filter((lead) => lead.partnership_id === partnership && lead.state === 'active' && lead.stage !== 'lost')
        .map((lead) => {
            const reason = usedIds.has(lead.id)
                ? 'Already supports a claim for this offer'
                : offer.campaign_id && lead.campaign?.id !== offer.campaign_id
                  ? 'Not linked to the campaign of this offer'
                  : !meets(lead.stage, offer.rule_stage)
                    ? `Has not reached ${stageName(offer.rule_stage)}`
                    : '';
            return { lead, reason, eligible: !reason };
        })
        .sort(
            (a, b) => Number(b.eligible) - Number(a.eligible) || a.lead.display_name.localeCompare(b.lead.display_name),
        );
}

/** Whether a partner can claim now, and if not, what is missing. The same order as Laravel checks it. */
export function readinessOf(offer: Offer, partnership: string, programme: Programme, now: Date) {
    const candidates = candidatesOf(offer, partnership, programme);
    const ready = candidates.filter(({ eligible }) => eligible).length;
    const open = programme.claims.filter(
        (claim) => claim.offer_id === offer.id && claim.partnership_id === partnership && holds(claim),
    ).length;
    const need = offer.leads_per_award;
    // A partner may hold as many claims as its own limit, also while they wait. Only granted ones use up the total.
    const own = full(open, offer.cap_per_partner);
    const room = !full(grantedOf(programme.claims, offer.id).total, offer.cap_total);
    const text = !isOpen(offer, now)
        ? offer.state === 'ended'
            ? 'This offer has ended. You can no longer claim it.'
            : isoDay(now) < (offer.starts_on ?? '')
              ? `You can claim it from ${dateText(offer.starts_on!)}.`
              : `You could claim it until ${dateText(offer.ends_on!)}.`
        : own
          ? 'You have claimed it as often as it can be claimed.'
          : !room
            ? 'Every reward of this offer is given away.'
            : ready >= need
              ? `You have ${count(ready, 'lead')} that ${ready === 1 ? 'meets' : 'meet'} the rule.`
              : ready
                ? `${ready} of ${need} leads is ready.`
                : `No shared lead has reached this yet.`;
    return {
        candidates,
        ready,
        text,
        ok: isOpen(offer, now) && !own && room && ready >= need,
    };
}

/** Days between the registration of a lead and its link to a campaign, if that is late enough to ask about it. */
export function lateLink({ registered_at, campaign }: Registration) {
    if (!campaign) return 0;
    const days = Math.floor((new Date(campaign.linked_at).getTime() - new Date(registered_at).getTime()) / 86_400_000);
    return days > 7 ? days : 0;
}

/** Exact sums for each currency. Rewards that are not money are only counted. */
export function sumOf(claims: Claim[]): { money: Money[]; others: number } {
    const sums = new Map<string, bigint>();
    let others = 0;
    for (const { amount_minor, currency } of claims) {
        if (amount_minor && currency) sums.set(currency, (sums.get(currency) ?? 0n) + BigInt(amount_minor));
        else others += 1;
    }
    return {
        money: [...sums]
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([currency, sum]) => ({ currency, amount_minor: String(sum) })),
        others,
    };
}

// ----- Setup --------------------------------------------------------------------------------

export const PAYOUT_KINDS = { bank: 'Bank transfer', gcash: 'GCash', maya: 'Maya', paypal: 'PayPal' } as const;
export const payoutText = (payout: PayoutMethod) =>
    `${payout.kind === 'bank' ? payout.bank_name : PAYOUT_KINDS[payout.kind]} ${payout.masked}`;

/** The newest file that counts. A replaced one stays only in the history. */
export const currentSubmission = ({ submissions }: Setup) => submissions.find(({ state }) => state !== 'superseded');
export const contractOf = (setup: Setup): ContractState =>
    (currentSubmission(setup)?.state as ContractState) ?? 'awaiting';

export const CONTRACT_STATES: Record<
    ContractState,
    { label: string; variant: 'neutral' | 'warning' | 'success' | 'danger' }
> = {
    awaiting: { label: 'Not signed yet', variant: 'neutral' },
    submitted: { label: 'Signed, to check', variant: 'warning' },
    changes_requested: { label: 'New copy asked for', variant: 'neutral' },
    accepted: { label: 'Accepted', variant: 'success' },
};

/** The three steps of a setup. Without a template nothing can be signed, so the setup stays open, as in Laravel. */
export const stepsOf = (setup: Setup) => ({
    details: Boolean(setup.details_shared_at),
    payout: Boolean(setup.payout),
    contract: contractOf(setup) === 'accepted',
});
export const needsReview = (setup: Setup) => contractOf(setup) === 'submitted' || setup.payout_change !== null;
export const isComplete = (setup: Setup) => Object.values(stepsOf(setup)).every(Boolean);

export const fileSize = (bytes: number) =>
    bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`;

// ----- Roster -------------------------------------------------------------------------------

const MONTH = 30 * 86_400_000;
export interface RosterRow extends Partnership {
    /** Null while the partnership is paused: Laravel sends no figures then. */
    leads_total: number | null;
    leads_30d: number | null;
    last_active: { at: string; kind: 'signed_in' | 'lead_registered' | 'lead_updated' } | null;
}

/** GET /brand: the partners of a Brand with their figures. */
export function rosterOf(programme: Programme, brand: string, now: Date): RosterRow[] {
    const leads = new Map<string, SharedLead[]>();
    for (const lead of programme.shared) {
        if (lead.state === 'active') leads.set(lead.partnership_id, [...(leads.get(lead.partnership_id) ?? []), lead]);
    }
    return programme.partnerships
        .filter(({ brand_id }) => brand_id === brand)
        .map((row) => {
            const own = leads.get(row.id) ?? [];
            const latest = [...own].sort((a, b) => b.shared_updated_at.localeCompare(a.shared_updated_at))[0];
            const last_active =
                latest && latest.shared_updated_at > (row.signed_in_at ?? '')
                    ? { at: latest.shared_updated_at, kind: `lead_${latest.event}` as const }
                    : row.signed_in_at
                      ? { at: row.signed_in_at, kind: 'signed_in' as const }
                      : null;
            return row.paused
                ? { ...row, leads_total: null, leads_30d: null, last_active: null }
                : {
                      ...row,
                      leads_total: own.length,
                      leads_30d: own.filter(
                          ({ registered_at }) => now.getTime() - new Date(registered_at).getTime() <= MONTH,
                      ).length,
                      last_active,
                  };
        });
}

export const ROSTER_SORTS = {
    last_active: 'Last active first',
    name: 'Name, A to Z',
    since: 'Newest partner first',
    leads: 'Most leads first',
} as const;
export type RosterSort = keyof typeof ROSTER_SORTS;

const COMPARE: Record<RosterSort, (a: RosterRow, b: RosterRow) => number> = {
    last_active: (a, b) =>
        Number(a.paused) - Number(b.paused) || (b.last_active?.at ?? '').localeCompare(a.last_active?.at ?? ''),
    name: () => 0,
    since: (a, b) => b.accepted_at.localeCompare(a.accepted_at),
    leads: (a, b) => (b.leads_total ?? -1) - (a.leads_total ?? -1),
};
export function listRoster(rows: RosterRow[], { q, order }: { q: string; order: RosterSort }) {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return rows
        .filter(({ creator_name }) => words.every((word) => creator_name.toLowerCase().includes(word)))
        .sort((a, b) => COMPARE[order](a, b) || a.creator_name.localeCompare(b.creator_name));
}

export const ACTIVE = {
    signed_in: 'Signed in',
    lead_registered: 'Registered a lead',
    lead_updated: 'Updated a lead',
} as const;

// ----- Address ------------------------------------------------------------------------------

export const TABS = ['overview', 'leads', 'campaigns', 'rewards', 'setup'] as const;
export type Tab = (typeof TABS)[number];
export interface PartSearch {
    /** The open part of a partner record. */
    tab?: Tab;
    /** Which rows of a list are shown. */
    show?: string;
    order?: RosterSort;
}
const SHOWS = ['open', 'done', 'all', 'drafts', 'ended', 'progress', 'review', 'shared', 'not-shared'];

/** Keeps what these screens know. The first choice is the default and has no place in the address. */
export function partSearch({ tab, show, order }: Record<string, unknown>): PartSearch {
    return {
        ...(TABS.includes(tab as Tab) && tab !== 'overview' && { tab: tab as Tab }),
        ...(SHOWS.includes(show as string) && { show: show as string }),
        ...(typeof order === 'string' &&
            order !== 'last_active' &&
            order in ROSTER_SORTS && { order: order as RosterSort }),
    };
}

/** An address with more in its query. */
export const withParams = (address: string, params: Record<string, string | undefined>) => {
    const query = new URLSearchParams(Object.entries(params).filter((entry): entry is [string, string] => !!entry[1]));
    return query.size ? `${address}${address.includes('?') ? '&' : '?'}${query.toString()}` : address;
};
