import { Badge } from '@weavdash/ui/badge';
import { Button } from '@weavdash/ui/button';
import { cn } from '@weavdash/ui/cn';
import { ConfirmDialog } from '@weavdash/ui/confirm-dialog';
import { Field } from '@weavdash/ui/field';
import { Input } from '@weavdash/ui/input';
import { Notice } from '@weavdash/ui/notice';
import { Stage } from '@weavdash/ui/stage';
import { Textarea } from '@weavdash/ui/textarea';
import { Check, TriangleAlert } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { afterDraw } from '../../app/save';
import { fromMinor, toMinor } from '../leads/model';
import { stageName } from '../shared/events';
import { count, fullDate, money } from '../shared/format';
import { TextLink } from '../shared/text-link';
import type { Desk } from '../programme/desk';
import {
    CANCELLED,
    CLAIM_STATES,
    dateText,
    datesText,
    givenText,
    grantedOf,
    isoDay,
    lateLink,
    meets,
    onDay,
    payoutText,
    rewardText,
    ruleText,
} from '../programme/model';
import { lower } from '../programme/news';
import { EventThread } from '../programme/event-thread';
import { Facts, focusOn, notDone, Quiet, REASON_HINT, SaveState, tooLong, useSave } from '../programme/parts';
import type { Outcome } from '../leads/types';
import type { Claim, Offer, SharedLead } from '../programme/types';

const DECISION = 'claim-decision';
/** The controls of a decision go away with it, so the focus goes to the title of their part. */
const toDecision = () => afterDraw(() => focusOn(DECISION));

/** One claim with its evidence beside the decision: what the offer asks, the leads behind it and what was given before. */
export function ClaimRecord({ claim, offer, desk }: { claim: Claim; offer: Offer; desk: Desk }) {
    const { programme, now, href } = desk;
    const partner = programme.partnerships.find(({ id }) => id === claim.partnership_id);
    const name = partner?.creator_name ?? 'A former partner';
    const state = CLAIM_STATES[claim.state];
    return (
        <>
            <header className="mb-6 md:mb-8">
                <h1 tabIndex={-1} className="wrap-anywhere outline-none">
                    {rewardText(claim)} for {name}
                </h1>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                    <Badge variant={state.variant}>{state.label}</Badge>
                    <span className="text-foreground-soft">Claimed {onDay(claim.claimed_at, now)}</span>
                    <TextLink href={href(`rewards/${offer.id}`)}>{offer.title}</TextLink>
                </div>
            </header>
            <div className="grid items-start gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_18rem] lg:grid-rows-[auto_1fr] xl:grid-cols-[minmax(0,1fr)_20rem]">
                <div className="min-w-0">
                    <Evidence {...{ claim, offer, name, desk }} />
                </div>
                <div className="flex min-w-0 flex-col gap-8 lg:sticky lg:top-32 lg:row-span-2">
                    <Decision {...{ claim, offer, name, desk }} />
                </div>
                <div className="min-w-0 rounded-lg border border-border bg-surface">
                    <EventThread title="What happened" events={claimEvents(claim, name)} now={now} href={href} />
                </div>
            </div>
        </>
    );
}

/** What speaks for the claim, all of it on one page. */
function Evidence({ claim, offer, name, desk }: { claim: Claim; offer: Offer; name: string; desk: Desk }) {
    const { programme, href } = desk;
    const granted = grantedOf(programme.claims, offer.id, claim.partnership_id);
    const campaign = programme.campaigns.find(({ id }) => id === offer.campaign_id);
    const rows = claim.leads.map((cited) => ({
        cited,
        // Once it is no longer shared, only the name and stage of the claim are left.
        lead: programme.shared.find(({ id, state }) => id === cited.registration_id && state === 'active'),
    }));
    const open = claim.state === 'pending';
    return (
        <section aria-labelledby="evidence" className="rounded-lg border border-border bg-surface">
            <div className="px-5 pt-5 sm:px-6">
                <h2 id="evidence" className="text-lg">
                    {count(rows.length, 'lead')} behind this claim
                </h2>
                <p className="mt-1 text-sm text-foreground-soft">
                    The offer asks for {ruleText(offer)}
                    {campaign && `, from the campaign “${campaign.title}”`}.
                </p>
            </div>
            <ul className="mt-3 divide-y divide-border border-t border-border">
                {rows.map(({ lead, cited }) =>
                    lead ? (
                        <VisibleLead key={lead.id} {...{ lead, offer, open, href }} before={cited.stage_at_claim} />
                    ) : (
                        <li
                            key={cited.registration_id}
                            className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 px-5 py-3.5 sm:px-6"
                        >
                            <div className="min-w-0 flex-1 basis-56">
                                <p className="font-semibold wrap-anywhere">{cited.lead_name}</p>
                                <p className="text-sm text-foreground-muted">No longer shared with you.</p>
                            </div>
                            <div className="basis-full text-sm sm:basis-auto sm:text-right">
                                <Stage stage={cited.stage_at_claim} className="font-semibold" />
                                <p className="text-foreground-soft">When it was claimed</p>
                            </div>
                        </li>
                    ),
                )}
            </ul>
            {claim.note && (
                <div className="border-t border-border px-5 py-4 sm:px-6">
                    <h3 className="font-sans text-sm text-foreground-soft">What {name} writes</h3>
                    <p className="mt-1 max-w-prose wrap-anywhere whitespace-pre-line">{claim.note}</p>
                </div>
            )}
            <div className="border-t border-border px-5 py-4 sm:px-6">
                <Facts
                    rows={[
                        ['Offered for each claim', rewardText(offer)],
                        ['Claims accepted', datesText(offer)],
                        [`To ${name} from this offer`, givenText(granted.partner, offer.cap_per_partner)],
                        ['To all partners', givenText(granted.total, offer.cap_total)],
                    ]}
                />
            </div>
        </section>
    );
}

function VisibleLead({
    lead,
    before,
    offer,
    open,
    href,
}: {
    lead: SharedLead;
    /** The stage at the claim. */
    before: SharedLead['stage'];
    offer: Offer;
    open: boolean;
    href: Desk['href'];
}) {
    const fits = meets(lead.stage, offer.rule_stage);
    const late = offer.campaign_id ? lateLink(lead) : 0;
    return (
        <li className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 px-5 py-3.5 sm:px-6">
            <div className="min-w-0 flex-1 basis-56">
                <TextLink href={href(`leads/${lead.id}`)} className="-my-2 text-base">
                    {lead.display_name}
                </TextLink>
                {lead.summary && <p className="max-w-prose text-sm wrap-anywhere">{lead.summary}</p>}
                <p className="mt-0.5 text-sm text-foreground-soft">
                    Registered {fullDate(new Date(lead.registered_at))}
                    {lead.campaign && `. Linked to “${lead.campaign.title}”`}
                    {late > 0 && `, ${count(late, 'day')} after it was registered`}.
                </p>
            </div>
            <div className="basis-full text-sm sm:basis-auto sm:text-right">
                <Stage stage={lead.stage} className="font-semibold" />
                <p className="text-foreground-soft">
                    {lead.stage === before ? 'Since before the claim' : `${stageName(before)} when it was claimed`}
                </p>
                {open && (
                    <p
                        className={cn(
                            'mt-1 flex items-center gap-1.5 font-medium sm:justify-end',
                            fits ? 'text-success' : 'text-warning',
                        )}
                    >
                        {fits ? (
                            <Check aria-hidden="true" className="size-4" />
                        ) : (
                            <TriangleAlert aria-hidden="true" className="size-4" />
                        )}
                        {fits ? 'Meets the rule' : `No longer at ${stageName(offer.rule_stage)} or later`}
                    </p>
                )}
            </div>
        </li>
    );
}

function Decision({ claim, offer, name, desk }: { claim: Claim; offer: Offer; name: string; desk: Desk }) {
    const { act } = desk;
    // The questions stay here, so that a conflict which takes their button away does not take them along.
    const [asking, setAsking] = useState<'refuse' | 'reopen' | null>(null);
    const [unsent, setUnsent] = useState('');
    const decide = async (work: () => Promise<Outcome>, reason: string, done: string, what: string) => {
        const long = tooLong(reason);
        if (long) return long;
        const outcome = await work();
        if (outcome.ok) desk.say(done);
        setUnsent(!outcome.ok && outcome.problem === 'conflict' ? reason : '');
        return notDone(outcome, what);
    };
    const questionOf = (button: string) => ({
        onOpenChange: (open: boolean) => !open && setAsking(null),
        reason: { label: 'Reason', hint: `${name} reads exactly this text. ${REASON_HINT}`, required: true },
        onCloseAutoFocus: (event: Event) => {
            event.preventDefault();
            // After a conflict another decision can stand here, with other buttons.
            const found = document.querySelector<HTMLElement>(button);
            if (found) found.focus();
            else focusOn(DECISION);
        },
    });
    const titles = {
        pending: act ? 'Your decision' : 'Waiting for a decision',
        approved: 'Approved, not delivered yet',
        fulfilled: 'Delivered',
        rejected: 'Refused',
        cancelled: 'Cancelled',
    };
    const decided = claim.decided_at && fullDate(new Date(claim.decided_at));
    return (
        <section
            aria-labelledby={DECISION}
            className={cn('rounded-lg border bg-surface p-5 sm:p-6', act ? 'border-border-control' : 'border-border')}
        >
            <h2 id={DECISION} tabIndex={-1} className="rounded-sm text-lg">
                {titles[claim.state]}
            </h2>
            <div className="mt-3">
                {unsent && (
                    <div className="mb-4 rounded-md bg-warning-soft px-4 py-3 text-sm">
                        <p className="font-semibold">Your reason was not sent</p>
                        <p>Someone else changed the claim first. You wrote:</p>
                        <p className="mt-1 wrap-anywhere whitespace-pre-line">{unsent}</p>
                    </div>
                )}
                {claim.state === 'pending' &&
                    (act ? (
                        // Another version is another decision: nothing that was typed for the old one stays.
                        <Decide
                            key={claim.version}
                            {...{ claim, offer, name, desk }}
                            onRefuse={() => setAsking('refuse')}
                        />
                    ) : (
                        <p className="text-sm text-foreground-soft">An owner or admin approves or refuses it.</p>
                    ))}
                {claim.state === 'approved' && (
                    <Deliver {...{ claim, offer, name, desk }} onReopen={() => setAsking('reopen')} />
                )}
                {claim.state === 'fulfilled' && (
                    <Facts
                        className="sm:grid-cols-1"
                        rows={[
                            ['Reward', rewardText(claim)],
                            ['Delivered on', claim.fulfilled_on && dateText(claim.fulfilled_on)],
                            ['Reference', claim.reference],
                            ['Approved on', decided],
                            ['Why another amount', claim.decision_reason],
                        ]}
                    />
                )}
                {claim.state === 'rejected' && (
                    <>
                        <Facts
                            className="sm:grid-cols-1"
                            rows={[
                                ['Your reason', claim.decision_reason],
                                ['Refused on', decided],
                            ]}
                        />
                        <Quiet className="mt-3">
                            {name} reads this reason. The leads are free again, so a new claim can use them.
                        </Quiet>
                    </>
                )}
                {claim.state === 'cancelled' && (
                    <p className="text-sm text-foreground-soft">
                        {claim.cancel_reason && CANCELLED[claim.cancel_reason]} Nothing is left to decide.
                    </p>
                )}
            </div>
            {act && (
                <>
                    <ConfirmDialog
                        {...questionOf('[data-refuse]')}
                        open={asking === 'refuse'}
                        title={`Refuse the claim of ${name}?`}
                        description={`${name} reads your reason. The leads are free again, so a new claim can use them. A refusal cannot be taken back.`}
                        action="Refuse claim"
                        onConfirm={({ reason }) =>
                            decide(
                                () => act.refuse(claim.id, claim.version, reason),
                                reason,
                                `Refused. ${name} sees your reason now.`,
                                'Not refused',
                            )
                        }
                    />
                    <ConfirmDialog
                        {...questionOf('[data-take-back]')}
                        open={asking === 'reopen'}
                        title={`Take back the approval for ${name}?`}
                        description={`The claim waits for a decision again and ${lower(rewardText(claim))} is no longer promised. ${name} reads your reason.`}
                        action="Take approval back"
                        onConfirm={({ reason }) =>
                            decide(
                                () => act.reopen(claim.id, claim.version, reason),
                                reason,
                                'The claim waits for a decision again.',
                                'Not taken back',
                            )
                        }
                    />
                </>
            )}
        </section>
    );
}

interface Part {
    claim: Claim;
    offer: Offer;
    name: string;
    desk: Desk;
}

function Decide({ claim, offer, name, desk, onRefuse }: Part & { onRefuse: () => void }) {
    const save = useSave();
    const cash = offer.reward_type === 'cash' && offer.currency;
    const [amount, setAmount] = useState(() =>
        cash && claim.amount_minor ? fromMinor(claim.amount_minor, offer.currency!) : '',
    );
    const [reason, setReason] = useState('');
    const [errors, setErrors] = useState<{ amount?: string; reason?: string }>({});
    const campaign = desk.programme.campaigns.find(({ id }) => id === offer.campaign_id);
    const minor = cash ? toMinor(amount, offer.currency!) : null;
    const other = Boolean(cash) && minor !== null && minor !== offer.amount_minor;
    const reward = cash && minor ? money({ currency: offer.currency!, amount_minor: minor }) : null;
    const latest = (title: string) => () => {
        desk.warn(title, 'Someone else decided first. You see the latest state now.');
        toDecision();
    };

    function approve() {
        const found = {
            ...(cash && !Number(minor) && { amount: 'Enter an amount above zero, such as 150.' }),
            ...(other && Number(minor) && !reason.trim() && { reason: 'Say why the amount is different.' }),
        };
        setErrors(found);
        const first = Object.keys(found)[0];
        if (first) {
            afterDraw(() => focusOn(`claim-${first}`));
            return;
        }
        void save.run(
            () =>
                desk.act!.approve(claim.id, claim.version, {
                    amount_minor: cash ? minor : null,
                    reason,
                }),
            () => {
                desk.say(
                    `Approved: ${reward ?? rewardText(claim)} for ${name}.`,
                    'They see it now. Deliver it yourself, then record it here.',
                );
                toDecision();
            },
            latest('Not approved'),
        );
    }

    return (
        <form
            noValidate
            className="flex flex-col gap-4"
            onSubmit={(event) => {
                event.preventDefault();
                approve();
            }}
        >
            {claim.decision_reason && (
                <div className="rounded-md bg-sunken/70 px-4 py-3 text-sm">
                    <p className="font-semibold">An approval was taken back</p>
                    <p className="wrap-anywhere">{claim.decision_reason}</p>
                </div>
            )}
            <SaveState {...save} />
            {cash ? (
                <Field
                    id="claim-amount"
                    label={`Amount in ${offer.currency}`}
                    hint={`The offer says ${rewardText(offer)}.`}
                    error={errors.amount}
                >
                    <Input
                        inputMode="decimal"
                        autoComplete="off"
                        value={amount}
                        onChange={(event) => {
                            setAmount(event.target.value);
                            setErrors({});
                        }}
                    />
                </Field>
            ) : (
                <p className="text-sm">
                    They get <strong>{lower(rewardText(claim))}</strong>.
                </p>
            )}
            {other && (
                <Field
                    id="claim-reason"
                    label="Why another amount"
                    hint={`${name} reads this. ${REASON_HINT}`}
                    required
                    error={errors.reason}
                >
                    <Textarea
                        value={reason}
                        maxLength={500}
                        onChange={(event) => {
                            setReason(event.target.value);
                            setErrors({});
                        }}
                    />
                </Field>
            )}
            {campaign && (
                <p className="text-sm">
                    Approving also confirms that {claim.leads.length === 1 ? 'this lead' : 'these leads'} came from “
                    {campaign.title}”.
                </p>
            )}
            <Quiet>
                WeavDash moves no money and sends nothing. You deliver the reward yourself, then record it here.
            </Quiet>
            <div className="flex flex-wrap gap-2">
                <Button type="submit" pending={save.pending}>
                    Approve{reward && ` ${reward}`}
                </Button>
                <Button variant="secondary" data-refuse="" disabled={save.pending} onClick={onRefuse}>
                    Refuse
                </Button>
            </div>
        </form>
    );
}

function Deliver({ claim, offer, name, desk, onReopen }: Part & { onReopen: () => void }) {
    const { act, programme, now, href } = desk;
    const save = useSave();
    const [on, setOn] = useState(isoDay(now));
    const [reference, setReference] = useState('');
    const [error, setError] = useState('');
    const reward = rewardText(claim);
    const setup = programme.setups.find(({ partnership_id }) => partnership_id === claim.partnership_id);
    const cash = offer.reward_type === 'cash';
    const still = programme.partnerships.some(({ id }) => id === claim.partnership_id);

    const facts: [string, ReactNode][] = [
        ['Approved on', claim.decided_at && fullDate(new Date(claim.decided_at))],
        ['Why another amount', claim.decision_reason],
        [
            cash ? 'Pay to' : 'Send to',
            cash
                ? setup?.payout
                    ? payoutText(setup.payout)
                    : still
                      ? 'No payout method chosen yet'
                      : 'No longer available, because the partnership ended'
                : (setup?.details?.address ?? (still ? 'No address shared yet' : 'None, the partnership ended')),
        ],
    ];
    return (
        <>
            <Facts className="sm:grid-cols-1" rows={facts} />
            {cash && setup?.payout_change && (
                <Notice kind="paused" title="The payout method changed" className="mt-4">
                    <p>Confirm it with {name} before you pay.</p>
                    <TextLink href={href(`setup-reviews/${claim.partnership_id}`)}>Check the change</TextLink>
                </Notice>
            )}
            {act ? (
                <form
                    noValidate
                    className="mt-5 flex flex-col gap-4 border-t border-border pt-5"
                    onSubmit={(event) => {
                        event.preventDefault();
                        if (!on || on > isoDay(now)) {
                            setError('Choose today or an earlier day.');
                            focusOn('claim-delivered');
                            return;
                        }
                        void save.run(
                            () => act.deliver(claim.id, claim.version, on, reference),
                            () => {
                                desk.say(`Recorded: ${reward} delivered.`, `${name} sees the day and the reference.`);
                                toDecision();
                            },
                            () => {
                                desk.warn(
                                    'Not recorded',
                                    'Someone else changed it first. You see the latest state now.',
                                );
                                toDecision();
                            },
                        );
                    }}
                >
                    <SaveState {...save} />
                    <Field id="claim-delivered" label="Delivered on" required error={error}>
                        <Input
                            type="date"
                            value={on}
                            max={isoDay(now)}
                            onChange={(event) => {
                                setOn(event.target.value);
                                setError('');
                            }}
                        />
                    </Field>
                    <Field label="Reference" hint={`Such as the number of a transfer. ${name} sees it.`}>
                        <Input
                            value={reference}
                            maxLength={200}
                            autoComplete="off"
                            onChange={(event) => setReference(event.target.value)}
                        />
                    </Field>
                    <div className="flex flex-wrap gap-2">
                        <Button type="submit" pending={save.pending}>
                            Record delivery
                        </Button>
                        <Button variant="ghost" data-take-back="" disabled={save.pending} onClick={onReopen}>
                            Take approval back
                        </Button>
                    </div>
                </form>
            ) : (
                <Quiet className="mt-4">An owner or admin records when it is delivered.</Quiet>
            )}
        </>
    );
}

/** Gap: the server keeps the last decision only, not the ones before. */
function claimEvents(claim: Claim, name: string) {
    const reward = lower(rewardText(claim));
    return [
        ...(claim.fulfilled_on
            ? [
                  {
                      id: 'delivered',
                      at: `${claim.fulfilled_on}T23:00:00`,
                      title: `You delivered ${reward}`,
                      text: claim.reference ? `Reference: ${claim.reference}` : undefined,
                      big: true,
                  },
              ]
            : []),
        ...(claim.decided_at
            ? [
                  {
                      id: 'decided',
                      at: claim.decided_at,
                      title: {
                          rejected: 'You refused it',
                          cancelled: '',
                          approved: `You approved ${reward}`,
                          fulfilled: `You approved ${reward}`,
                          pending: '',
                      }[claim.state],
                      text: claim.decision_reason ?? undefined,
                      big: true,
                  },
              ]
            : []),
        { id: 'claimed', at: claim.claimed_at, title: `${name} claimed ${reward}`, big: true },
    ];
}
