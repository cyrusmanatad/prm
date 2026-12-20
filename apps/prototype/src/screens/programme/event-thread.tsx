import { Button } from '@weavdash/ui/button';
import { cn } from '@weavdash/ui/cn';
import { useId, useRef, useState } from 'react';
import { afterDraw } from '../../app/save';
import { ROW, THREAD } from '../leads/history';
import { dayName } from '../shared/format';
import { TextLink } from '../shared/text-link';
import { ThreadLine } from '../shared/thread';
import type { PastEvent } from './news';

const PART = 12;

/**
 * What happened between two sides, newest first, on one thread: the same drawing as the history of a lead. A step of the
 * partnership is a knot with a filled heart, a small change only a ring.
 */
export function EventThread({
    title,
    events,
    now,
    href,
    id,
}: {
    title: string;
    events: PastEvent[];
    now: Date;
    href: (page: string) => string;
    /** To move the focus to the title. */
    id?: string;
}) {
    const own = useId();
    const list = useRef<HTMLOListElement>(null);
    const [shown, setShown] = useState(PART);
    const rest = events.length - shown;
    const years = new Set(events.map(({ at }) => at.slice(0, 4))).size > 1;
    return (
        <section aria-labelledby={id ?? own} className="relative py-4">
            <ThreadLine className={cn('top-14 bottom-9', THREAD)} />
            <h2
                id={id ?? own}
                tabIndex={-1}
                className="rounded-sm pb-2 pl-14 font-sans text-sm text-foreground-soft sm:pl-16 lg:pl-46"
            >
                {title}
            </h2>
            <ol ref={list}>
                {events.slice(0, shown).map((event, index) => {
                    const at = new Date(event.at);
                    const day = `${dayName(at, now)}${years && at.getFullYear() !== now.getFullYear() ? ` ${at.getFullYear()}` : ''}`;
                    const before = events[index - 1];
                    const same = before && dayName(new Date(before.at), now) === dayName(at, now);
                    return (
                        <li
                            key={event.id}
                            tabIndex={-1}
                            className={cn(ROW, 'items-start rounded-sm -outline-offset-2', event.big ? 'py-2' : 'py-1')}
                        >
                            <p className="hidden pt-1 text-right text-sm text-foreground-muted lg:block">
                                {!same && day}
                            </p>
                            <span aria-hidden="true" className="relative grid h-7 w-7 place-items-center">
                                <span
                                    className={cn(
                                        'rounded-full border-2 border-progress',
                                        event.big ? 'size-3.5 bg-progress ring-3 ring-surface' : 'size-2.5 bg-surface',
                                    )}
                                />
                            </span>
                            <div className="min-w-0 pt-0.5">
                                <p className={cn('wrap-anywhere', event.big ? 'font-semibold' : 'text-sm leading-6')}>
                                    {event.title}
                                </p>
                                <p className="text-sm text-foreground-muted lg:sr-only">{day}</p>
                                {event.text && (
                                    <p className="max-w-prose text-sm wrap-anywhere text-foreground-soft">
                                        {event.text}
                                    </p>
                                )}
                                {event.page && event.link && event.big && (
                                    <TextLink href={href(event.page)}>{event.link}</TextLink>
                                )}
                            </div>
                        </li>
                    );
                })}
            </ol>
            {rest > 0 && (
                <div className="relative pt-2 pl-14 sm:pl-16 lg:pl-46">
                    <Button
                        variant="secondary"
                        onClick={() => {
                            setShown(shown + PART);
                            afterDraw(() => list.current?.querySelectorAll('li')[shown]?.focus());
                        }}
                    >
                        Show {Math.min(PART, rest)} older
                    </Button>
                </div>
            )}
        </section>
    );
}
