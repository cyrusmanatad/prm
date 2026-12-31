import { useDraggable } from '@dnd-kit/core';
import { Link } from '@tanstack/react-router';
import { Button } from '@weavdash/ui/button';
import { cn } from '@weavdash/ui/cn';
import { ArrowRightLeft, GripVertical } from 'lucide-react';
import { memo, type ReactNode, type SyntheticEvent } from 'react';
import { dueText, money } from '../../../lib/format';
import type { Lead, LeadStage } from '../api/schemas.ts';
import { StageMenu } from '../move/stage-menu';

type Listener = (event: SyntheticEvent) => void;

interface CardProps {
    lead: Lead;
    workspaceId: string;
    readAt: number;
    /** It is being saved, and moves only once at a time. */
    pending: boolean;
    onMenu: (lead: Lead, isOpen: boolean) => void;
    onMove?: (lead: Lead, stage: LeadStage) => void;
}

/** A lead in its column. Without `onMove` it can only be opened. The library draws it anew at each step of a drag. */
export function Card(props: CardProps) {
    const { lead, pending, onMove } = props;
    const { setNodeRef, setActivatorNodeRef, listeners, attributes, isDragging } = useDraggable({
        id: lead.id,
        data: { lead },
        disabled: !onMove || pending,
    });
    // The keyboard picks up at the handle only, because Enter on the name opens the lead.
    const { onKeyDown, onMouseDown, onTouchStart } = (listeners ?? {}) as Record<string, Listener | undefined>;
    /** The menu belongs to the card for React, but a press on it is not one on the card. */
    const onCard = (listener: Listener | undefined) => (event: SyntheticEvent) => {
        if (!(event.target as Element).closest('[aria-haspopup], [role=menu]')) listener?.(event);
    };
    return (
        <li
            ref={setNodeRef}
            data-row={lead.id}
            {...(onMove && { onMouseDown: onCard(onMouseDown), onTouchStart: onCard(onTouchStart) })}
            className={cn(
                'group relative rounded-md border border-border bg-surface p-3 transition-colors hover:border-border-field',
                onMove && 'select-none [-webkit-touch-callout:none]',
                onMove && !pending && 'cursor-grab',
                isDragging && 'opacity-40',
            )}
        >
            <Inside
                {...props}
                gripRef={setActivatorNodeRef}
                onGripKey={onKeyDown}
                describedBy={attributes['aria-describedby']}
            />
        </li>
    );
}

/** What stands in the card. It is drawn again only when something of it changes. */
const Inside = memo(function Inside({
    lead,
    workspaceId,
    readAt,
    pending,
    onMenu,
    onMove,
    gripRef,
    onGripKey,
    describedBy,
}: CardProps & {
    gripRef: (element: HTMLElement | null) => void;
    onGripKey: Listener | undefined;
    describedBy: string;
}) {
    return (
        <CardText
            lead={lead}
            now={new Date(readAt)}
            end={
                onMove && (
                    <span className="relative -mr-2 -mb-2 flex shrink-0 self-end">
                        <Button
                            ref={gripRef}
                            variant="ghost"
                            size="icon"
                            data-grip=""
                            aria-label={`Drag ${lead.brand_name}`}
                            aria-describedby={describedBy}
                            aria-disabled={pending || undefined}
                            onKeyDown={onGripKey}
                            // It lies over the date while it is wanted, and takes no room otherwise.
                            className="absolute top-0 right-full cursor-grab bg-surface opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:hidden"
                        >
                            <GripVertical aria-hidden="true" />
                        </Button>
                        <StageMenu
                            lead={lead}
                            pending={pending}
                            align="end"
                            onOpen={(isOpen) => onMenu(lead, isOpen)}
                            onMove={(stage) => onMove(lead, stage)}
                        >
                            <Button
                                variant="ghost"
                                size="icon"
                                pending={pending}
                                aria-label={`Move ${lead.brand_name}`}
                            >
                                <ArrowRightLeft aria-hidden="true" />
                            </Button>
                        </StageMenu>
                    </span>
                )
            }
        >
            {/* The link covers its card. */}
            <Link
                to="/w/$workspaceId/leads/$leadId"
                params={{ workspaceId, leadId: lead.id }}
                draggable={false}
                className="rounded-sm font-semibold wrap-anywhere underline-offset-4 after:absolute after:inset-0 hover:text-primary hover:underline"
            >
                {lead.brand_name}
            </Link>
        </CardText>
    );
});

export function CardText({
    lead,
    now,
    end,
    children,
}: {
    lead: Lead;
    now: Date;
    end?: ReactNode;
    children: ReactNode;
}) {
    const due = lead.next_action_due && new Date(lead.next_action_due);
    return (
        <>
            <p className="text-sm wrap-anywhere">{children}</p>
            {/* A number that has no room beside the menu gets a line of its own. */}
            <div className="flex min-h-9 flex-wrap items-start justify-end gap-x-1 text-sm">
                <div className="min-w-0 max-w-full flex-auto pt-0.5">
                    {lead.value_minor !== '0' && (
                        <p className="wrap-anywhere tabular-nums">
                            {money({ currency: lead.currency, amount_minor: lead.value_minor })}
                        </p>
                    )}
                    {due && (
                        // Late is said, not only coloured. Its length does not count: it may go on in a second line.
                        <p
                            className={cn(
                                'w-0 min-w-full text-xs',
                                due < now ? 'font-semibold text-danger' : 'text-foreground-soft',
                            )}
                        >
                            <span className="sr-only">Next action: </span>
                            {dueText(due, now).replace(/^Since/, 'Due since')}
                        </p>
                    )}
                </div>
                {end}
            </div>
        </>
    );
}
