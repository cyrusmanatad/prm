import { Badge } from '@weavdash/ui/badge';
import { Button } from '@weavdash/ui/button';
import { Field } from '@weavdash/ui/field';
import { Input } from '@weavdash/ui/input';
import { Select, SelectItem } from '@weavdash/ui/select';
import { Stage } from '@weavdash/ui/stage';
import { Textarea } from '@weavdash/ui/textarea';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { AppLink } from '../../app/app-link';
import { afterDraw } from '../../app/save';
import { count, fullDate, shortDay } from '../shared/format';
import { TextLink } from '../shared/text-link';
import type { Desk } from '../programme/desk';
import { dateText, onDay, rewardText } from '../programme/model';
import {
    AskDialog,
    EmptyRow,
    Facts,
    focusOn,
    PageHead,
    Quiet,
    Row,
    Rows,
    SaveState,
    Section,
    useSave,
} from '../programme/parts';
import type { Campaign, Programme } from '../programme/types';

export const CAMPAIGN_STATES = {
    draft: { label: 'Draft', variant: 'neutral' },
    shared: { label: 'Shared', variant: 'success' },
    ended: { label: 'Ended', variant: 'neutral' },
} as const;

const leadsOf = ({ shared }: Programme, campaign: string) =>
    shared.filter((lead) => lead.campaign?.id === campaign && lead.state === 'active');

/** Briefs of a Brand. Each one goes to one partner, as the product has it. */
export function Campaigns({ desk, brand }: { desk: Desk; brand: string }) {
    const { programme, act, href } = desk;
    const order = { draft: 0, shared: 1, ended: 2 };
    const rows = programme.campaigns
        .filter(({ brand_id }) => brand_id === brand)
        .sort((a, b) => order[a.status] - order[b.status] || b.created_at.localeCompare(a.created_at));
    const of = (status: Campaign['status']) => rows.filter((row) => row.status === status).length;
    return (
        <>
            <PageHead
                title="Campaigns"
                action={
                    act && (
                        <Button asChild variant={rows.length ? 'secondary' : 'primary'}>
                            <AppLink href={href('campaigns/new')}>
                                <Plus aria-hidden="true" />
                                Write a brief
                            </AppLink>
                        </Button>
                    )
                }
            >
                {rows.length
                    ? `${count(of('shared'), 'brief is', 'briefs are')} shared, ${count(of('draft'), 'is a draft', 'are drafts')}. Each brief goes to one partner.`
                    : 'A brief tells one partner what you want to show, and by when.'}
            </PageHead>
            {rows.length ? (
                <Rows label="Campaigns">
                    {rows.map((row) => (
                        <CampaignRow key={row.id} campaign={row} desk={desk} />
                    ))}
                </Rows>
            ) : (
                <EmptyRow>
                    {act
                        ? 'No brief yet. It stays a draft until you share it.'
                        : 'No brief yet. An owner or admin writes them.'}
                </EmptyRow>
            )}
        </>
    );
}

export function CampaignRow({
    campaign,
    desk: { programme, href },
    plain,
}: {
    campaign: Campaign;
    desk: Desk;
    /** On the record of its partner, whose name stands there already. */
    plain?: boolean;
}) {
    const partner = programme.partnerships.find(({ id }) => id === campaign.partnership_id)?.creator_name;
    const leads = leadsOf(programme, campaign.id).length;
    const state = CAMPAIGN_STATES[campaign.status];
    return (
        <Row
            id={campaign.id}
            href={href(`campaigns/${campaign.id}`)}
            name={campaign.title}
            detail={
                campaign.status === 'draft'
                    ? 'Only your workspace sees it'
                    : [!plain && `For ${partner ?? 'a former partner'}`, count(leads, 'linked lead')]
                          .filter(Boolean)
                          .join('. ')
            }
            state={<Badge variant={state.variant}>{state.label}</Badge>}
            when={campaign.due_date ? `Due ${dateText(campaign.due_date)}` : 'No due date'}
        />
    );
}

/** The title comes first and cannot change later, as in the product. Gap: there is no endpoint to rename a campaign. */
export function NewCampaign({ desk }: { desk: Desk }) {
    const [title, setTitle] = useState('');
    const [error, setError] = useState('');
    const save = useSave();
    return (
        <div className="max-w-xl">
            <h1 tabIndex={-1} className="outline-none">
                Write a campaign brief
            </h1>
            <p className="mt-1 text-foreground-soft">Start with its title. The text and the due date come next.</p>
            <form
                noValidate
                className="mt-6 flex flex-col gap-5 rounded-lg border border-border bg-surface p-5 sm:p-6"
                onSubmit={(event) => {
                    event.preventDefault();
                    if (!title.trim()) {
                        setError('Enter a title.');
                        focusOn('campaign-title');
                        return;
                    }
                    void save.run(
                        () => desk.act!.createCampaign(title),
                        (id) => {
                            desk.say('Draft saved.', 'Nobody sees it until you share it.', true);
                            desk.go(desk.href(`campaigns/${id}`), true);
                        },
                    );
                }}
            >
                <SaveState {...save} />
                <Field
                    id="campaign-title"
                    label="Title"
                    required
                    hint="The partner reads it too. It cannot be changed later."
                    error={error}
                >
                    <Input
                        maxLength={160}
                        autoComplete="off"
                        value={title}
                        onChange={(event) => {
                            setTitle(event.target.value);
                            setError('');
                        }}
                    />
                </Field>
                <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-5">
                    <Button asChild variant="secondary">
                        <AppLink back href={desk.href('campaigns')}>
                            Cancel
                        </AppLink>
                    </Button>
                    <Button type="submit" pending={save.pending}>
                        Save draft
                    </Button>
                </div>
            </form>
        </div>
    );
}

export function CampaignRecord({ campaign, desk }: { campaign: Campaign; desk: Desk }) {
    const { programme, act, now, href } = desk;
    const partner = programme.partnerships.find(({ id }) => id === campaign.partnership_id);
    const state = CAMPAIGN_STATES[campaign.status];
    const leads = leadsOf(programme, campaign.id);
    const offers = programme.offers.filter(({ campaign_id }) => campaign_id === campaign.id);
    return (
        <>
            <header className="mb-6 md:mb-8">
                <h1 tabIndex={-1} className="wrap-anywhere outline-none">
                    {campaign.title}
                </h1>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-foreground-soft">
                    <Badge variant={state.variant}>{state.label}</Badge>
                    {campaign.status === 'draft' && 'Nobody but your workspace sees it.'}
                    {campaign.status === 'shared' && partner && (
                        <span className="flex flex-wrap items-center gap-x-1.5">
                            With
                            <TextLink href={href(`partners/${partner.id}`, { tab: 'campaigns' })}>
                                {partner.creator_name}
                            </TextLink>
                            since {shortDay(new Date(campaign.shared_at!))}
                        </span>
                    )}
                    {campaign.status === 'ended' && 'The partnership ended, and the partner no longer reads it.'}
                </div>
            </header>
            {campaign.status === 'draft' && act ? (
                <BriefForm campaign={campaign} desk={desk} />
            ) : (
                <div className="grid items-start gap-x-10 gap-y-8 xl:grid-cols-[minmax(0,1fr)_20rem]">
                    <section aria-labelledby="brief" className="rounded-lg border border-border bg-surface p-5 sm:p-6">
                        <h2 id="brief" className="font-sans text-sm text-foreground-soft">
                            The brief
                        </h2>
                        <p className="mt-2 max-w-prose wrap-anywhere whitespace-pre-line">
                            {campaign.brief || 'Not written yet.'}
                        </p>
                        <div className="mt-5 border-t border-border pt-4">
                            <Facts
                                rows={[
                                    ['Due', campaign.due_date ? dateText(campaign.due_date) : 'No date yet'],
                                    ['Shared', campaign.shared_at && fullDate(new Date(campaign.shared_at))],
                                ]}
                            />
                        </div>
                        {campaign.status === 'shared' && (
                            <Quiet className="mt-4">
                                The partner works with this text, so it is fixed. Write a new brief to change the plan.
                            </Quiet>
                        )}
                    </section>
                    <Section title="Rewards for it" level="h2" className="xl:row-span-2">
                        {offers.length ? (
                            <Rows label="Rewards">
                                {offers.map((offer) => (
                                    <Row
                                        key={offer.id}
                                        id={offer.id}
                                        href={href(`rewards/${offer.id}`)}
                                        name={offer.title}
                                        detail={rewardText(offer)}
                                    />
                                ))}
                            </Rows>
                        ) : (
                            <EmptyRow>No offer asks for leads of this campaign.</EmptyRow>
                        )}
                    </Section>
                    <Section title="Leads that came from it">
                        {leads.length ? (
                            <Rows label="Leads">
                                {leads.map((lead) => (
                                    <Row
                                        key={lead.id}
                                        id={lead.id}
                                        href={href(`leads/${lead.id}`)}
                                        name={lead.display_name}
                                        detail={`Linked ${onDay(lead.campaign!.linked_at, now)}`}
                                        state={<Stage stage={lead.stage} />}
                                    />
                                ))}
                            </Rows>
                        ) : (
                            <EmptyRow>None yet. The partner links a lead when it comes from this campaign.</EmptyRow>
                        )}
                    </Section>
                </div>
            )}
        </>
    );
}

interface BriefDraft {
    brief: string;
    due: string;
    partnership: string;
    /** The version that it was typed over, so that an old draft still meets a conflict. */
    version: number;
}
/** What was typed and not saved, by campaign. It is still there after a look at another page. */
const drafts = new Map<string, BriefDraft>();
const savedBrief = (campaign: Campaign): BriefDraft => ({
    brief: campaign.brief,
    due: campaign.due_date ?? '',
    partnership: '',
    version: campaign.version,
});

function BriefForm({ campaign, desk }: { campaign: Campaign; desk: Desk }) {
    const { programme, act } = desk;
    const [draft, setDraft] = useState(() => drafts.get(campaign.id) ?? savedBrief(campaign));
    const { brief, due, partnership, version } = draft;
    const [kept, setKept] = useState(() => drafts.has(campaign.id));
    const change = (next: Partial<BriefDraft>) => {
        const all = { ...draft, ...next };
        setDraft(all);
        setErrors({});
        drafts.set(campaign.id, all);
    };
    /** What is on the page is saved now, as the next version. */
    const isSaved = () => {
        drafts.delete(campaign.id);
        setDraft((now) => ({ ...now, version: version + 1 }));
        setKept(false);
        setTheirs(null);
    };
    const [theirs, setTheirs] = useState<{ brief: string; due: string } | null>(null);
    const [errors, setErrors] = useState<{ brief?: string; due?: string; partner?: string }>({});
    const [sharing, setSharing] = useState(false);
    const toTitle = () => document.querySelector<HTMLElement>('#main h1')?.focus();
    const save = useSave(() => {
        desk.warn('Not saved', 'Someone else shared the brief first. You see the latest state now.');
        drafts.delete(campaign.id);
        toTitle();
    });
    const partners = programme.partnerships
        .filter((row) => row.brand_id === campaign.brand_id && !row.professional && !row.paused)
        .sort((a, b) => a.creator_name.localeCompare(b.creator_name));
    const name = partners.find(({ id }) => id === partnership)?.creator_name ?? '';
    // The latest version arrives with the conflict. The next save means that one, so it is shown beside the own text.
    if (save.problem?.kind === 'conflict' && version !== campaign.version) {
        setDraft({ ...draft, version: campaign.version });
        setTheirs({ brief: campaign.brief, due: campaign.due_date ?? '' });
    }

    function check() {
        const found = {
            ...(!brief.trim() && { brief: 'Write the brief first.' }),
            ...(!due && { due: 'Choose the day by which it is due.' }),
            ...(!name && { partner: 'Choose who gets it.' }),
        };
        setErrors(found);
        const first = Object.keys(found)[0];
        if (first) afterDraw(() => focusOn(`brief-${first}`));
        return !first;
    }

    return (
        <form
            noValidate
            className="flex max-w-3xl flex-col gap-6 rounded-lg border border-border bg-surface p-5 sm:p-6"
            onSubmit={(event) => {
                event.preventDefault();
                void save.run(
                    () => act!.saveBrief(campaign.id, version, brief, due || null),
                    () => {
                        isSaved();
                        desk.say('Draft saved.');
                    },
                );
            }}
        >
            <SaveState {...save} />
            {kept && (
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-md bg-sunken/70 px-4 py-3 text-sm">
                    <p className="min-w-0 flex-1 basis-56">This is what you typed before. It is not saved yet.</p>
                    <Button
                        variant="secondary"
                        onClick={() => {
                            drafts.delete(campaign.id);
                            setDraft(savedBrief(campaign));
                            setKept(false);
                            setTheirs(null);
                            setErrors({});
                            afterDraw(() => focusOn('brief-brief'));
                        }}
                    >
                        Use the saved brief
                    </Button>
                </div>
            )}
            {theirs && theirs.brief !== brief && (
                <div className="rounded-md bg-warning-soft px-4 py-3 text-sm">
                    <p className="font-semibold">The brief that is saved now</p>
                    <p className="mt-1 max-h-48 overflow-y-auto wrap-anywhere whitespace-pre-line">{theirs.brief}</p>
                </div>
            )}
            <Field
                id="brief-brief"
                label="The brief"
                hint="What should be shown, in which form, and what to avoid."
                error={errors.brief}
            >
                <Textarea
                    className="min-h-48"
                    maxLength={8000}
                    value={brief}
                    onChange={(event) => change({ brief: event.target.value })}
                />
            </Field>
            <Field
                id="brief-due"
                label="Due"
                error={errors.due}
                hint={
                    theirs && theirs.due !== due
                        ? `Saved by someone else: ${theirs.due ? dateText(theirs.due) : 'no date'}`
                        : undefined
                }
                className="sm:max-w-56"
            >
                <Input type="date" value={due} onChange={(event) => change({ due: event.target.value })} />
            </Field>
            <div>
                <Button type="submit" variant="secondary" pending={save.pending}>
                    Save draft
                </Button>
            </div>
            <div className="border-t border-border pt-5">
                <h2 className="text-lg">Share it with one partner</h2>
                {partners.length ? (
                    <div className="mt-3 flex flex-wrap items-end gap-3">
                        <Field id="brief-partner" label="Partner" error={errors.partner} className="w-full sm:w-72">
                            <Select
                                placeholder="Choose a partner"
                                value={partnership}
                                onValueChange={(value) => change({ partnership: value })}
                            >
                                {partners.map((row) => (
                                    <SelectItem key={row.id} value={row.id}>
                                        {row.creator_name}
                                    </SelectItem>
                                ))}
                            </Select>
                        </Field>
                        <Button
                            disabled={save.pending}
                            data-share=""
                            className={errors.partner && 'sm:mb-7'}
                            onClick={() => check() && setSharing(true)}
                        >
                            Share the brief
                        </Button>
                    </div>
                ) : (
                    <Quiet className="mt-1">You have no partner yet who can get a brief.</Quiet>
                )}
            </div>
            <AskDialog
                open={sharing}
                onOpenChange={setSharing}
                title={`Share “${campaign.title}” with ${name}?`}
                description={`${name} can read the brief and the due date. Neither can be changed after that, and a brief goes to one partner only.`}
                action="Share brief"
                onConfirm={() =>
                    save.ask(
                        async () => {
                            const saved = await act!.saveBrief(campaign.id, version, brief, due);
                            if (!saved.ok) return saved;
                            isSaved();
                            const outcome = await act!.shareCampaign(campaign.id, version + 1, partnership);
                            if (outcome.ok) desk.say(`The brief is shared with ${name}.`);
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
        </form>
    );
}
