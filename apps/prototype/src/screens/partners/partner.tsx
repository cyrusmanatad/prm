import { Badge } from '@weavdash/ui/badge';
import { Button } from '@weavdash/ui/button';
import { ConfirmDialog } from '@weavdash/ui/confirm-dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@weavdash/ui/dropdown-menu';
import { Notice } from '@weavdash/ui/notice';
import { Stage } from '@weavdash/ui/stage';
import { Ellipsis } from 'lucide-react';
import { useRef, useState } from 'react';
import { CampaignRow } from '../campaigns/campaigns';
import { More } from '../leads/parts';
import { SidePart } from '../leads/record';
import { PAGE_SIZE } from '../leads/types';
import { EventThread } from '../programme/event-thread';
import type { Desk } from '../programme/desk';
import { isOpen, offerState, onDay, rewardText, ruleText, type Tab } from '../programme/model';
import { eventsOf, owedSentence, tasksOf } from '../programme/news';
import { Consequences, EmptyRow, notDone, Quiet, Row, Rows, Section } from '../programme/parts';
import { RecordParts, Waiting, type Part } from '../programme/record';
import type { Partnership, SharedLead, SharedProfile } from '../programme/types';
import { ClaimRow } from '../rewards/rewards';
import { SetupParts } from '../setup/brand-setup';
import { count, fullDate } from '../shared/format';

/** Everything that a Brand and one partner share. */
export function PartnerRecord({
    partner,
    desk,
    layout,
    tab,
    onEnded,
}: {
    partner: Partnership;
    desk: Desk;
    layout: 'tabs' | 'page';
    tab: Tab;
    onEnded: () => void;
}) {
    const { programme, act, now, href } = desk;
    const name = partner.creator_name;
    const leads = programme.shared
        .filter((row) => row.partnership_id === partner.id && row.state === 'active')
        .sort((a, b) => b.registered_at.localeCompare(a.registered_at));
    const campaigns = programme.campaigns.filter((row) => row.partnership_id === partner.id);
    const claims = programme.claims.filter((row) => row.partnership_id === partner.id);
    const offers = programme.offers.filter((row) => row.audience.includes(partner.id) && isOpen(row, now));
    const setup = programme.setups.find((row) => row.partnership_id === partner.id);
    const tasks = tasksOf(programme, partner, 'brand', now);
    const level = 'h3';
    const waits = (part: Tab) => tasks.some((task) => task.tab === part);

    const overview = (
        <div className="grid items-start gap-x-10 gap-y-8 xl:grid-cols-[minmax(0,1fr)_17rem]">
            <div className="min-w-0 rounded-lg border border-border bg-surface">
                <Waiting
                    title="What waits for you"
                    nothing="Nothing waits here now."
                    tasks={tasks}
                    acts={act !== null}
                    hrefOf={(task) =>
                        task.claim ? href(`rewards/${task.claim}`) : href(`partners/${partner.id}`, { tab: task.tab })
                    }
                />
                <EventThread
                    title={`${name} and you`}
                    events={eventsOf(programme, partner, 'brand')}
                    now={now}
                    href={href}
                />
            </div>
            <aside
                aria-label="About the partner"
                className="grid content-start gap-x-10 gap-y-7 md:grid-cols-2 xl:grid-cols-1"
            >
                <About partner={partner} />
            </aside>
        </div>
    );
    const parts: Part[] = [
        { id: 'overview', label: 'Overview', content: overview },
        { id: 'leads', label: 'Leads', count: leads.length, content: <PartnerLeads {...{ leads, desk, name }} /> },
        ...(!setup
            ? []
            : [
                  {
                      id: 'campaigns' as const,
                      label: 'Campaigns',
                      count: campaigns.length,
                      content: campaigns.length ? (
                          <Rows label="Campaigns">
                              {campaigns.map((row) => (
                                  <CampaignRow key={row.id} campaign={row} desk={desk} plain />
                              ))}
                          </Rows>
                      ) : (
                          <EmptyRow>No brief is shared with {name}.</EmptyRow>
                      ),
                  },
                  {
                      id: 'rewards' as const,
                      label: 'Rewards',
                      count: claims.length,
                      waits: waits('rewards'),
                      content: (
                          <div className="flex flex-col gap-8">
                              <Section title="Claims" level={level}>
                                  {claims.length ? (
                                      <Rows label="Claims">
                                          {claims.map((claim) => (
                                              <ClaimRow
                                                  key={claim.id}
                                                  claim={claim}
                                                  programme={programme}
                                                  href={href}
                                                  plain
                                              />
                                          ))}
                                      </Rows>
                                  ) : (
                                      <EmptyRow>{name} has not claimed a reward yet.</EmptyRow>
                                  )}
                              </Section>
                              <Section title={`Offers that ${name} can claim`} level={level}>
                                  {offers.length ? (
                                      <Rows label="Offers">
                                          {offers.map((offer) => (
                                              <Row
                                                  key={offer.id}
                                                  id={offer.id}
                                                  href={href(`rewards/${offer.id}`)}
                                                  name={offer.title}
                                                  detail={`${rewardText(offer)} for ${ruleText(offer)}`}
                                                  state={
                                                      <Badge variant={offerState(offer, now).variant}>
                                                          {offerState(offer, now).label}
                                                      </Badge>
                                                  }
                                              />
                                          ))}
                                      </Rows>
                                  ) : (
                                      <EmptyRow>No open offer is meant for {name}.</EmptyRow>
                                  )}
                              </Section>
                          </div>
                      ),
                  },
                  {
                      id: 'setup' as const,
                      label: 'Setup',
                      waits: waits('setup'),
                      content: <SetupParts {...{ partner, setup, desk, level }} />,
                  },
              ]),
    ];
    return (
        <>
            <header className="mb-4 flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
                <div className="min-w-0 flex-1 basis-72">
                    <h1 tabIndex={-1} className="wrap-anywhere outline-none md:text-2xl">
                        {name}
                    </h1>
                    <p className="mt-1 text-foreground-soft">Partner since {fullDate(new Date(partner.accepted_at))}</p>
                </div>
                {desk.stop && <EndPartnership partner={partner} desk={desk} onEnded={onEnded} />}
            </header>
            {partner.paused ? (
                <Notice kind="paused" title={`The workspace of ${name} is suspended.`}>
                    <p>
                        Nothing is shared while that lasts, so there is nothing to show. You can still end the
                        partnership.
                    </p>
                </Notice>
            ) : (
                <RecordParts
                    {...{ layout, parts, tab, name }}
                    hrefOf={(part) => href(`partners/${partner.id}`, part === 'overview' ? {} : { tab: part })}
                />
            )}
        </>
    );
}

function EndPartnership({ partner, desk, onEnded }: { partner: Partnership; desk: Desk; onEnded: () => void }) {
    const [asking, setAsking] = useState(false);
    const ended = useRef(false);
    const name = partner.creator_name;
    const claims = desk.programme.claims.filter((row) => row.partnership_id === partner.id);
    const pending = claims.filter((row) => row.state === 'pending').length;
    const owed = owedSentence(claims);
    const setup = desk.programme.setups.find((row) => row.partnership_id === partner.id);
    const kept = [
        claims.length > pending && 'the decided claims',
        setup?.details && 'the business details as last shared',
        setup?.submissions.length && 'the signed contracts',
    ].filter((item) => typeof item === 'string');
    return (
        <>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" aria-label={`More for ${name}`}>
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
                title={`End the partnership with ${name}?`}
                description={
                    <Consequences
                        of={[
                            `You can no longer see their leads${setup?.payout ? ' and payout method' : ''}, and they can no longer read your briefs and offers.`,
                            pending > 0 &&
                                `${count(pending, 'claim that waits', 'claims that wait')} for a decision ${pending === 1 ? 'is' : 'are'} cancelled.`,
                            owed &&
                                `${owed} You can still record the delivery, but their name ${setup?.payout ? 'and payout method are' : 'is'} no longer shown with it. Agree with them first.`,
                            kept.length > 0 && `You keep ${new Intl.ListFormat('en-GB').format(kept)}.`,
                            desk.programme.joinLink
                                ? 'To work together again, invite them, or they use your sign-up link, which is on.'
                                : 'To work together again, you need to invite them.',
                        ]}
                    />
                }
                action="End partnership"
                onConfirm={async () => {
                    const outcome = await desk.stop!.endPartnership(partner.id);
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

function About({ partner }: { partner: Partnership }) {
    const { profile } = partner;
    if (!profile)
        return (
            <SidePart title="Profile">
                <Quiet>{partner.creator_name} has not written a profile for Brands.</Quiet>
            </SidePart>
        );
    return <Profile profile={profile} />;
}

export function Profile({ profile }: { profile: SharedProfile }) {
    const link =
        'inline-flex min-h-control items-center rounded-sm text-sm font-semibold wrap-anywhere text-primary underline underline-offset-4 hover:text-primary-hover';
    return (
        <>
            {profile.description && (
                <SidePart title="About">
                    <p className="text-sm wrap-anywhere">{profile.description}</p>
                </SidePart>
            )}
            <SidePart title="Contact">
                <p className="text-sm">{profile.contact_name}</p>
                <a href={`mailto:${profile.contact_email}`} className={link}>
                    {profile.contact_email}
                </a>
                {profile.website_url && (
                    // The address is invented and leads nowhere, so the prototype shows it as text.
                    <p className="text-sm wrap-anywhere">{profile.website_url.replace('https://', '')}</p>
                )}
            </SidePart>
        </>
    );
}

function PartnerLeads({ leads, desk: { now, href }, name }: { leads: SharedLead[]; desk: Desk; name: string }) {
    const [shown, setShown] = useState(PAGE_SIZE);
    if (!leads.length) return <EmptyRow>{name} has not registered a lead yet.</EmptyRow>;
    return (
        <div>
            <Rows label="Leads">
                {leads.slice(0, shown).map((lead) => (
                    <Row
                        key={lead.id}
                        id={lead.id}
                        href={href(`leads/${lead.id}`)}
                        name={lead.display_name}
                        detail={lead.summary || undefined}
                        state={<Stage stage={lead.stage} />}
                        when={
                            lead.event === 'updated'
                                ? `Changed ${onDay(lead.shared_updated_at, now)}`
                                : `Registered ${onDay(lead.registered_at, now)}`
                        }
                    />
                ))}
            </Rows>
            <More total={leads.length} shown={shown} onShow={setShown} />
        </div>
    );
}
