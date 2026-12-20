import { Badge } from '@weavdash/ui/badge';
import { Button } from '@weavdash/ui/button';
import { Checkbox } from '@weavdash/ui/checkbox';
import { ConfirmDialog } from '@weavdash/ui/confirm-dialog';
import { CheckboxField, Field } from '@weavdash/ui/field';
import { Input } from '@weavdash/ui/input';
import { Select, SelectItem } from '@weavdash/ui/select';
import type { StageValue } from '@weavdash/ui/stage';
import { Textarea } from '@weavdash/ui/textarea';
import { useId, useState } from 'react';
import { AppLink } from '../../app/app-link';
import { afterDraw } from '../../app/save';
import { CURRENCIES, fromMinor, toMinor } from '../leads/model';
import { RadioRow } from '../shared/radio-row';
import { TextLink } from '../shared/text-link';
import { count } from '../shared/format';
import type { Desk } from '../programme/desk';
import {
    candidatesOf,
    capText,
    dateText,
    datesText,
    givenText,
    grantedOf,
    holds,
    isoDay,
    offerState,
    rewardText,
    RULE_STAGES,
    ruleText,
} from '../programme/model';
import { lower } from '../programme/news';
import {
    AskDialog,
    EmptyRow,
    Facts,
    focusOn,
    notDone,
    PageHead,
    Quiet,
    Row,
    Rows,
    SaveState,
    Section,
    useSave,
} from '../programme/parts';
import type { Offer, OfferTerms, Programme, RewardType } from '../programme/types';
import { ClaimRow } from './rewards';

/** An offer: a form while it is a draft, and fixed terms with its claims once it is shared. */
export function OfferRecord({ offer, desk }: { offer: Offer; desk: Desk }) {
    const { programme, act, now, href } = desk;
    const [ending, setEnding] = useState(false);
    const state = offerState(offer, now);
    const claims = programme.claims.filter(({ offer_id }) => offer_id === offer.id);
    const waiting = claims.filter((claim) => claim.state === 'pending').length;
    const campaign = programme.campaigns.find(({ id }) => id === offer.campaign_id);

    if (offer.state === 'draft' && act)
        return (
            <>
                <PageHead title={offer.title}>A draft. Nobody but your workspace sees it.</PageHead>
                <OfferForm key={offer.id} offer={offer} desk={desk} />
            </>
        );
    return (
        <>
            <header className="mb-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-3 md:mb-8">
                <div className="min-w-0 flex-1 basis-72">
                    <h1 tabIndex={-1} className="wrap-anywhere outline-none">
                        {offer.title}
                    </h1>
                    <p className="mt-2 max-w-2xl text-foreground-soft">
                        <Badge variant={state.variant} className="mr-2">
                            {state.label}
                        </Badge>
                        {rewardText(offer)} for {ruleText(offer)}.
                    </p>
                </div>
                {act && offer.state === 'shared' && (
                    <Button variant="secondary" data-end="" onClick={() => setEnding(true)}>
                        End this offer
                    </Button>
                )}
            </header>
            <div className="flex flex-col gap-10">
                <section aria-label="Terms" className="rounded-lg border border-border bg-surface p-5 sm:p-6">
                    <Facts
                        rows={[
                            ['Claims accepted', datesText(offer)],
                            [
                                'Campaign',
                                campaign && (
                                    <TextLink href={href(`campaigns/${campaign.id}`)}>{campaign.title}</TextLink>
                                ),
                            ],
                            ['For each partner', capText(offer.cap_per_partner)],
                            ['For all partners together', capText(offer.cap_total)],
                        ]}
                    />
                    {offer.terms && (
                        <p className="mt-4 max-w-prose border-t border-border pt-4 text-sm wrap-anywhere whitespace-pre-line">
                            {offer.terms}
                        </p>
                    )}
                    {offer.state === 'shared' && (
                        <Quiet className="mt-4">
                            Partners rely on these terms, so they cannot change any more. End the offer to make a new
                            one.
                        </Quiet>
                    )}
                </section>
                <Section title="Claims">
                    {claims.length ? (
                        <Rows label="Claims">
                            {claims.map((claim) => (
                                <ClaimRow key={claim.id} claim={claim} programme={programme} href={href} />
                            ))}
                        </Rows>
                    ) : (
                        <EmptyRow>No partner has claimed it yet.</EmptyRow>
                    )}
                </Section>
                <Section title="Who can claim it">
                    <Audience offer={offer} desk={desk} />
                </Section>
            </div>
            <ConfirmDialog
                open={ending}
                onOpenChange={setEnding}
                title={`End “${offer.title}”?`}
                description={`Partners can no longer claim it, and it cannot be opened again. ${
                    waiting ? 'Claims that wait stay here for your decision, and approved' : 'Approved'
                } rewards stay promised.`}
                action="End offer"
                onConfirm={async () => {
                    const outcome = await act!.endOffer(offer.id, offer.version);
                    if (outcome.ok) desk.say(`“${offer.title}” has ended.`);
                    return notDone(outcome, 'Not ended');
                }}
                onCloseAutoFocus={(event) => {
                    if (document.querySelector('[data-end]')) return;
                    event.preventDefault();
                    document.querySelector<HTMLElement>('#main h1')?.focus();
                }}
            />
        </>
    );
}

function Audience({ offer, desk: { programme, href } }: { offer: Offer; desk: Desk }) {
    const partners = offer.audience.flatMap((id) => programme.partnerships.filter((row) => row.id === id));
    if (!partners.length) return <EmptyRow>No partner is chosen.</EmptyRow>;
    return (
        <Rows label="Partners">
            {partners.map((partner) => {
                const ready = candidatesOf(offer, partner.id, programme).filter(({ eligible }) => eligible).length;
                const open = programme.claims.filter(
                    (claim) => claim.offer_id === offer.id && claim.partnership_id === partner.id && holds(claim),
                ).length;
                const { partner: given } = grantedOf(programme.claims, offer.id, partner.id);
                return (
                    <Row
                        key={partner.id}
                        id={partner.id}
                        href={href(`partners/${partner.id}`, { tab: 'rewards' })}
                        name={partner.creator_name}
                        detail={
                            offer.state === 'shared'
                                ? `${count(ready, 'lead fits', 'leads fit')}, ${offer.leads_per_award} needed for ${open ? 'another' : 'a'} claim`
                                : undefined
                        }
                        when={givenText(given, offer.cap_per_partner)}
                    />
                );
            })}
        </Rows>
    );
}

interface Form {
    title: string;
    type: RewardType;
    amount: string;
    currency: string;
    reward: string;
    stage: StageValue;
    leads: string;
    campaign: string;
    from: string;
    until: string;
    each: string;
    total: string;
    terms: string;
    audience: string[];
}
const NONE = 'none';
const formOf = (offer: Offer | null): Form => ({
    title: offer?.title ?? '',
    type: offer?.reward_type ?? 'cash',
    amount: offer?.amount_minor && offer.currency ? fromMinor(offer.amount_minor, offer.currency) : '',
    currency: offer?.currency ?? 'EUR',
    reward: offer?.reward_text ?? '',
    stage: offer?.rule_stage ?? 'onboarded',
    leads: String(offer?.leads_per_award ?? 1),
    campaign: offer?.campaign_id ?? NONE,
    from: offer?.starts_on ?? '',
    until: offer?.ends_on ?? '',
    each: String(offer?.cap_per_partner ?? ''),
    total: String(offer?.cap_total ?? ''),
    terms: offer?.terms ?? '',
    audience: offer?.audience ?? [],
});

const termsOf = (form: Form): OfferTerms => {
    const cash = form.type === 'cash';
    const amount = cash ? toMinor(form.amount, form.currency) : null;
    return {
        title: form.title.trim(),
        terms: form.terms.trim(),
        reward_type: form.type,
        amount_minor: amount,
        currency: cash ? form.currency : null,
        reward_text: cash ? null : form.reward.trim() || null,
        rule_stage: form.stage,
        leads_per_award: Number(form.leads) || 1,
        campaign_id: form.campaign === NONE ? null : form.campaign,
        starts_on: form.from || null,
        ends_on: form.until || null,
        cap_per_partner: Number(form.each) || null,
        cap_total: Number(form.total) || null,
        audience: form.audience,
    };
};

type Errors = Partial<Record<keyof Form, string>>;
const ORDER: (keyof Form)[] = [
    'title',
    'amount',
    'reward',
    'leads',
    'campaign',
    'from',
    'until',
    'each',
    'total',
    'terms',
    'audience',
];
const whole = (value: string, most: number) => /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= most;

/** The terms in words, to show where two versions differ. */
const termsText = (terms: OfferTerms, { campaigns, partnerships }: Programme): [string, string][] => [
    ['Title', terms.title],
    ['What they get', rewardText(terms)],
    ['For', ruleText(terms)],
    ['Campaign', campaigns.find(({ id }) => id === terms.campaign_id)?.title ?? 'None'],
    ['Claims from', terms.starts_on ? dateText(terms.starts_on) : 'No day yet'],
    ['Claims until', terms.ends_on ? dateText(terms.ends_on) : 'No day yet'],
    ['Most for one partner', capText(terms.cap_per_partner)],
    ['Most for all together', capText(terms.cap_total)],
    ['Terms', terms.terms || 'None'],
    [
        'Who can claim it',
        partnerships
            .filter(({ id }) => terms.audience.includes(id))
            .map(({ creator_name }) => creator_name)
            .sort()
            .join(', ') || 'Nobody yet',
    ],
];

/**
 * A draft only needs a title and numbers that make sense. To share it, nothing may be missing but the limits, which
 * are a choice. `today` is a date without a time.
 */
export function checkOffer(form: Form, share: boolean, today: string): Errors {
    const errors: Errors = {};
    if (!form.title.trim()) errors.title = 'Enter a title.';
    if (form.type === 'cash' && (share || form.amount) && !Number(toMinor(form.amount, form.currency)))
        errors.amount = 'Enter an amount above zero, such as 150.';
    if (!whole(form.leads, 20)) errors.leads = 'Enter a number from 1 to 20.';
    if (form.each && !whole(form.each, 10_000)) errors.each = 'Enter a number from 1 to 10,000, or nothing.';
    if (form.total && !whole(form.total, 100_000)) errors.total = 'Enter a number from 1 to 100,000, or nothing.';
    else if (form.total && Number(form.total) < Number(form.each))
        errors.total = 'This is fewer than one partner can get.';
    if (form.from && form.until && form.until < form.from) errors.until = 'This is before the first day.';
    if (!share) return errors;
    if (form.type !== 'cash' && !form.reward.trim()) errors.reward = 'Say what they get.';
    if (!form.from) errors.from = 'Choose the first day.';
    if (!form.until) errors.until = 'Choose the last day.';
    else if (form.until < today) errors.until = 'Choose today or a later day.';
    if (!form.terms.trim()) errors.terms = 'Write the terms. Partners rely on them.';
    if (form.campaign === NONE && !form.audience.length) errors.audience = 'Choose at least one partner.';
    return errors;
}

const choices = ({ partnerships }: Programme, brand: string) =>
    partnerships
        .filter((row) => row.brand_id === brand && !row.professional && !row.paused)
        .sort((a, b) => a.creator_name.localeCompare(b.creator_name));

/** Writes an offer. It stays a draft until it is shared, which is a step of its own. */
export function OfferForm({ offer, desk, brand }: { offer: Offer | null; desk: Desk; brand?: string }) {
    const { programme, act, href } = desk;
    const prefix = useId();
    const [form, setForm] = useState(() => formOf(offer));
    const [version, setVersion] = useState(offer?.version ?? 0);
    const [errors, setErrors] = useState<Errors>({});
    const [sharing, setSharing] = useState(false);
    const [theirs, setTheirs] = useState<Offer | null>(null);
    const toTitle = () => document.querySelector<HTMLElement>('#main h1')?.focus();
    const save = useSave(() => {
        desk.warn('Not saved', 'Someone else shared the offer first. You see the latest state now.');
        toTitle();
    });
    const id = (name: keyof Form) => `${prefix}-${name}`;
    const change = (next: Partial<Form>) => {
        setForm((now) => ({ ...now, ...next }));
        setErrors((now) => Object.fromEntries(Object.entries(now).filter(([name]) => !(name in next))));
    };
    const text = (name: 'title' | 'amount' | 'reward' | 'leads' | 'from' | 'until' | 'each' | 'total' | 'terms') => ({
        value: form[name],
        onChange: (event: { target: { value: string } }) => change({ [name]: event.target.value }),
    });
    const partners = choices(programme, offer?.brand_id ?? brand ?? '');
    const campaigns = programme.campaigns.filter(
        (row) =>
            row.brand_id === (offer?.brand_id ?? brand) &&
            row.status === 'shared' &&
            partners.some((partner) => partner.id === row.partnership_id),
    );
    const campaign = campaigns.find((row) => row.id === form.campaign);
    const receiver = partners.find((row) => row.id === campaign?.partnership_id);
    const terms = termsOf(form);

    function check(share: boolean) {
        const found = checkOffer(form, share, isoDay(desk.now));
        setErrors(found);
        const first = ORDER.find((name) => found[name]);
        if (first) afterDraw(() => focusOn(id(first)));
        return !first;
    }
    function keep() {
        if (!check(false)) return;
        void save.run<string | void>(
            () => (offer ? act!.saveOffer(offer.id, version, terms) : act!.createOffer(terms)),
            (made) => {
                desk.say('Draft saved.', 'Nobody sees it until you share it.', !offer);
                if (typeof made === 'string') desk.go(href(`rewards/${made}`), true);
                else {
                    setVersion(version + 1);
                    setTheirs(null);
                }
            },
        );
    }
    // After a conflict the next save means the latest version, so what differs in it is shown beside the own text.
    if (offer && save.problem?.kind === 'conflict' && version !== offer.version) {
        setVersion(offer.version);
        setTheirs(offer);
    }
    const own = new Map(termsText({ ...terms, audience: receiver ? [receiver.id] : terms.audience }, programme));
    const differs = theirs ? termsText(theirs, programme).filter(([name, text]) => own.get(name) !== text) : [];

    const readers = receiver ? [receiver] : partners.filter((row) => form.audience.includes(row.id));
    return (
        <form
            noValidate
            className="grid items-start gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[minmax(0,1fr)_20rem]"
            onSubmit={(event) => {
                event.preventDefault();
                keep();
            }}
        >
            <div className="flex min-w-0 flex-col gap-6 rounded-lg border border-border bg-surface p-5 sm:p-6">
                <SaveState {...save} />
                {differs.length > 0 && (
                    <section aria-label="The version of someone else" className="rounded-md bg-warning-soft px-4 py-3">
                        <p className="mb-2 text-sm font-semibold">Saved by someone else, where it differs from yours</p>
                        <Facts rows={differs} />
                    </section>
                )}
                <Field id={id('title')} label="Title" required error={errors.title} hint="Partners read it first.">
                    <Input maxLength={160} autoComplete="off" {...text('title')} />
                </Field>
                <RadioRow
                    legend="What they get"
                    value={form.type}
                    options={[
                        { value: 'cash', label: 'Money' },
                        { value: 'non_cash', label: 'Something else' },
                        { value: 'percent', label: 'A percentage' },
                    ]}
                    onChange={(type) => change({ type })}
                />
                {form.type === 'cash' ? (
                    <div className="grid grid-cols-[minmax(0,1fr)_7rem] items-start gap-x-3">
                        <Field id={id('amount')} label="Amount for each claim" error={errors.amount}>
                            <Input inputMode="decimal" autoComplete="off" {...text('amount')} />
                        </Field>
                        <Field label="Currency">
                            <Select value={form.currency} onValueChange={(currency) => change({ currency })}>
                                {CURRENCIES.map((value) => (
                                    <SelectItem key={value} value={value}>
                                        {value}
                                    </SelectItem>
                                ))}
                            </Select>
                        </Field>
                    </div>
                ) : (
                    <Field
                        id={id('reward')}
                        label="In words"
                        hint={
                            form.type === 'percent'
                                ? 'Such as “5% of the first order”.'
                                : 'Such as “A set of six plates”.'
                        }
                        error={errors.reward}
                    >
                        <Input maxLength={200} autoComplete="off" {...text('reward')} />
                    </Field>
                )}
                <div className="grid gap-x-3 gap-y-6 sm:grid-cols-[9rem_minmax(0,1fr)]">
                    <Field id={id('leads')} label="Leads for a claim" error={errors.leads}>
                        <Input inputMode="numeric" autoComplete="off" {...text('leads')} />
                    </Field>
                    <Field label="That reach at least">
                        <Select value={form.stage} onValueChange={(stage) => change({ stage: stage as StageValue })}>
                            {RULE_STAGES.map(({ value, label }) => (
                                <SelectItem key={value} value={value}>
                                    {label}
                                </SelectItem>
                            ))}
                        </Select>
                    </Field>
                </div>
                {campaigns.length > 0 && (
                    <Field
                        id={id('campaign')}
                        label="Campaign"
                        hint="With a campaign, only its leads count, and only its partner can claim."
                    >
                        <Select
                            value={form.campaign}
                            onValueChange={(value) => change({ campaign: value, audience: [] })}
                        >
                            <SelectItem value={NONE}>Any registered lead counts</SelectItem>
                            {campaigns.map((row) => (
                                <SelectItem key={row.id} value={row.id}>
                                    {row.title}
                                </SelectItem>
                            ))}
                        </Select>
                    </Field>
                )}
                <div className="grid gap-x-3 gap-y-6 sm:grid-cols-2">
                    <Field id={id('from')} label="Claims from" error={errors.from}>
                        <Input type="date" {...text('from')} />
                    </Field>
                    <Field id={id('until')} label="Claims until" error={errors.until}>
                        <Input type="date" {...text('until')} />
                    </Field>
                    <Field
                        id={id('each')}
                        label="Most for one partner"
                        hint="Empty means no limit."
                        error={errors.each}
                    >
                        <Input inputMode="numeric" autoComplete="off" {...text('each')} />
                    </Field>
                    <Field
                        id={id('total')}
                        label="Most for all together"
                        hint="Empty means no limit. Partners do not see this."
                        error={errors.total}
                    >
                        <Input inputMode="numeric" autoComplete="off" {...text('total')} />
                    </Field>
                </div>
                <Field
                    id={id('terms')}
                    label="Terms"
                    hint="What a partner should know, in your own words. Needed before you share it."
                    error={errors.terms}
                >
                    <Textarea maxLength={4000} {...text('terms')} />
                </Field>
                <fieldset className="min-w-0">
                    <legend id={id('audience')} tabIndex={-1} className="rounded-sm text-sm font-semibold">
                        Who can claim it
                    </legend>
                    {receiver ? (
                        <p className="text-sm text-foreground-soft">
                            {receiver.creator_name}, the partner of this campaign.
                        </p>
                    ) : partners.length ? (
                        <div className="max-h-80 overflow-y-auto">
                            {errors.audience && (
                                <p role="alert" className="pt-1 text-sm text-danger">
                                    {errors.audience}
                                </p>
                            )}
                            {partners.map((partner) => (
                                <CheckboxField key={partner.id} label={partner.creator_name} className="ml-0">
                                    <Checkbox
                                        checked={form.audience.includes(partner.id)}
                                        onCheckedChange={(on) =>
                                            change({
                                                audience:
                                                    on === true
                                                        ? [...form.audience, partner.id]
                                                        : form.audience.filter((row) => row !== partner.id),
                                            })
                                        }
                                    />
                                </CheckboxField>
                            ))}
                        </div>
                    ) : (
                        <Quiet>You have no partner yet who can claim a reward.</Quiet>
                    )}
                </fieldset>
            </div>
            <aside
                aria-label="Before you share it"
                className="rounded-lg border border-border bg-surface p-5 lg:sticky lg:top-32"
            >
                <h2 className="font-sans text-sm text-foreground-soft">What partners will read</h2>
                <p className="mt-2 font-semibold wrap-anywhere">{rewardText(terms)}</p>
                <p className="text-sm">
                    For {ruleText(terms)}
                    {campaign && `, from the campaign “${campaign.title}”`}. {datesText(terms)}.{' '}
                    {terms.cap_per_partner
                        ? `At most ${terms.cap_per_partner} for each partner.`
                        : 'No limit for each partner.'}
                </p>
                <Quiet className="mt-3">You approve every claim. Once it is shared, the terms are fixed.</Quiet>
                <div className="mt-5 flex flex-wrap gap-2">
                    {offer && (
                        <Button
                            data-share=""
                            disabled={save.pending}
                            onClick={() => {
                                if (check(true)) setSharing(true);
                            }}
                        >
                            Share with partners
                        </Button>
                    )}
                    <Button type="submit" variant={offer ? 'secondary' : 'primary'} pending={save.pending}>
                        Save draft
                    </Button>
                    {!offer && (
                        <Button asChild variant="ghost">
                            <AppLink back href={href('rewards')}>
                                Cancel
                            </AppLink>
                        </Button>
                    )}
                </div>
            </aside>
            {offer && (
                <AskDialog
                    open={sharing}
                    onOpenChange={setSharing}
                    title={`Share “${terms.title}”?`}
                    description={`${new Intl.ListFormat('en-GB').format(readers.slice(0, 4).map((row) => row.creator_name))}${
                        readers.length > 4 ? ` and ${readers.length - 4} more` : ''
                    } can read it and claim ${lower(rewardText(terms))}. The terms cannot change after that. You still approve every claim.`}
                    action="Share offer"
                    onConfirm={() =>
                        save.ask(
                            async () => {
                                const saved = await act!.saveOffer(offer.id, version, terms);
                                if (!saved.ok) return saved;
                                setVersion(version + 1);
                                setTheirs(null);
                                const outcome = await act!.shareOffer(offer.id, version + 1);
                                if (outcome.ok)
                                    desk.say(
                                        `“${terms.title}” is shared.`,
                                        'Partners can claim it on the days you chose.',
                                    );
                                return outcome;
                            },
                            'Not shared',
                            'share it again',
                        )
                    }
                    onCloseAutoFocus={(event) => {
                        if (save.toNotice(event) || document.querySelector('[data-share]')) return;
                        event.preventDefault();
                        toTitle();
                    }}
                />
            )}
        </form>
    );
}
