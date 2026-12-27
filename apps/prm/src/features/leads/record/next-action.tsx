import { Button } from '@weavdash/ui/button';
import { cn } from '@weavdash/ui/cn';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@weavdash/ui/dropdown-menu';
import { Ellipsis, Plus } from 'lucide-react';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { dueText, shortDay } from '../../../lib/format';
import type { LeadDetail } from '../api/schemas.ts';
import { DELAYS, inDays } from './due';
import { ROW, THREAD } from './thread';

const INDENT = 'pl-14 sm:pl-16 lg:pl-46';

/** What comes next: the day on which the lead comes up again. */
export function NextAction({
    lead,
    now,
    canWrite,
    pending,
    onSet,
    onChoose,
    headingRef,
}: {
    lead: LeadDetail;
    now: Date;
    canWrite: boolean;
    pending: boolean;
    onSet: (due: Date | null) => void;
    onChoose: () => void;
    headingRef: RefObject<HTMLHeadingElement | null>;
}) {
    const [open, setOpen] = useState(false);
    const due = lead.next_action_due ? new Date(lead.next_action_due) : null;
    const late = due !== null && due < now;
    const colour = late ? 'font-semibold text-danger' : 'text-foreground-soft';

    /** The row goes away with the date, and its button with it. */
    const cleared = useRef(false);
    useEffect(() => {
        if (lead.next_action_due !== null || !cleared.current) return;
        cleared.current = false;
        if (document.activeElement === document.body) headingRef.current?.focus();
    }, [lead.next_action_due, headingRef]);
    function clear() {
        cleared.current = true;
        onSet(null);
    }

    return (
        <section aria-labelledby="next" className="relative pb-3">
            <span
                aria-hidden="true"
                className={cn('absolute top-4 bottom-0 border-l-3 border-dotted border-border-field', THREAD)}
            />
            <div className={cn('flex min-h-control items-center pt-3 pr-4', INDENT)}>
                <h2
                    id="next"
                    ref={headingRef}
                    tabIndex={-1}
                    className="rounded-sm font-sans text-sm text-foreground-soft"
                >
                    What comes next
                </h2>
            </div>
            {due ? (
                <div className={cn(ROW, 'items-center py-2')}>
                    <p className={cn('hidden text-right text-sm lg:block', colour)}>{dueText(due, now)}</p>
                    <span aria-hidden="true" className="relative grid h-7 w-7 place-items-center bg-surface">
                        <span
                            className={cn(
                                'size-3.5 rounded-full border-2',
                                late ? 'border-danger bg-danger' : 'border-border-field',
                            )}
                        />
                    </span>
                    <div className="flex min-w-0 items-center justify-between gap-x-3">
                        <div className="min-w-0">
                            <p className="font-semibold">Next action</p>
                            <p className={cn('text-sm lg:hidden', colour)}>{dueText(due, now)}</p>
                        </div>
                        {canWrite && (
                            <DropdownMenu open={open && !pending} onOpenChange={(next) => setOpen(next && !pending)}>
                                <DropdownMenuTrigger asChild>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        pending={pending}
                                        aria-label="Change the next action"
                                    >
                                        <Ellipsis aria-hidden="true" />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuLabel>Move to a later day</DropdownMenuLabel>
                                    {DELAYS.map(({ text, days }) => (
                                        <DropdownMenuItem key={text} onSelect={() => onSet(inDays(now, days))}>
                                            {text}
                                            <span className="ml-auto pl-6 text-foreground-muted">
                                                {shortDay(inDays(now, days))}
                                            </span>
                                        </DropdownMenuItem>
                                    ))}
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem onSelect={onChoose}>Choose a day</DropdownMenuItem>
                                    <DropdownMenuItem onSelect={clear}>Clear the next action</DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        )}
                    </div>
                </div>
            ) : (
                <div className={cn('relative pr-4', INDENT)}>
                    <p className="py-2 text-sm text-foreground-soft">Nothing is planned.</p>
                    {canWrite && (
                        <Button variant="ghost" className="-ml-4" disabled={pending} onClick={onChoose}>
                            <Plus aria-hidden="true" />
                            Set the next action
                        </Button>
                    )}
                </div>
            )}
        </section>
    );
}
