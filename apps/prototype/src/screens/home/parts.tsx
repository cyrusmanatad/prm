import { Badge } from '@weavdash/ui/badge';
import { Button } from '@weavdash/ui/button';
import { cn } from '@weavdash/ui/cn';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@weavdash/ui/dropdown-menu';
import { Stage, stages as allStages, type StageValue } from '@weavdash/ui/stage';
import { Download } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { AppLink } from '../../app/app-link';
import { money } from '../shared/format';
import type { HomeModel, Hub, Note, Relationship } from './model';
import { TextLink } from '../shared/text-link';
import { RelationshipThread, ThreadLine } from '../shared/thread';

/** A titled part of Home. */
export function Part({
    title,
    link,
    hideTitle,
    className,
    children,
}: {
    title: string;
    link?: Note;
    hideTitle?: boolean;
    className?: string;
    children: ReactNode;
}) {
    const id = useId();
    return (
        <section aria-labelledby={id} className={cn('min-w-0', className)}>
            <div
                className={cn(
                    'mb-2 flex min-h-control flex-wrap items-center justify-between gap-x-6',
                    hideTitle && 'sr-only',
                )}
            >
                <h2 id={id}>{title}</h2>
                {link && <TextLink href={link.href}>{link.text}</TextLink>}
            </div>
            {children}
        </section>
    );
}

export function Notes({ notes }: { notes: Note[] }) {
    if (!notes.length) return null;
    return (
        <ul className="text-sm text-foreground-soft">
            {notes.map(({ text, link, href }) => (
                <li key={text} className="flex flex-wrap items-center gap-x-2">
                    {text} <TextLink href={href}>{link}</TextLink>
                </li>
            ))}
        </ul>
    );
}

/** Stages as plain rows, for the side of the page. */
export function StageList({ stages }: { stages: HomeModel['pipeline']['stages'] }) {
    return (
        <dl>
            {stages.map(({ value, count }) => (
                <div
                    key={value}
                    className="flex items-center justify-between border-b border-border py-2 last:border-b-0"
                >
                    <dt>
                        <Stage stage={value} />
                    </dt>
                    <dd className={cn('font-semibold tabular-nums', !count && 'font-normal text-foreground-muted')}>
                        {count}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

/**
 * The pipeline as a piece of cloth: one upright line for each stage, and the thread through all of them, over and
 * under. Lost leads left the cloth, so the thread does not reach them. Rows where the width is missing.
 */
export function StageCloth({ stages }: { stages: HomeModel['pipeline']['stages'] }) {
    return (
        <div className="@container">
            <dl className="relative rounded-lg border border-border bg-surface @4xl:grid @4xl:grid-cols-7">
                <ThreadLine className="top-0 bottom-12 left-5 @4xl:hidden" />
                <span
                    aria-hidden="true"
                    className="absolute top-13 left-0 hidden h-1.5 w-[calc(600%/7-0.5rem)] rounded-r-full bg-progress @4xl:block"
                />
                {stages.map(({ value, count, totals }, index) => {
                    const over = index % 2 === 1;
                    return (
                        <div
                            key={value}
                            className={cn(
                                'relative grid grid-cols-[minmax(0,1fr)_auto_2rem] items-center gap-x-4 border-t border-border py-2.5 pr-5 pl-11',
                                '@4xl:flex @4xl:flex-col @4xl:items-start @4xl:border-t-0 @4xl:border-l @4xl:px-4 @4xl:pt-3.5 @4xl:pb-4 ',
                                index === 0 && 'border-t-0 @4xl:border-l-0',
                                value === 'lost' && 'border-dashed border-border-control',
                            )}
                        >
                            {index > 0 && value !== 'lost' && over && (
                                // Here the upright line lies on the thread.
                                <span
                                    aria-hidden="true"
                                    className="absolute top-12 -left-0.75 hidden h-3.5 w-1.25 border-x-2 border-surface bg-border-control @4xl:block"
                                />
                            )}
                            <dt className="@4xl:mb-9">
                                <Stage stage={value} className="@4xl:gap-1.5 @4xl:[&_svg]:w-6" />
                            </dt>
                            <dd
                                className={cn(
                                    'col-start-3 row-start-1 text-right font-display text-lg font-bold tabular-nums @4xl:text-xl',
                                    !count && 'text-foreground-muted',
                                )}
                            >
                                {count}
                            </dd>
                            {totals.length > 0 && (
                                <dd className="col-start-2 row-start-1 text-right text-xs text-foreground-muted @4xl:mt-1 @4xl:text-left">
                                    {totals.map((total) => (
                                        <span key={total.currency} className="block">
                                            {money(total)}
                                        </span>
                                    ))}
                                </dd>
                            )}
                        </div>
                    );
                })}
            </dl>
        </div>
    );
}

const stageLabel = (stage: StageValue) => allStages.find(({ value }) => value === stage)?.label;

/** A record link that covers its row, which is the target for a finger. The row is `relative`. */
const ROW_LINK =
    'rounded-sm font-semibold underline-offset-4 after:absolute after:inset-0 hover:text-primary hover:underline';

export function Relationships({ rows }: { rows: Relationship[] }) {
    return (
        <ul className="rounded-lg border border-border bg-surface">
            {rows.map(({ id, name, href, event, when, stage, facts }) => (
                <li
                    key={id}
                    className="group relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 border-t border-border-subtle px-5 py-3.5 first:border-t-0 sm:px-6"
                >
                    <AppLink href={href} className={cn('w-fit max-w-full truncate', ROW_LINK)}>
                        {name}
                    </AppLink>
                    {stage ? (
                        <RelationshipThread stage={stage} className="justify-self-end" />
                    ) : (
                        <span className="text-sm text-foreground-muted">{when}</span>
                    )}
                    <p className="text-sm text-foreground-soft">
                        {event}
                        {stage && <span className="block text-foreground-muted sm:inline sm:pl-2.5">{when}</span>}
                    </p>
                    {stage && (
                        <p className="text-right text-sm">
                            <span className="block font-medium sm:inline">{stageLabel(stage)}</span>
                            <span className="block text-foreground-soft sm:inline sm:pl-2.5">{facts}</span>
                        </p>
                    )}
                </li>
            ))}
        </ul>
    );
}

/** The same relationships for the side of the page: who it is, how far it has come, and what happened last. */
export function Recent({ rows }: { rows: Relationship[] }) {
    return (
        <ul>
            {rows.map(({ id, name, href, event, when, stage }) => (
                <li key={id} className="relative border-b border-border py-3 text-sm last:border-b-0">
                    <p className="flex justify-between gap-3">
                        <AppLink href={href} className={cn('truncate', ROW_LINK)}>
                            {name}
                        </AppLink>
                        <span className="shrink-0 text-foreground-muted">{when}</span>
                    </p>
                    {stage && (
                        <p className="my-0.5 flex items-center gap-3">
                            <RelationshipThread stage={stage} />
                            <span className="font-medium">{stageLabel(stage)}</span>
                        </p>
                    )}
                    <p className="text-foreground-soft">{event}</p>
                </li>
            ))}
        </ul>
    );
}

/** A plan limit that is nearly reached. */
export function LimitNote({ limit }: { limit: NonNullable<HomeModel['limit']> }) {
    return (
        <p className="mb-5 flex flex-wrap items-center gap-x-3 rounded-md bg-warning-soft px-4 py-1 text-sm font-medium text-warning">
            {limit.text}
            <TextLink href={limit.link.href}>{limit.link.text}</TextLink>
        </p>
    );
}

/** What the Professional Hub adds to Home: the plan with its limits, money for the owner, and exports. */
export function HubPart({ hub, onExport }: { hub: Hub; onExport: (name: string) => void }) {
    return (
        <Part title="Plan and records" className="border-t border-border pt-8">
            <div className="grid gap-x-12 gap-y-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto]">
                <div>
                    <p className="flex flex-wrap items-center gap-2 font-semibold">
                        {hub.plan}
                        <Badge variant={hub.active ? 'success' : 'danger'}>{hub.active ? 'Active' : 'Ended'}</Badge>
                    </p>
                    <p className="text-sm text-foreground-soft">{hub.planText}</p>
                    <TextLink href={hub.planLink.href}>{hub.planLink.text}</TextLink>
                </div>
                <dl className="flex flex-col gap-3 text-sm">
                    {hub.usage.map(({ label, used, limit, near }) => (
                        <div key={label} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1.5">
                            <dt>{label}</dt>
                            <dd className="tabular-nums">
                                {near && <span className="mr-2 font-semibold text-warning">Close to the limit</span>}
                                {used} of {limit}
                            </dd>
                            <dd aria-hidden="true" className="col-span-2 h-1 rounded-full bg-border">
                                <div
                                    className={cn('h-full rounded-full', near ? 'bg-warning' : 'bg-foreground-muted')}
                                    style={{ width: `${Math.min(100, (used / limit) * 100)}%` }}
                                />
                            </dd>
                        </div>
                    ))}
                </dl>
                <div className="flex flex-col items-start gap-1">
                    {hub.money?.map(({ text, href }) => (
                        <TextLink key={text} href={href}>
                            {text}
                        </TextLink>
                    ))}
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="secondary" className="mt-1">
                                <Download aria-hidden="true" />
                                Download as CSV
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            {hub.exports.map((name) => (
                                <DropdownMenuItem key={name} onSelect={() => onExport(name)}>
                                    {name}
                                </DropdownMenuItem>
                            ))}
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </div>
        </Part>
    );
}
