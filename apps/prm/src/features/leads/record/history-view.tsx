import { Button } from '@weavdash/ui/button';
import { cn } from '@weavdash/ui/cn';
import { StageMark } from '@weavdash/ui/stage';
import { Mail, MessageCircle, NotebookPen, Phone, Reply, type LucideIcon } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { time } from '../../../lib/format';
import { fieldValue } from './due';
import { daysOf, type HistoryEntry, type Show } from './history';
import { ROW, THREAD } from './thread';

const PART = 15;
const ICONS: Partial<Record<HistoryEntry['kind'], LucideIcon>> = {
    note: NotebookPen,
    call: Phone,
    email: Mail,
    chat: MessageCircle,
    reply: Reply,
};
const SHOWS: { show: Show; label: string }[] = [
    { show: 'all', label: 'Everything' },
    { show: 'conversation', label: 'Conversations' },
    { show: 'change', label: 'Changes' },
];

/** What happened, newest first, on one thread. It is drawn in parts, so that a long relationship opens at once. */
export function HistoryView({ entries, complete, now }: { entries: HistoryEntry[]; complete: boolean; now: Date }) {
    const title = useId();
    const list = useRef<HTMLElement>(null);
    const [show, setShow] = useState<Show>('all');
    const [shown, setShown] = useState(PART);
    const chosen = entries.filter(({ group }) => show === 'all' || group === show);
    const visible = chosen.slice(0, shown);
    const rest = chosen.length - visible.length;

    function older() {
        flushSync(() => setShown(shown + PART));
        list.current?.querySelectorAll<HTMLElement>('[data-entry]')[shown]?.focus();
    }

    return (
        <section aria-labelledby={title} ref={list}>
            <div className="relative flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 pr-4 pl-14 sm:pl-16 lg:pl-46">
                <h2 id={title} className="font-sans text-sm text-foreground-soft">
                    What happened
                </h2>
                <div role="group" aria-label="Show" className="-mx-2 flex flex-wrap">
                    {SHOWS.map(({ show: value, label }) => (
                        <button
                            key={value}
                            type="button"
                            aria-pressed={show === value}
                            onClick={() => {
                                setShow(value);
                                setShown(PART);
                            }}
                            className={cn(
                                'min-h-control rounded-md px-2.5 text-sm font-medium text-foreground-soft transition-colors hover:bg-primary-wash',
                                show === value && 'text-primary underline decoration-2 underline-offset-6',
                            )}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            </div>
            {daysOf(visible, now, show === 'all').map(({ day, silence, entries: rows }) => (
                <div key={`${day}-${rows[0]?.id}`}>
                    {silence && (
                        <p className={cn(ROW, 'py-2 text-sm text-foreground-muted')}>
                            <span
                                aria-hidden="true"
                                className={cn('absolute inset-y-0 ml-px w-0.5 bg-surface', THREAD)}
                            />
                            <span
                                aria-hidden="true"
                                className={cn('absolute inset-y-1 border-l-3 border-dotted border-progress', THREAD)}
                            />
                            <span className="col-start-2 lg:col-start-3">{silence}</span>
                        </p>
                    )}
                    <h3 className="sr-only">{day}</h3>
                    <ol>
                        {rows.map((entry, index) => (
                            <Entry key={entry.id} entry={entry} day={index === 0 ? day : undefined} />
                        ))}
                    </ol>
                </div>
            ))}
            <div className="relative flex flex-wrap items-center gap-x-3 py-4 pr-4 pl-14 text-sm text-foreground-muted sm:pl-16 lg:pl-46">
                {!chosen.length ? (
                    show === 'conversation' ? (
                        'No conversation is logged yet.'
                    ) : (
                        'Nothing is recorded yet.'
                    )
                ) : rest > 0 ? (
                    <>
                        <Button variant="secondary" onClick={older}>
                            Show {Math.min(PART, rest)} older
                        </Button>
                        <span className="tabular-nums">
                            {visible.length} of {chosen.length}
                        </span>
                    </>
                ) : complete ? (
                    'This is where it started.'
                ) : (
                    'These are the latest 50 entries. Older ones are kept, but cannot be shown yet.'
                )}
            </div>
        </section>
    );
}

function Entry({
    entry: { group, kind, title, text, stage, at },
    day,
}: {
    entry: HistoryEntry;
    /** For the first entry of a day. */
    day: string | undefined;
}) {
    const talk = group === 'conversation';
    return (
        <li data-entry="" tabIndex={-1} className={cn(ROW, 'rounded-sm -outline-offset-2', talk ? 'py-3' : 'py-1.5')}>
            <p className="hidden text-right text-sm text-foreground-muted lg:block lg:pt-1">
                {day && (
                    <span aria-hidden="true" className="block font-medium text-foreground-soft">
                        {day}
                    </span>
                )}
            </p>
            <Knot kind={kind} stage={Boolean(stage)} />
            <div className="min-w-0 pt-1">
                {day && (
                    <p aria-hidden="true" className="text-sm font-medium text-foreground-soft lg:hidden">
                        {day}
                    </p>
                )}
                <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
                    {stage && <StageMark stage={stage} className="self-center" />}
                    <span
                        className={cn(
                            'min-w-0 wrap-anywhere',
                            talk || stage ? 'font-semibold' : 'text-foreground-soft',
                        )}
                    >
                        {title}
                    </span>
                    <time dateTime={fieldValue(at)} className="text-foreground-muted tabular-nums">
                        {time(at)}
                    </time>
                </p>
                {text && <p className="mt-0.5 max-w-prose wrap-anywhere whitespace-pre-line">{text}</p>}
            </div>
        </li>
    );
}

/**
 * Where an entry sits on the thread. A conversation is a loop with its sign, a new stage is an upright thread that the
 * line goes over, and any other change is a small knot.
 */
function Knot({ kind, stage }: { kind: HistoryEntry['kind']; stage: boolean }) {
    const Icon = ICONS[kind];
    return (
        <span aria-hidden="true" className="relative flex h-7 w-7 items-center justify-center">
            {Icon ? (
                <span className="grid size-7 place-items-center rounded-full border-2 border-progress bg-surface text-foreground-soft">
                    <Icon className="size-3.5" />
                </span>
            ) : stage ? (
                <svg viewBox="0 0 28 28" className="size-7" fill="none" strokeLinecap="round">
                    <path d="M4 14h20" className="stroke-border-field" strokeWidth="3" />
                    <path d="M14 8v12" className="stroke-surface" strokeWidth="7" strokeLinecap="butt" />
                    <path d="M14 7v14" className="stroke-progress" strokeWidth="2.5" />
                </svg>
            ) : (
                <span className="size-2.5 rounded-full border-2 border-progress bg-surface" />
            )}
        </span>
    );
}
