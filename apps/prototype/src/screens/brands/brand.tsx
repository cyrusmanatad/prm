import { Badge } from '@weavdash/ui/badge';
import { Button } from '@weavdash/ui/button';
import { ConfirmDialog } from '@weavdash/ui/confirm-dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@weavdash/ui/dropdown-menu';
import { Notice } from '@weavdash/ui/notice';
import { Stage } from '@weavdash/ui/stage';
import { Ellipsis, Plus } from 'lucide-react';
import { useRef, useState } from 'react';
import { More } from '../leads/parts';
import { SidePart } from '../leads/record';
import { PAGE_SIZE, type LeadDetail } from '../leads/types';
import { Profile } from '../partners/partner';
import { EventThread } from '../programme/event-thread';
import type { Desk } from '../programme/desk';
import { dateText, isOpen, onDay, type Tab } from '../programme/model';
import { eventsOf, owedSentence, tasksOf } from '../programme/news';
import { Consequences, EmptyRow, Facts, notDone, Quiet, Row, Rows, Section } from '../programme/parts';
import { RecordParts, Waiting, type Part } from '../programme/record';
import type { Partnership, Programme } from '../programme/types';
import { count, fullDate } from '../shared/format';
import { TextLink } from '../shared/text-link';
import type { Words } from '../shared/words';
import { CreatorRewards } from './claims';
import { CreatorSetup } from './creator-setup';
import { sharedWith, ShareSheet, SharingActions } from './share';

export const brandName = ({ brands }: Programme, id: string) => brands.find((row) => row.id === id)?.name ?? 'A Brand';

/** Everything that a creator and one Brand share: the other side of `PartnerRecord`. */
export function BrandRecord({
    partnership,
    desk,
    leads,
    words,
    layout,
    tab,
    onEnded,
}: {
    partnership: Partnership;
    desk: Desk;
    /** The private leads of this workspace. */
    leads: LeadDetail[];
    words: Words;
    layout: 'tabs' | 'page';
    tab: Tab;
    onEnded: () => void;
}) {
    const { programme, act, now, href } = desk;
    const brand = brandName(programme, partnership.brand_id);
    const { professional } = partnership;
    const tasks = tasksOf(programme, partnership, 'creator', now);
    const shared = leads.filter(({ id }) => sharedWith(programme, partnership.id, id));
    const briefs = programme.campaigns.filter(
        (row) => row.partnership_id === partnership.id && row.status === 'shared',
    );
    const offers = programme.offers.filter((row) => row.audience.includes(partnership.id) && isOpen(row, now));
    const setup = programme.setups.find((row) => row.partnership_id === partnership.id);
    const own = programme.creators.find((row) => row.workspace === partnership.workspace);
    const page = `brands/${partnership.brand_id}`;
    const waits = (part: Tab) => tasks.some((task) => task.tab === part);

    const overview = (
        <div className="grid items-start gap-x-10 gap-y-8 xl:grid-cols-[minmax(0,1fr)_17rem]">
            <div className="min-w-0 rounded-lg border border-border bg-surface">
                {!professional && (
                    <Waiting
                        title={act ? 'What you can do now' : 'What is open now'}
                        nothing="Nothing is open here now."
                        tasks={tasks}
                        acts={act !== null}
                        hrefOf={(task) => href(page, { tab: task.tab })}
                    />
                )}
                <EventThread
                    title={`You and ${brand}`}
                    events={eventsOf(programme, partnership, 'creator')}
                    now={now}
                    href={href}
                />
            </div>
            <aside
                aria-label="What they see of you"
                className="grid content-start gap-x-10 gap-y-7 md:grid-cols-2 xl:grid-cols-1"
            >
                {partnership.profile ? (
                    <>
                        <Profile profile={partnership.profile} />
                        <p className="text-sm text-foreground-muted">
                            This is your profile for Brands. Every Brand you are connected to reads it.
                        </p>
                    </>
                ) : (
                    <SidePart title="Your profile for Brands">
                        <Quiet>Not written yet.</Quiet>
                    </SidePart>
                )}
            </aside>
        </div>
    );
    const parts: Part[] = [
        { id: 'overview', label: 'Overview', content: overview },
        {
            id: 'leads',
            label: `Shared ${words.many}`,
            count: shared.length,
            content: <SharedLeads {...{ shared, leads, partnership, brand, desk, words }} />,
        },
        ...(professional || !setup || !own
            ? []
            : [
                  {
                      id: 'campaigns' as const,
                      label: 'Campaigns',
                      count: briefs.length,
                      content: briefs.length ? (
                          <div className="flex flex-col gap-4">
                              {briefs.map((row) => (
                                  <Brief key={row.id} {...{ desk }} id={row.id} />
                              ))}
                          </div>
                      ) : (
                          <EmptyRow>{brand} has not shared a brief with you.</EmptyRow>
                      ),
                  },
                  {
                      id: 'rewards' as const,
                      label: 'Rewards',
                      count: offers.length,
                      waits: waits('rewards'),
                      content: <CreatorRewards {...{ partnership, brand, desk }} />,
                  },
                  {
                      id: 'setup' as const,
                      label: 'Setup',
                      waits: waits('setup'),
                      content: <CreatorSetup {...{ partnership, setup, own, brand, desk }} />,
                  },
              ]),
    ];
    return (
        <>
            <header className="mb-4 flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
                <div className="min-w-0 flex-1 basis-72">
                    <h1 tabIndex={-1} className="wrap-anywhere outline-none md:text-2xl">
                        {brand}
                    </h1>
                    <p className="mt-1 text-foreground-soft">
                        Connected since {fullDate(new Date(partnership.accepted_at))}
                    </p>
                </div>
                {desk.stop && <Leave {...{ partnership, brand, desk, words, onEnded }} />}
            </header>
            {partnership.paused ? (
                <>
                    <Notice kind="paused" title={`${brand} is suspended.`}>
                        <p>It sees nothing of you while that lasts, and nothing can be shared or claimed.</p>
                    </Notice>
                </>
            ) : (
                <RecordParts
                    {...{ layout, parts, tab }}
                    name={brand}
                    hrefOf={(part) => href(page, part === 'overview' ? {} : { tab: part })}
                />
            )}
        </>
    );
}

function SharedLeads({
    shared,
    leads,
    partnership,
    brand,
    desk,
    words,
}: {
    shared: LeadDetail[];
    leads: LeadDetail[];
    partnership: Partnership;
    brand: string;
    desk: Desk;
    words: Words;
}) {
    const { programme, act, now, href } = desk;
    const [adding, setAdding] = useState(false);
    const [shown, setShown] = useState(PAGE_SIZE);
    // A lost lead cannot be shared.
    const free = leads
        .filter((lead) => lead.stage !== 'lost' && !shared.includes(lead))
        .sort((a, b) => a.brand_name.localeCompare(b.brand_name));
    return (
        <Section
            title={`What ${brand} sees`}
            level="h3"
            action={
                act &&
                free.length > 0 && (
                    <Button variant="secondary" onClick={() => setAdding(true)}>
                        <Plus aria-hidden="true" />
                        Share a {words.one}
                    </Button>
                )
            }
        >
            <p className="mb-3 max-w-2xl text-sm text-foreground-soft">
                {brand} sees the name and summary you write for it, and the stage as it changes. The contact only if you
                choose that.
            </p>
            {shared.length ? (
                <>
                    <Rows label={`Shared ${words.many}`}>
                        {shared.slice(0, shown).map((lead) => {
                            const row = sharedWith(programme, partnership.id, lead.id)!;
                            return (
                                <Row
                                    key={lead.id}
                                    id={lead.id}
                                    name={
                                        <TextLink href={href(`${words.page}/${lead.id}`)} className="text-base">
                                            {row.display_name}
                                        </TextLink>
                                    }
                                    detail={[
                                        row.summary,
                                        row.campaign && `Campaign: ${row.campaign.title}.`,
                                        row.share_contact && 'With the contact.',
                                        `Shared since ${onDay(row.registered_at, now).replace(/^on /, '')}.`,
                                    ]
                                        .filter(Boolean)
                                        .join(' ')}
                                    state={<Stage stage={row.stage} />}
                                    action={
                                        desk.stop && (
                                            <SharingActions {...{ lead, row, partnership, brand, desk, words }} />
                                        )
                                    }
                                />
                            );
                        })}
                    </Rows>
                    <More total={shared.length} shown={shown} onShow={setShown} />
                </>
            ) : (
                <EmptyRow>
                    {brand} sees none of your {words.many}.{!act && ' An owner or admin decides what is shared.'}
                </EmptyRow>
            )}
            <ShareSheet
                lead={null}
                leads={free}
                open={adding}
                onOpenChange={setAdding}
                {...{ partnership, brand, desk, words }}
            />
        </Section>
    );
}

/** A brief with the leads of this workspace that came from it. Only the Brand writes it. */
function Brief({ id, desk }: { id: string; desk: Desk }) {
    const { programme, href } = desk;
    const campaign = programme.campaigns.find((row) => row.id === id)!;
    const leads = programme.shared.filter((row) => row.campaign?.id === id && row.state === 'active');
    return (
        <article aria-labelledby={`brief-${id}`} className="rounded-lg border border-border bg-surface p-5 sm:p-6">
            <h3 id={`brief-${id}`} className="text-lg wrap-anywhere">
                {campaign.title}
            </h3>
            <p className="mt-2 max-w-prose wrap-anywhere whitespace-pre-line">{campaign.brief}</p>
            <Facts
                className="mt-5 border-t border-border pt-4"
                rows={[
                    ['Due', campaign.due_date && dateText(campaign.due_date)],
                    ['Shared with you', campaign.shared_at && fullDate(new Date(campaign.shared_at))],
                    [
                        'Your leads from it',
                        leads.length ? (
                            <span className="flex flex-wrap gap-x-3">
                                {leads.map((lead) => (
                                    <TextLink key={lead.id} href={href(`leads/${lead.source_id}`)}>
                                        {lead.display_name}
                                    </TextLink>
                                ))}
                            </span>
                        ) : (
                            'None yet. You choose the campaign when you share a lead.'
                        ),
                    ],
                ]}
            />
        </article>
    );
}

function Leave({
    partnership,
    brand,
    desk,
    words,
    onEnded,
}: {
    partnership: Partnership;
    brand: string;
    desk: Desk;
    words: Words;
    onEnded: () => void;
}) {
    const [asking, setAsking] = useState(false);
    const ended = useRef(false);
    const { shared, setups } = desk.programme;
    const claims = desk.programme.claims.filter((row) => row.partnership_id === partnership.id);
    const pending = claims.filter((row) => row.state === 'pending').length;
    const owed = owedSentence(claims);
    const setup = setups.find((row) => row.partnership_id === partnership.id);
    const kept = [
        setup?.details && 'your business details as you last shared them',
        setup?.submissions.length && 'your signed contracts',
    ].filter((item) => typeof item === 'string');
    const seen = shared.filter((row) => row.partnership_id === partnership.id && row.state === 'active').length;
    return (
        <>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" aria-label={`More for ${brand}`}>
                        <Ellipsis aria-hidden="true" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                    <DropdownMenuItem variant="danger" onSelect={() => setAsking(true)}>
                        End the partnership
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
            <ConfirmDialog
                open={asking}
                onOpenChange={setAsking}
                title={`End the partnership with ${brand}?`}
                description={
                    <Consequences
                        of={[
                            seen > 0 && `${brand} can no longer see ${count(seen, `shared ${words.one}`)}.`,
                            setup?.payout && `${brand} can no longer see your payout method.`,
                            !partnership.professional &&
                                `You can no longer read its briefs and offers${claims.length ? ', or your claims and rewards from it' : ''}.`,
                            pending > 0 &&
                                `${count(pending, 'claim that waits', 'claims that wait')} for a decision ${pending === 1 ? 'is' : 'are'} cancelled.`,
                            owed && `${owed} Agree on the delivery with ${brand} first.`,
                            kept.length > 0 && `${brand} keeps ${new Intl.ListFormat('en-GB').format(kept)}.`,
                            `Your own records stay. To connect again, you need an invitation or the sign-up link of ${brand}.`,
                        ]}
                    />
                }
                action="End partnership"
                onConfirm={async () => {
                    const outcome = await desk.stop!.endPartnership(partnership.id);
                    if (!outcome.ok) return notDone(outcome, 'Not ended');
                    ended.current = true;
                    onEnded();
                    return undefined;
                }}
                onCloseAutoFocus={(event) => ended.current && event.preventDefault()}
            />
        </>
    );
}

/** The Brands that a creator is connected to, with what is open in each. */
export function Brands({ partnerships, desk, words }: { partnerships: Partnership[]; desk: Desk; words: Words }) {
    const { programme, now, href } = desk;
    return partnerships.length ? (
        <Rows label="Brands">
            {partnerships
                .map((row) => ({ row, tasks: tasksOf(programme, row, 'creator', now) }))
                .sort(
                    (a, b) =>
                        Number(a.row.paused) - Number(b.row.paused) ||
                        b.tasks.length - a.tasks.length ||
                        brandName(programme, a.row.brand_id).localeCompare(brandName(programme, b.row.brand_id)),
                )
                .map(({ row, tasks }) => {
                    const leads = programme.shared.filter(
                        (lead) => lead.partnership_id === row.id && lead.state === 'active',
                    ).length;
                    const waiting = programme.claims.filter(
                        (claim) => claim.partnership_id === row.id && claim.state === 'pending',
                    ).length;
                    return (
                        <Row
                            key={row.id}
                            id={row.brand_id}
                            href={href(`brands/${row.brand_id}`)}
                            name={brandName(programme, row.brand_id)}
                            detail={
                                row.paused
                                    ? 'Suspended. It sees nothing of you now'
                                    : [
                                          leads ? `Sees ${count(leads, words.one)}` : `Sees no ${words.one}`,
                                          waiting && `${count(waiting, 'claim waits', 'claims wait')} for its decision`,
                                          ...tasks.slice(0, 2).map(({ title }) => title),
                                      ]
                                          .filter(Boolean)
                                          .join('. ')
                            }
                            state={
                                row.paused ? (
                                    <Badge variant="warning">Suspended</Badge>
                                ) : (
                                    tasks.length > 0 && <Badge variant="accent">{tasks.length} to do</Badge>
                                )
                            }
                            when={`Since ${fullDate(new Date(row.accepted_at))}`}
                        />
                    );
                })}
        </Rows>
    ) : (
        <EmptyRow>You are not connected to a Brand yet. A Brand invites you, by email or with a link.</EmptyRow>
    );
}
