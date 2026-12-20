import type { ColumnDef } from '@tanstack/react-table';
import { Button } from '@weavdash/ui/button';
import { cn } from '@weavdash/ui/cn';
import { Select, SelectItem } from '@weavdash/ui/select';
import { Stage, stages } from '@weavdash/ui/stage';
import { CalendarDays } from 'lucide-react';
import { AppLink } from '../../app/app-link';
import { DataTable } from '../shared/data-table';
import { stageName } from '../shared/events';
import { count, dayName, fullDate } from '../shared/format';
import { TextLink } from '../shared/text-link';
import { RelationshipThread } from '../shared/thread';
import { ListFrame, StageFilter, type ListProps } from './list';
import { isFiltered, REGISTRATION_SORTS, type RegistrationSort } from './model';
import { ROW, THREAD } from './history';
import { More, PRESSED, ROW_LINK } from './parts';
import { SidePart } from './record';
import { PAGE_SIZE, type Listing, type Registration } from './types';
import { useWide } from './use-wide';

type Row = Registration & { href: string; now: Date };

const COLUMNS: ColumnDef<Row, unknown>[] = [
    {
        id: 'name',
        header: 'Lead',
        cell: ({ row: { original } }) => (
            <AppLink href={original.href} className={ROW_LINK}>
                {original.display_name}
            </AppLink>
        ),
    },
    {
        id: 'partner',
        header: 'Partner',
        meta: { className: '@3xl:w-48' },
        cell: ({ row: { original } }) => original.partner_name,
    },
    {
        id: 'stage',
        header: 'Stage',
        meta: { className: '@3xl:w-44' },
        cell: ({ row: { original } }) => <Stage stage={original.stage} />,
    },
    {
        id: 'registered',
        header: 'Registered',
        meta: { className: 'text-foreground-soft @3xl:w-44', namesItself: true },
        cell: ({ row: { original } }) => (
            <>
                <span className="text-foreground-muted @3xl:hidden">Registered </span>
                {fullDate(new Date(original.registered_at))}
            </>
        ),
    },
    {
        id: 'changed',
        header: 'Last change',
        meta: { className: 'text-foreground-soft @3xl:w-36', namesItself: true },
        cell: ({ row: { original } }) =>
            original.shared_updated_at > original.registered_at ? (
                <>
                    <span className="text-foreground-muted @3xl:hidden">Changed </span>
                    {dayName(new Date(original.shared_updated_at), original.now)}
                </>
            ) : (
                // A stacked row stays short: it has its date of registration.
                <span className="hidden text-foreground-muted @3xl:inline">None</span>
            ),
    },
];
const ANY = 'any';

/** The leads that partners registered. A Brand reads them: name, stage and what the partner chose to share. */
export function BrandLeads({
    listing,
    all,
    now,
    recordHref,
    shown,
    onShow,
    ...list
}: ListProps & {
    listing: Listing<Registration>;
    /** Every registration, for the choices of the filters. */
    all: Registration[];
    now: Date;
    recordHref: (id: string) => string;
    shown: Record<string, number>;
    onShow: (key: string, count: number) => void;
}) {
    const { filters, onChange, words } = list;
    const [content, wide] = useWide(40);
    const unique = <Value extends { id: string }>(values: Value[]) => [
        ...new Map(values.map((value) => [value.id, value])).values(),
    ];
    const partners = unique(all.map((row) => ({ id: row.partnership_id, name: row.partner_name }))).sort((a, b) =>
        a.name.localeCompare(b.name),
    );
    const campaigns = unique(all.flatMap(({ campaign }) => (campaign ? [campaign] : [])));
    const { sort } = filters;
    const order = (asc: RegistrationSort, desc: RegistrationSort, first: RegistrationSort) => ({
        current: sort === asc ? ('asc' as const) : sort === desc ? ('desc' as const) : null,
        onToggle: () => onChange({ sort: sort === asc ? desc : sort === desc ? asc : first }),
    });
    const board = filters.view === 'board';
    const loaded = shown.all ?? PAGE_SIZE;
    const byPartners = count(new Set(listing.rows.map((row) => row.partnership_id)).size, 'partner');

    return (
        <ListFrame
            {...list}
            count={listing.total}
            summary={
                isFiltered(filters)
                    ? `${count(listing.total, words.one)} ${listing.total === 1 ? 'matches' : 'match'}.`
                    : `${count(listing.total, words.one)} from ${byPartners}. Each partner chooses what to share.`
            }
            filtersNode={
                <>
                    <Select
                        aria-label="Partner"
                        className="w-auto max-w-56"
                        value={filters.partner || ANY}
                        onValueChange={(partner) => onChange({ partner: partner === ANY ? '' : partner })}
                    >
                        <SelectItem value={ANY}>Every partner</SelectItem>
                        {partners.map(({ id, name }) => (
                            <SelectItem key={id} value={id}>
                                {name}
                            </SelectItem>
                        ))}
                    </Select>
                    {campaigns.length > 0 && (
                        <Select
                            aria-label="Campaign"
                            className="w-auto max-w-56"
                            value={filters.campaign || ANY}
                            onValueChange={(campaign) => onChange({ campaign: campaign === ANY ? '' : campaign })}
                        >
                            <SelectItem value={ANY}>Any campaign</SelectItem>
                            {campaigns.map(({ id, title }) => (
                                <SelectItem key={id} value={id}>
                                    {title}
                                </SelectItem>
                            ))}
                        </Select>
                    )}
                    <Button
                        variant="secondary"
                        aria-pressed={filters.recent}
                        onClick={() => onChange({ recent: !filters.recent })}
                        className={PRESSED}
                    >
                        <CalendarDays aria-hidden="true" />
                        Last 30 days
                    </Button>
                </>
            }
            stageNode={
                !board && (
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="min-w-0 flex-1 basis-40">
                            <StageFilter
                                value={filters.stage}
                                counts={listing.stageCounts}
                                wide={wide}
                                onChange={onChange}
                            />
                        </div>
                        {!wide && (
                            <Select
                                aria-label="Order"
                                className="w-auto flex-1 basis-40"
                                value={sort}
                                onValueChange={(value) => onChange({ sort: value as RegistrationSort })}
                            >
                                {Object.entries(REGISTRATION_SORTS).map(([value, label]) => (
                                    <SelectItem key={value} value={value}>
                                        {label}
                                    </SelectItem>
                                ))}
                            </Select>
                        )}
                    </div>
                )
            }
            empty={
                all.length === 0 && {
                    title: 'No lead is registered yet',
                    text: 'Your partners choose which of their leads they share with you. Shared leads appear here.',
                }
            }
        >
            <div ref={content}>
                {board ? (
                    <StageGroups listing={listing} recordHref={recordHref} shown={shown} onShow={onShow} />
                ) : (
                    <>
                        <DataTable
                            label="Registered leads"
                            columns={COLUMNS}
                            rows={listing.rows
                                .slice(0, loaded)
                                .map((row) => ({ ...row, href: recordHref(row.id), now }))}
                            orders={{
                                name: order('az', 'za', 'az'),
                                registered: order('oldest', 'newest', 'newest'),
                            }}
                        />
                        <More total={listing.total} shown={loaded} onShow={(next) => onShow('all', next)} />
                    </>
                )}
            </div>
        </ListFrame>
    );
}

/** The board of a Brand. Nothing moves here, so the stages may wrap where the columns have no room. */
function StageGroups({
    listing,
    recordHref,
    shown,
    onShow,
}: Pick<React.ComponentProps<typeof BrandLeads>, 'listing' | 'recordHref' | 'shown' | 'onShow'>) {
    return (
        <div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {stages.map(({ value, label }) => {
                const rows = listing.rows.filter(({ stage }) => stage === value);
                const loaded = shown[value] ?? PAGE_SIZE;
                if (!rows.length) return null;
                return (
                    <section
                        key={value}
                        aria-label={`${label}, ${rows.length}`}
                        className="rounded-lg bg-sunken/70 p-2"
                    >
                        <h2 className="flex items-center justify-between px-1.5 pt-1 pb-2.5 font-sans text-sm">
                            <Stage stage={value} className="font-semibold" />
                            <span className="tabular-nums">{rows.length}</span>
                        </h2>
                        <ul className="flex flex-col gap-2">
                            {rows.slice(0, loaded).map((row) => (
                                <li
                                    key={row.id}
                                    data-lead={row.id}
                                    className="relative rounded-md border border-border bg-surface p-3 text-sm transition-colors hover:border-border-field"
                                >
                                    <AppLink href={recordHref(row.id)} className={ROW_LINK}>
                                        {row.display_name}
                                    </AppLink>
                                    <span className="block text-foreground-soft">{row.partner_name}</span>
                                </li>
                            ))}
                        </ul>
                        <More
                            total={rows.length}
                            shown={loaded}
                            onShow={(next) => onShow(value, next)}
                            name={stageName(value)}
                        />
                    </section>
                );
            })}
        </div>
    );
}

/** A registered lead as the Brand may see it. Only the partner changes it. */
export function BrandRecord({ lead, now, href }: { lead: Registration; now: Date; href: (page: string) => string }) {
    const { campaign } = lead;
    /** The endpoint has the latest update only, and not what it was. */
    const events = [
        ...(lead.event === 'updated'
            ? [{ at: lead.shared_updated_at, title: `Last update. Now in ${stageName(lead.stage)}` }]
            : []),
        ...(campaign ? [{ at: campaign.linked_at, title: `Linked to the campaign ${campaign.title}` }] : []),
        { at: lead.registered_at, title: `Registered by ${lead.partner_name}` },
    ].sort((a, b) => b.at.localeCompare(a.at));
    return (
        <>
            <header className="mb-6 md:mb-8">
                <h1 tabIndex={-1} className="wrap-anywhere outline-none md:text-2xl">
                    {lead.display_name}
                </h1>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 text-foreground-soft">
                    A lead of
                    <TextLink href={href(`partners/${lead.partnership_id}`)}>{lead.partner_name}</TextLink>
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
                    <Stage stage={lead.stage} className="font-semibold" />
                    <RelationshipThread stage={lead.stage} />
                </div>
                <p className="mt-3 text-sm text-foreground-muted">
                    {lead.partner_name} keeps this up to date. You can read it, but not change it.
                </p>
            </header>
            <div className="grid items-start gap-x-10 gap-y-8 xl:grid-cols-[minmax(0,1fr)_17rem]">
                <div className="min-w-0 rounded-lg border border-border bg-surface">
                    {lead.summary && (
                        <section aria-labelledby="summary" className="border-b border-border px-5 py-5 sm:px-6">
                            <h2 id="summary" className="font-sans text-sm text-foreground-soft">
                                Summary from the partner
                            </h2>
                            <p className="mt-1 max-w-prose wrap-anywhere">{lead.summary}</p>
                        </section>
                    )}
                    <section aria-labelledby="events" className="relative py-4">
                        <h2 id="events" className="pb-2 pl-14 font-sans text-sm text-foreground-soft sm:pl-16 lg:pl-46">
                            What happened
                        </h2>
                        <ol className="relative">
                            <span
                                aria-hidden="true"
                                className={cn('absolute inset-y-3 ml-px w-0.5 rounded-full bg-progress', THREAD)}
                            />
                            {events.map(({ at, title }) => {
                                const day = dayName(new Date(at), now);
                                return (
                                    <li key={title} className={cn(ROW, 'items-center py-2')}>
                                        <p className="hidden text-right text-sm text-foreground-muted lg:block">
                                            {day}
                                        </p>
                                        <span aria-hidden="true" className="relative grid h-7 w-7 place-items-center">
                                            <span className="size-2.5 rounded-full border-2 border-progress bg-surface" />
                                        </span>
                                        <p className="min-w-0">
                                            {title}
                                            <span className="block text-sm text-foreground-muted lg:sr-only">
                                                {day}
                                            </span>
                                        </p>
                                    </li>
                                );
                            })}
                        </ol>
                    </section>
                </div>
                <aside
                    aria-label="Details"
                    className="grid content-start gap-x-10 gap-y-7 md:grid-cols-2 xl:grid-cols-1"
                >
                    <SidePart title="Contact">
                        {lead.share_contact && (lead.contact_name ?? lead.contact_email) ? (
                            <div className="text-sm">
                                <p>{lead.contact_name}</p>
                                {lead.contact_email && (
                                    <a
                                        href={`mailto:${lead.contact_email}`}
                                        className="inline-flex min-h-control items-center rounded-sm font-semibold wrap-anywhere text-primary underline underline-offset-4"
                                    >
                                        {lead.contact_email}
                                    </a>
                                )}
                            </div>
                        ) : (
                            <p className="text-sm text-foreground-muted">
                                {lead.share_contact
                                    ? 'The partner shares the contact, but none is entered.'
                                    : 'The partner does not share the contact.'}
                            </p>
                        )}
                    </SidePart>
                    <SidePart title="Campaign">
                        {campaign ? (
                            <TextLink href={href(`campaigns/${campaign.id}`)}>{campaign.title}</TextLink>
                        ) : (
                            <p className="text-sm text-foreground-muted">Not linked to a campaign.</p>
                        )}
                    </SidePart>
                    <SidePart title="Partner">
                        <TextLink href={href(`partners/${lead.partnership_id}`)}>{lead.partner_name}</TextLink>
                        <p className="text-sm text-foreground-soft">
                            Partner since {fullDate(new Date(lead.partner_since))}
                        </p>
                    </SidePart>
                </aside>
            </div>
        </>
    );
}
