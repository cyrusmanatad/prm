import { shortDay } from '../shared/format';
import {
    currentSubmission,
    dateText,
    contractOf,
    dayOf,
    isOpen,
    payoutText,
    readinessOf,
    rewardText,
    CANCELLED,
    type Tab,
} from './model';
import type { Claim, Offer, Partnership, Programme, Setup } from './types';

/** One thing that the other side did or waits for, with the part of the record where it stands. */
export interface News {
    id: string;
    text: string;
    link: string;
    brand: string;
    tab: Tab;
}

const brandName = ({ brands }: Programme, id: string) => brands.find((row) => row.id === id)?.name ?? 'A Brand';

/** How long a decision stays news on Home. */
const FRESH = 7 * 86_400_000;

/** What a creator should know about its Brands: decisions of the last week, and what a Brand waits for. */
export function creatorNews(programme: Programme, workspace: string, now: Date): News[] {
    return programme.partnerships
        .filter((row) => row.workspace === workspace && !row.paused && !row.professional)
        .flatMap((at): News[] => {
            const brand = brandName(programme, at.brand_id);
            const place = { brand: at.brand_id };
            const decided = programme.claims
                .filter((claim) => {
                    // A delivery is news from its own day on, however long ago the approval was.
                    const day = claim.fulfilled_on ? dayOf(claim.fulfilled_on) : new Date(claim.decided_at ?? 0);
                    return claim.partnership_id === at.id && now.getTime() - day.getTime() < FRESH;
                })
                .map((claim) => ({
                    ...place,
                    id: claim.id,
                    tab: 'rewards' as const,
                    link: 'See the claim',
                    text: {
                        approved: `${brand} approved your claim for ${lower(rewardText(claim))}. It is not delivered yet.`,
                        fulfilled: `${brand} recorded ${lower(rewardText(claim))} as delivered.`,
                        rejected: `${brand} refused your claim for ${lower(rewardText(claim))} and says why.`,
                        pending: '',
                        cancelled: '',
                    }[claim.state],
                }));
            const setup = programme.setups.find((row) => row.partnership_id === at.id);
            return [...decided, ...(setup ? waitsFor(setup, brand, place.brand) : [])];
        });
}

const waitsFor = (setup: Setup, name: string, brand: string): News[] =>
    setup.template && contractOf(setup) === 'awaiting'
        ? [
              {
                  id: `contract-${setup.partnership_id}`,
                  brand,
                  tab: 'setup',
                  link: 'Open setup',
                  text: `${name} waits for your signed contract.`,
              },
          ]
        : contractOf(setup) === 'changes_requested'
          ? [
                {
                    id: `contract-${setup.partnership_id}`,
                    brand,
                    tab: 'setup',
                    link: 'See why',
                    text: `${name} asks for a new copy of your contract.`,
                },
            ]
          : [];

/** "A set of six plates" inside a sentence. */
export const lower = (text: string) => text.replace(/^(A|An|The) /, (word) => word.toLowerCase());

/** "€75 and a set of six plates are approved but not delivered.", or nothing. */
export function owedSentence(claims: Claim[]) {
    const owed = claims.filter(({ state }) => state === 'approved').map((claim) => lower(rewardText(claim)));
    if (!owed.length) return '';
    const text = new Intl.ListFormat('en-GB').format(owed);
    return `${text.charAt(0).toUpperCase()}${text.slice(1)} ${owed.length === 1 ? 'is' : 'are'} approved but not delivered.`;
}

export interface Task {
    id: string;
    title: string;
    detail: string;
    /** The button, for who may do it. */
    step: string;
    tab: Tab;
    /** The claim to open, on the side of the Brand. */
    claim?: string;
}

/** What waits in one partnership, for the side that looks at it. */
export function tasksOf(programme: Programme, at: Partnership, side: 'brand' | 'creator', now: Date): Task[] {
    if (at.paused) return [];
    const offerOf = (claim: Claim) => programme.offers.find(({ id }) => id === claim.offer_id);
    const claims = programme.claims.filter((row) => row.partnership_id === at.id);
    const setup = programme.setups.find((row) => row.partnership_id === at.id);
    if (side === 'brand') {
        const of = (state: Claim['state']) => claims.filter((row) => row.state === state);
        return [
            ...of('pending').map((claim): Task => ({
                id: claim.id,
                title: `Claims ${lower(rewardText(claim))}`,
                detail: `${offerOf(claim)?.title}, since ${shortDay(new Date(claim.claimed_at))}`,
                step: 'Review claim',
                tab: 'rewards',
                claim: claim.id,
            })),
            ...(setup && contractOf(setup) === 'submitted'
                ? [
                      {
                          id: 'contract',
                          title: 'Sent a signed contract',
                          detail: currentSubmission(setup)?.name ?? '',
                          step: 'Check contract',
                          tab: 'setup' as const,
                      },
                  ]
                : []),
            ...(setup?.payout_change
                ? [
                      {
                          id: 'payout',
                          title: 'Changed the payout method',
                          detail: 'Confirm it with them before you pay',
                          step: 'Confirm change',
                          tab: 'setup' as const,
                      },
                  ]
                : []),
            ...of('approved').map((claim): Task => ({
                id: claim.id,
                title: `${rewardText(claim)} is approved, not delivered`,
                detail: offerOf(claim)?.title ?? '',
                step: 'Record delivery',
                tab: 'rewards',
                claim: claim.id,
            })),
        ];
    }
    if (at.professional) return [];
    const ready = programme.offers.filter(
        (offer) => offer.audience.includes(at.id) && isOpen(offer, now) && readinessOf(offer, at.id, programme, now).ok,
    );
    return [
        ...(setup?.template && contractOf(setup) === 'changes_requested'
            ? [
                  {
                      id: 'contract',
                      title: 'Upload a new signed copy',
                      detail: currentSubmission(setup)?.reason ?? '',
                      step: 'Open setup',
                      tab: 'setup' as const,
                  },
              ]
            : setup?.template && contractOf(setup) === 'awaiting'
              ? [
                    {
                        id: 'contract',
                        title: 'Sign the contract',
                        detail: setup.template.name,
                        step: 'Open setup',
                        tab: 'setup' as const,
                    },
                ]
              : []),
        ...(setup && !setup.details_shared_at
            ? [
                  {
                      id: 'details',
                      title: 'Share your details',
                      detail: 'So that the Brand knows where to send contracts and rewards',
                      step: 'Open setup',
                      tab: 'setup' as const,
                  },
              ]
            : []),
        ...(setup && !setup.payout
            ? [
                  {
                      id: 'payout',
                      title: 'Choose a payout method',
                      detail: 'So that the Brand knows where to pay you',
                      step: 'Open setup',
                      tab: 'setup' as const,
                  },
              ]
            : []),
        ...ready.map((offer: Offer) => ({
            id: offer.id,
            title: `You can claim ${lower(rewardText(offer))}`,
            detail: `${offer.title}, until ${dateText(offer.ends_on!)}`,
            step: 'See the offer',
            tab: 'rewards' as const,
        })),
    ];
}

export interface PastEvent {
    id: string;
    at: string;
    title: string;
    text?: string;
    /** A page of this workspace. */
    page?: string;
    link?: string;
    /** A step of the partnership, not one lead. It has more weight on the thread. */
    big?: boolean;
}

/** What happened in one partnership, newest first. Both sides read the same events in their own words. */
export function eventsOf(programme: Programme, at: Partnership, side: 'brand' | 'creator'): PastEvent[] {
    const brand = side === 'brand';
    const partner = brand ? at.creator_name : 'You';
    const other = brand ? 'You' : brandName(programme, at.brand_id);
    const events: PastEvent[] = [{ id: 'start', at: at.accepted_at, title: 'The partnership began', big: true }];
    const leads = programme.shared.filter((row) => row.partnership_id === at.id);
    for (const lead of leads) {
        const page = brand
            ? lead.state === 'active'
                ? `leads/${lead.id}`
                : undefined
            : lead.source_id
              ? `${at.professional ? 'clients' : 'leads'}/${lead.source_id}`
              : undefined;
        if (lead.state === 'withdrawn' && brand) continue;
        events.push({
            id: `lead-${lead.id}`,
            at: lead.registered_at,
            title: brand ? `${partner} registered ${lead.display_name}` : `You shared ${lead.display_name}`,
            page: lead.state === 'active' ? page : undefined,
            link: lead.display_name,
        });
    }
    if (at.professional && !brand) return sorted(events);
    for (const campaign of programme.campaigns) {
        if (campaign.partnership_id !== at.id || !campaign.shared_at) continue;
        events.push({
            id: `campaign-${campaign.id}`,
            at: campaign.shared_at,
            title: `${other} shared the brief “${campaign.title}”`,
            page: brand ? `campaigns/${campaign.id}` : undefined,
            link: 'Open the brief',
            big: true,
        });
    }
    for (const claim of programme.claims) {
        if (claim.partnership_id !== at.id) continue;
        const reward = lower(rewardText(claim));
        const page = brand ? `rewards/${claim.id}` : undefined;
        events.push({
            id: `claim-${claim.id}`,
            at: claim.claimed_at,
            title: `${partner} claimed ${reward}`,
            // Gap: nothing says when a claim was cancelled, so it stands here and has no place of its own.
            text: claim.cancel_reason ? `Cancelled since then. ${CANCELLED[claim.cancel_reason]}` : undefined,
            page,
            link: 'Open the claim',
            big: true,
        });
        const decided = claim.decided_at;
        if (decided)
            events.push({
                id: `decided-${claim.id}`,
                at: decided,
                title: `${other} ${claim.state === 'rejected' ? 'refused the claim for' : 'approved'} ${reward}`,
                text: claim.decision_reason ?? undefined,
                page,
                link: 'Open the claim',
                big: true,
            });
        if (claim.fulfilled_on)
            events.push({
                id: `delivered-${claim.id}`,
                // Only a day is stored. It stands after the approval of the same day.
                at: `${claim.fulfilled_on}T23:00:00` > (decided ?? '') ? `${claim.fulfilled_on}T23:00:00` : decided!,
                title: `${brand ? 'You' : other} delivered ${reward}`,
                text: claim.reference ? `Reference: ${claim.reference}` : undefined,
                page,
                link: 'Open the claim',
                big: true,
            });
    }
    const setup = programme.setups.find((row) => row.partnership_id === at.id);
    if (setup) {
        if (setup.details_shared_at)
            events.push({ id: 'details', at: setup.details_shared_at, title: `${partner} shared contact details` });
        if (setup.payout && setup.payout_at)
            events.push({
                id: 'payout',
                at: setup.payout_at,
                title: `${partner} ${setup.payout_change ? 'changed the payout method to' : 'chose'} ${payoutText(setup.payout)}`,
            });
        for (const file of setup.submissions) {
            events.push({ id: file.id, at: file.created_at, title: `${partner} sent a signed contract` });
            if (file.decided_at)
                events.push({
                    id: `${file.id}-decided`,
                    at: file.decided_at,
                    title: file.reason ? `${other} asked for a new copy` : `${other} accepted the contract`,
                    text: file.reason ?? undefined,
                    big: !file.reason,
                });
        }
    }
    return sorted(events);
}

const sorted = (events: PastEvent[]) => events.sort((a, b) => b.at.localeCompare(a.at));

/** "2 to decide, 1 to deliver" */
