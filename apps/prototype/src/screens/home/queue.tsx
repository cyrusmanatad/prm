import { Button } from '@weavdash/ui/button';
import { cn } from '@weavdash/ui/cn';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuTrigger,
} from '@weavdash/ui/dropdown-menu';
import { Check, Clock } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { AppLink } from '../../app/app-link';
import { shortDay } from './format';
import type { HomeModel, QueueItem } from './model';
import { Loop, ThreadLine } from './thread';

export interface QueueActions {
    now: Date;
    /** Takes an item off the list and says what happened. */
    onRemove: (item: QueueItem, message: string) => void;
}

const COMPACT_ROWS = 6;

/**
 * What needs the person, in order. Each row has its time, its subject and one next step. The compact form has no
 * groups and starts with the first rows.
 */
export function Queue({
    queue: { groups, more },
    compact,
    ...actions
}: QueueActions & { queue: HomeModel['queue']; compact?: boolean }) {
    const id = useId();
    const [all, setAll] = useState(false);
    if (!groups.length) return <QueueDone />;
    const items = groups.flatMap((group) => group.items);
    const shown = compact && !all ? items.slice(0, COMPACT_ROWS) : items;
    const hidden = items.length - shown.length;
    const reserve = shown.some(({ movable }) => movable);
    return (
        <div className="relative rounded-lg border border-border bg-surface">
            <ThreadLine className={cn('top-0 bottom-0', compact ? COMPACT_THREAD : THREAD)} />
            {compact ? (
                <ul>
                    {shown.map((item, index) => (
                        <Row key={item.id} item={item} index={index} compact reserve={reserve} {...actions} />
                    ))}
                </ul>
            ) : (
                groups.map((group, groupIndex) => (
                    <section key={group.title} aria-labelledby={`${id}-${groupIndex}`} className="relative">
                        {groupIndex > 0 && <Weft index={items.indexOf(group.items[0]!)} />}
                        <h3
                            id={`${id}-${groupIndex}`}
                            className="relative pt-5 pb-1 pl-14 font-sans text-sm text-foreground-soft sm:pl-16 lg:pl-46"
                        >
                            {group.title}
                        </h3>
                        <ul>
                            {group.items.map((item, index) => (
                                <Row
                                    key={item.id}
                                    item={item}
                                    index={items.indexOf(item)}
                                    first={index === 0}
                                    reserve={reserve}
                                    {...actions}
                                />
                            ))}
                        </ul>
                    </section>
                ))
            )}
            {(more.length > 0 || hidden > 0) && (
                <div className={cn('relative flex flex-wrap gap-x-6 py-2 pr-5 pl-14 sm:pl-16', !compact && 'lg:pl-46')}>
                    <Weft index={shown.length} compact={compact} />
                    {hidden > 0 && (
                        <Button variant="ghost" className="-ml-4" onClick={() => setAll(true)}>
                            Show {hidden} more
                        </Button>
                    )}
                    {hidden === 0 &&
                        more.map(({ text, href }) => (
                            <TextLink key={text} href={href}>
                                {text}
                            </TextLink>
                        ))}
                </div>
            )}
        </div>
    );
}

/** Where the thread runs: the middle of the column that holds the loops. */
const COMPACT_THREAD = 'left-7 sm:left-9';
const THREAD = `${COMPACT_THREAD} lg:left-39`;

/** The line between two rows. It passes over the thread, then under the next time, as in a woven cloth. */
function Weft({ index, compact }: { index: number; compact?: boolean }) {
    return (
        <span aria-hidden="true" className="absolute inset-x-0 top-0 h-px bg-border">
            <span
                className={cn(
                    'absolute',
                    compact ? COMPACT_THREAD : THREAD,
                    index % 2
                        ? '-top-1 h-2.25 w-1 bg-progress'
                        : '-top-0.5 -ml-1 h-1.25 w-3 border-y-2 border-surface bg-border',
                )}
            />
        </span>
    );
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
    return (
        <AppLink
            href={href}
            className="inline-flex min-h-control items-center rounded-sm text-sm font-semibold text-primary underline decoration-primary-soft decoration-2 underline-offset-4 transition-colors hover:text-primary-hover hover:decoration-current"
        >
            {children}
        </AppLink>
    );
}

function Row({
    item,
    index,
    first = index === 0,
    compact,
    reserve,
    now,
    onRemove,
}: QueueActions & {
    item: QueueItem;
    index: number;
    first?: boolean;
    compact?: boolean;
    /** Leaves the place of the move menu free, so that the steps of all rows line up. */
    reserve: boolean;
}) {
    const { name, href, detail, when, late, step, reminder, movable } = item;
    const whenColour = late ? 'font-semibold text-danger' : 'text-foreground-muted';
    return (
        <li
            data-queue-item={item.id}
            className={cn(
                'relative grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 py-3.5 pr-3 pl-4 sm:grid-cols-[1.75rem_minmax(0,1fr)_auto] sm:pl-6',
                !compact && 'lg:grid-cols-[6.75rem_1.75rem_minmax(0,1fr)_auto]',
            )}
        >
            {!first && <Weft index={index} compact={compact} />}
            <Loop late={late} className={cn('col-start-1 row-start-1 -mt-1', !compact && 'lg:col-start-2')} />
            <div className={cn('col-start-2 row-start-1 min-w-0', !compact && 'lg:contents')}>
                {!compact && (
                    <p className={cn('text-sm lg:col-start-1 lg:row-start-1 lg:pt-0.5 lg:text-right', whenColour)}>
                        {when}
                    </p>
                )}
                <div className={cn('min-w-0', !compact && 'lg:col-start-3 lg:row-start-1')}>
                    <p className="flex flex-wrap items-baseline gap-x-2.5">
                        <AppLink
                            href={href}
                            className="rounded-sm font-semibold underline-offset-4 hover:text-primary hover:underline"
                        >
                            {name}
                        </AppLink>
                        {compact && <span className={cn('text-sm', whenColour)}>{when}</span>}
                    </p>
                    <p className="text-sm text-foreground-soft">{detail}</p>
                </div>
            </div>
            <div
                className={cn(
                    'col-start-2 mt-2.5 flex items-center gap-1 sm:col-start-3 sm:row-start-1 sm:mt-0 sm:self-center',
                    !compact && 'lg:col-start-4',
                    reserve && !movable && 'sm:mr-10',
                )}
            >
                {reminder ? (
                    <Button
                        variant="secondary"
                        aria-label={`${step}: ${reminder}`}
                        onClick={() => onRemove(item, `Done: ${reminder}.`)}
                    >
                        <Check aria-hidden="true" />
                        {step}
                    </Button>
                ) : (
                    <Button asChild variant="secondary">
                        <AppLink href={href} aria-label={`${step}: ${name}`}>
                            {step}
                        </AppLink>
                    </Button>
                )}
                {movable && <MoveMenu item={item} now={now} onRemove={onRemove} />}
            </div>
        </li>
    );
}

const DELAYS = [
    { text: 'Tomorrow', days: 1 },
    { text: 'In three days', days: 3 },
    { text: 'In a week', days: 7 },
];

function MoveMenu({ item, now, onRemove }: QueueActions & { item: QueueItem }) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label={`Move to a later day: ${item.name}`}>
                    <Clock aria-hidden="true" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
                align="end"
                onCloseAutoFocus={(event) => {
                    // The row is gone, and the page has moved the focus to the next one.
                    if (!document.querySelector(`[data-queue-item="${item.id}"]`)) event.preventDefault();
                }}
            >
                <DropdownMenuLabel>Move to a later day</DropdownMenuLabel>
                {DELAYS.map(({ text, days }) => {
                    const day = shortDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + days));
                    return (
                        <DropdownMenuItem key={text} onSelect={() => onRemove(item, `${item.name} moved to ${day}.`)}>
                            {text}
                            <span className="ml-auto pl-6 text-foreground-muted">{day}</span>
                        </DropdownMenuItem>
                    );
                })}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

/** The thread is tied off. */
function QueueDone() {
    return (
        <div className="flex items-center gap-5 rounded-lg border border-border bg-surface px-6 py-7">
            <svg
                viewBox="0 0 96 40"
                width="96"
                height="40"
                aria-hidden="true"
                focusable="false"
                fill="none"
                strokeLinecap="round"
                className="shrink-0 stroke-progress"
                strokeWidth="4"
            >
                <path d="M2 24H40C56 24 64 8 52 8C40 8 42 32 58 32C72 32 70 14 58 16C50 17 54 24 64 24C74 24 80 22 90 14" />
            </svg>
            <div>
                <p className="font-semibold">All done for now</p>
                <p className="text-sm text-foreground-soft">New work appears here when it needs you.</p>
            </div>
        </div>
    );
}
