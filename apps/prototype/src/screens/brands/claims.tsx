import { Badge } from '@weavdash/ui/badge';
import { Button } from '@weavdash/ui/button';
import { Checkbox } from '@weavdash/ui/checkbox';
import { cn } from '@weavdash/ui/cn';
import { Field } from '@weavdash/ui/field';
import { Stage } from '@weavdash/ui/stage';
import { Textarea } from '@weavdash/ui/textarea';
import { Check } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { afterDraw } from '../../app/save';
import { count, fullDate } from '../shared/format';
import type { Desk } from '../programme/desk';
import {
    CANCELLED,
    CLAIM_STATES,
    dateText,
    datesText,
    givenText,
    grantedOf,
    holds,
    offerState,
    onDay,
    readinessOf,
    rewardText,
    ruleText,
} from '../programme/model';
import { lower } from '../programme/news';
import { EmptyRow, focusOn, FormSheet, Section, useRound, useSave } from '../programme/parts';
import type { Claim, Offer, Partnership } from '../programme/types';

/** What a Brand offers this creator, and what became of each claim. Claims first: that is where an answer arrives. */
export function CreatorRewards({ partnership, brand, desk }: { partnership: Partnership; brand: string; desk: Desk }) {
    const { programme, now } = desk;
    // What can be claimed now comes first, what has ended last.
    const rank = (offer: Offer) =>
        readinessOf(offer, partnership.id, programme, now).ok ? 0 : offer.state === 'ended' ? 2 : 1;
    const claims = programme.claims
        .filter((row) => row.partnership_id === partnership.id)
        .sort((a, b) => b.claimed_at.localeCompare(a.claimed_at));
    // An offer is never sent to a partner as a draft.
    const offers = programme.offers
        .filter((row) => row.audience.includes(partnership.id) && row.state !== 'draft')
        .sort((a, b) => rank(a) - rank(b) || (b.shared_at ?? '').localeCompare(a.shared_at ?? ''));
    return (
        <div className="flex flex-col gap-10">
            {claims.length > 0 && (
                <Section title="Your claims" id="your-claims" level="h3">
                    <ul className="flex flex-col gap-3">
                        {claims.map((claim) => (
                            <ClaimProgress key={claim.id} {...{ claim, brand, desk }} />
                        ))}
                    </ul>
                </Section>
            )}
            <Section title="Offers" id="offers" level="h3">
                {offers.length ? (
                    <ul className="flex flex-col gap-3">
                        {offers.map((offer) => (
                            <OfferCard key={offer.id} {...{ offer, partnership, brand, desk, now }} />
                        ))}
                    </ul>
                ) : (
                    <EmptyRow>
                        {brand} offers you no reward now. Offers appear here when they are shared with you.
                    </EmptyRow>
                )}
            </Section>
        </div>
    );
}

function OfferCard({
    offer,
    partnership,
    brand,
    desk,
    now,
}: {
    offer: Offer;
    partnership: Partnership;
    brand: string;
    desk: Desk;
    now: Date;
}) {
    const { programme, act } = desk;
    const [claiming, setClaiming] = useState(false);
    const round = useRound(claiming);
    const title = useId();
    const key = `${partnership.id}/${offer.id}`;
    const { text, ok } = readinessOf(offer, partnership.id, programme, now);
    const state = offerState(offer, now);
    const campaign = programme.campaigns.find(({ id }) => id === offer.campaign_id);
    const { partner: given } = grantedOf(programme.claims, offer.id, partnership.id);
    return (
        <li
            data-offer={offer.id}
            aria-labelledby={title}
            className="rounded-lg border border-border bg-surface p-5 sm:p-6"
        >
            <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                <div className="min-w-0 flex-1 basis-64">
                    <h4 id={title} tabIndex={-1} className="rounded-sm text-base font-semibold wrap-anywhere">
                        {rewardText(offer)}
                        {state.label !== 'Open' && (
                            <Badge variant={state.variant} className="ml-2 align-middle">
                                {state.label}
                            </Badge>
                        )}
                    </h4>
                    <p className="text-sm text-foreground-soft">
                        {offer.title}. For {ruleText(offer)}
                        {campaign && `, from the campaign “${campaign.title}”`}.
                    </p>
                    <p className={cn('mt-2 text-sm font-medium', ok && 'text-success')}>{text}</p>
                </div>
                {act && ok && (
                    <Button
                        data-start={offer.id}
                        onClick={() => setClaiming(true)}
                        aria-label={`Claim ${lower(rewardText(offer))}`}
                    >
                        Claim
                    </Button>
                )}
            </div>
            {offer.terms && <p className="mt-3 max-w-prose text-sm wrap-anywhere whitespace-pre-line">{offer.terms}</p>}
            <p className="mt-3 text-sm text-foreground-muted">
                Claims accepted {datesText(offer)}. {givenText(given, offer.cap_per_partner)} to you.
            </p>
            {act && (ok || claiming) && (
                <ClaimSheet
                    key={`${round}-${key}`}
                    draftKey={key}
                    {...{ offer, partnership, brand, desk }}
                    open={claiming}
                    onOpenChange={setClaiming}
                />
            )}
        </li>
    );
}

/** What was chosen and typed and not sent. It is still there when the form opens again. */
const drafts = new Map<string, { chosen: string[]; note: string }>();

/** Chooses the leads that support a claim. Those that do not fit are shown with the reason. */
function ClaimSheet({
    offer,
    partnership,
    brand,
    desk,
    open,
    onOpenChange,
    draftKey,
}: {
    draftKey: string;
    offer: Offer;
    partnership: Partnership;
    brand: string;
    desk: Desk;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}) {
    const need = offer.leads_per_award;
    const { candidates } = readinessOf(offer, partnership.id, desk.programme, desk.now);
    const fitting = candidates.filter(({ eligible }) => eligible);
    const others = candidates.filter(({ eligible }) => !eligible);
    const [draft, setDraft] = useState(
        () =>
            drafts.get(draftKey) ?? {
                chosen: fitting.length === need ? fitting.map(({ lead }) => lead.id) : [],
                note: '',
            },
    );
    const { chosen, note } = draft;
    const change = (next: Partial<typeof draft>) => {
        const all = { ...draft, ...next };
        setDraft(all);
        drafts.set(draftKey, all);
    };
    const [error, setError] = useState('');
    const sending = useSave();
    const made = useRef('');
    // Someone else in the workspace can be faster. Their claim is what matters then, not why this one was refused.
    const theirs =
        sending.problem &&
        desk.programme.claims.find(
            (claim) =>
                claim.offer_id === offer.id &&
                holds(claim) &&
                claim.leads.some(({ registration_id }) => chosen.includes(registration_id)),
        );
    const save = theirs
        ? {
              ...sending,
              problem: {
                  kind: 'conflict' as const,
                  title: 'Someone else in your workspace has claimed this already',
                  text: `${brand} has that claim for ${lower(rewardText(theirs))}. Yours was not sent. Close this to see it.`,
              },
          }
        : sending;
    const reward = lower(rewardText(offer));
    // Someone else can use a lead meanwhile. It then no longer counts as chosen.
    const valid = chosen.filter((id) => fitting.some(({ lead }) => lead.id === id));

    return (
        <FormSheet
            {...{ open, onOpenChange, save }}
            title={`Claim ${reward}`}
            description={`${offer.title}, from ${brand}`}
            submit="Send claim"
            over={Boolean(theirs)}
            onSubmit={() => {
                if (valid.length !== need) {
                    setError(`Choose ${count(need, 'lead')}. You have chosen ${valid.length}.`);
                    focusOn('claim-leads');
                    return;
                }
                void save.run(
                    () => desk.act!.claim(offer.id, partnership.id, valid, note),
                    (id) => {
                        made.current = id;
                        drafts.delete(draftKey);
                        desk.say(`${brand} has your claim for ${reward}.`, 'You see the decision here and on Home.');
                        onOpenChange(false);
                    },
                );
            }}
            onCloseAutoFocus={(event) => {
                const claim = made.current || theirs?.id;
                if (theirs) drafts.delete(draftKey);
                // "Claim" can be gone now. The claim stands in the list above.
                event.preventDefault();
                afterDraw(() =>
                    document
                        .querySelector<HTMLElement>(
                            claim
                                ? `[data-claim="${claim}"] h4`
                                : `[data-start="${offer.id}"], [data-offer="${offer.id}"] h4`,
                        )
                        ?.focus(),
                );
            }}
        >
            <fieldset className="min-w-0">
                <legend id="claim-leads" tabIndex={-1} className="rounded-sm text-sm font-semibold">
                    Choose {ruleText(offer)}
                </legend>
                {error && (
                    <p role="alert" className="pt-1 text-sm text-danger">
                        {error}
                    </p>
                )}
                <ul className="mt-2 divide-y divide-border rounded-md border border-border">
                    {fitting.map(({ lead }) => (
                        <li key={lead.id} className="relative flex items-center gap-1 py-1 pr-3 pl-1">
                            <Checkbox
                                id={`claim-lead-${lead.id}`}
                                checked={valid.includes(lead.id)}
                                onCheckedChange={(on) => {
                                    setError('');
                                    change({
                                        chosen:
                                            on === true ? [...valid, lead.id] : valid.filter((id) => id !== lead.id),
                                    });
                                }}
                            />
                            <label
                                htmlFor={`claim-lead-${lead.id}`}
                                className="flex min-h-control min-w-0 flex-1 cursor-pointer flex-wrap items-center justify-between gap-x-3 text-sm"
                            >
                                <span className="font-semibold wrap-anywhere">{lead.display_name}</span>
                                <Stage stage={lead.stage} />
                            </label>
                        </li>
                    ))}
                </ul>
                {others.length > 0 && (
                    <div className="mt-4 text-sm">
                        <p className="text-foreground-muted">These do not fit</p>
                        <ul className="mt-1 flex flex-col gap-1.5">
                            {others.map(({ lead, reason }) => (
                                <li key={lead.id}>
                                    <span className="font-medium">{lead.display_name}</span>
                                    <span className="block text-foreground-soft">{reason}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </fieldset>
            <Field label={`Note for ${brand}`} hint="What helps them decide, such as how you introduced them.">
                <Textarea maxLength={1000} value={note} onChange={(event) => change({ note: event.target.value })} />
            </Field>
            <p className="text-sm text-foreground-muted">
                You cannot change a claim after you send it. {brand} decides, and delivers the reward outside WeavDash.
            </p>
        </FormSheet>
    );
}

/** Where a claim stands: three steps, or the point where it ended. */
function ClaimProgress({ claim, brand, desk }: { claim: Claim; brand: string; desk: Desk }) {
    const { programme, now } = desk;
    const offer = programme.offers.find(({ id }) => id === claim.offer_id);
    const state = CLAIM_STATES[claim.state];
    const title = useId();
    const names = claim.leads.map(
        ({ registration_id, lead_name }) =>
            programme.shared.find(({ id, state: shared }) => id === registration_id && shared === 'active')
                ?.display_name ?? lead_name,
    );
    const steps: [string, string | null][] = [
        ['Claimed', fullDate(new Date(claim.claimed_at))],
        [
            'Approved',
            claim.state === 'approved' || claim.state === 'fulfilled' ? fullDate(new Date(claim.decided_at!)) : null,
        ],
        ['Delivered', claim.fulfilled_on && dateText(claim.fulfilled_on)],
    ];
    const over = claim.state === 'rejected' || claim.state === 'cancelled';
    return (
        <li
            data-claim={claim.id}
            aria-labelledby={title}
            className="rounded-lg border border-border bg-surface px-5 py-4 sm:px-6"
        >
            <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
                <div className="min-w-0">
                    <h4 id={title} tabIndex={-1} className="rounded-sm text-base font-semibold wrap-anywhere">
                        {rewardText(claim)}
                    </h4>
                    <p className="text-sm wrap-anywhere text-foreground-soft">
                        {offer?.title}. For {new Intl.ListFormat('en-GB').format(names)}
                    </p>
                </div>
                <Badge variant={state.variant}>{state.label}</Badge>
            </div>
            {over ? (
                <div className="mt-3 text-sm">
                    <p>
                        {claim.state === 'rejected'
                            ? `${brand} refused it ${onDay(claim.decided_at!, now)}:`
                            : `${claim.cancel_reason ? CANCELLED[claim.cancel_reason] : ''}`}
                    </p>
                    {claim.decision_reason && (
                        <p className="mt-1 max-w-prose font-medium wrap-anywhere">{claim.decision_reason}</p>
                    )}
                    {claim.state === 'rejected' && (
                        <p className="mt-1 text-foreground-muted">The leads are free again for another claim.</p>
                    )}
                </div>
            ) : (
                <>
                    <ol className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
                        {steps.map(([name, at]) => (
                            <li key={name} className={cn('flex items-center gap-2', !at && 'text-foreground-muted')}>
                                <span
                                    aria-hidden="true"
                                    className={cn(
                                        'grid size-5 place-items-center rounded-full border-2',
                                        at ? 'border-success bg-success text-surface' : 'border-border-field',
                                    )}
                                >
                                    {at && <Check className="size-3" strokeWidth={3} />}
                                </span>
                                <span>
                                    <span className={at ? 'font-semibold' : ''}>{name}</span>
                                    {at ? ` ${at}` : <span className="sr-only"> not yet</span>}
                                </span>
                            </li>
                        ))}
                    </ol>
                    {claim.reference && (
                        <p className="mt-2 text-sm text-foreground-soft">
                            Reference from {brand}: {claim.reference}
                        </p>
                    )}
                    {claim.decision_reason && (
                        <p className="mt-2 max-w-prose text-sm wrap-anywhere">
                            <span className="text-foreground-muted">
                                {claim.state === 'pending' ? `${brand} took the approval back: ` : `Why this amount: `}
                            </span>
                            {claim.decision_reason}
                        </p>
                    )}
                </>
            )}
        </li>
    );
}
