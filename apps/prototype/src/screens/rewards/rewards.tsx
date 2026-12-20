import { Badge } from '@weavdash/ui/badge';
import { Button } from '@weavdash/ui/button';
import { Status } from '@weavdash/ui/status';
import { Plus } from 'lucide-react';
import { AppLink } from '../../app/app-link';
import { count, moneyList, opening, shortDay } from '../shared/format';
import type { Desk } from '../programme/desk';
import {
    CLAIM_STATES,
    dateText,
    givenText,
    grantedOf,
    offerState,
    rewardText,
    ruleText,
    sumOf,
} from '../programme/model';
import { lower } from '../programme/news';
import { Choices, EmptyRow, PageHead, Row, Rows, Section } from '../programme/parts';
import type { Claim, Offer, Programme } from '../programme/types';

/** GET /brand/incentives has no figure for rewards that are not money, so they are counted. */
function owedText(claims: Claim[]) {
    const { money, others } = sumOf(claims);
    return [money.length ? moneyList(money) : '', others ? count(others, 'other reward') : '']
        .filter(Boolean)
        .join(' and ');
}

/** The claims that need someone, then the offers they come from. */
export function Rewards({
    desk,
    brand,
    show,
    onShow,
}: {
    desk: Desk;
    brand: string;
    show: 'open' | 'done';
    onShow: (show: 'open' | 'done') => void;
}) {
    const { programme, act, now, href } = desk;
    const offers = programme.offers.filter(({ brand_id }) => brand_id === brand);
    const claims = programme.claims.filter(({ offer_id }) => offers.some(({ id }) => id === offer_id));
    const pending = claims.filter(({ state }) => state === 'pending').sort(oldest);
    const approved = claims.filter(({ state }) => state === 'approved').sort(oldest);
    const decided = claims
        .filter(({ state }) => ['fulfilled', 'rejected', 'cancelled'].includes(state))
        .sort((a, b) => b.claimed_at.localeCompare(a.claimed_at));
    const open = [...pending, ...approved];
    const rows = show === 'open' ? open : decided;
    const order = { shared: 0, draft: 1, ended: 2 };
    const add = act && (
        <Button asChild variant={offers.length ? 'secondary' : 'primary'}>
            <AppLink href={href('rewards/new')}>
                <Plus aria-hidden="true" />
                Offer a reward
            </AppLink>
        </Button>
    );

    return (
        <>
            <PageHead title="Rewards" action={add}>
                {offers.length === 0
                    ? 'A reward thanks a partner for leads that reach a stage you choose.'
                    : `${
                          pending.length
                              ? `${opening(pending.length)} ${pending.length === 1 ? 'claim waits' : 'claims wait'} for a decision.`
                              : 'No claim waits for a decision.'
                      }${approved.length ? ` You still owe ${owedText(approved)}.` : ''}`}
            </PageHead>
            <div className="flex flex-col gap-10">
                <Section title="Claims">
                    <Choices
                        label="Which claims"
                        value={show}
                        onChange={onShow}
                        options={[
                            { value: 'open', label: 'Open', count: open.length },
                            { value: 'done', label: 'Closed', count: decided.length },
                        ]}
                    />
                    <Status>{`${count(rows.length, 'claim')} shown`}</Status>
                    {rows.length ? (
                        <Rows label="Claims">
                            {rows.map((claim) => (
                                <ClaimRow key={claim.id} claim={claim} programme={programme} href={href} />
                            ))}
                        </Rows>
                    ) : (
                        <EmptyRow>
                            {show === 'open'
                                ? 'Nothing to decide and nothing to deliver. New claims appear here.'
                                : 'No claim is closed yet.'}
                        </EmptyRow>
                    )}
                </Section>
                <Section title="Offers">
                    {offers.length ? (
                        <Rows label="Offers">
                            {offers
                                .sort((a, b) => order[a.state] - order[b.state])
                                .map((offer) => {
                                    const state = offerState(offer, now);
                                    return (
                                        <Row
                                            key={offer.id}
                                            id={offer.id}
                                            href={href(`rewards/${offer.id}`)}
                                            name={offer.title}
                                            detail={`${rewardText(offer)} for ${ruleText(offer)}`}
                                            state={<Badge variant={state.variant}>{state.label}</Badge>}
                                            when={<OfferUse offer={offer} claims={claims} />}
                                        />
                                    );
                                })}
                        </Rows>
                    ) : (
                        <EmptyRow>
                            {act
                                ? 'No offer yet. You write it as a draft first, and nobody sees it until you share it.'
                                : 'No offer yet. An owner or admin writes them.'}
                        </EmptyRow>
                    )}
                </Section>
            </div>
        </>
    );
}

const oldest = (a: Claim, b: Claim) => a.claimed_at.localeCompare(b.claimed_at);

function OfferUse({ offer, claims }: { offer: Offer; claims: Claim[] }) {
    if (offer.state === 'draft') return null;
    return (
        <span className="tabular-nums">
            {givenText(grantedOf(claims, offer.id).total, offer.cap_total)}
            {offer.state === 'shared' && offer.ends_on && `, until ${dateText(offer.ends_on)}`}
        </span>
    );
}

/** One claim in a list. `plain` leaves out the partner, on the record of that partner. */
export function ClaimRow({
    claim,
    programme,
    href,
    plain,
}: {
    claim: Claim;
    programme: Programme;
    href: Desk['href'];
    plain?: boolean;
}) {
    const offer = programme.offers.find(({ id }) => id === claim.offer_id);
    const partner = programme.partnerships.find(({ id }) => id === claim.partnership_id)?.creator_name;
    const state = CLAIM_STATES[claim.state];
    return (
        <Row
            id={claim.id}
            href={href(`rewards/${claim.id}`)}
            name={
                plain
                    ? rewardText(claim)
                    : `${partner ?? 'A former partner'} ${claim.state === 'pending' ? 'claims' : 'claimed'} ${lower(rewardText(claim))}`
            }
            detail={`${offer?.title}. ${count(claim.leads.length, 'lead')} behind it`}
            state={<Badge variant={state.variant}>{state.label}</Badge>}
            when={shortDay(new Date(claim.claimed_at))}
        />
    );
}
