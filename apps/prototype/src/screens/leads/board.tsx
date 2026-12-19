import {
    closestCenter,
    DndContext,
    DragOverlay,
    KeyboardSensor,
    MouseSensor,
    pointerWithin,
    TouchSensor,
    useDraggable,
    useDroppable,
    useSensor,
    useSensors,
    type Announcements,
    type CollisionDetection,
    type KeyboardCoordinateGetter,
} from '@dnd-kit/core';
import { Button } from '@weavdash/ui/button';
import { cn } from '@weavdash/ui/cn';
import { Stage, stages, type StageValue } from '@weavdash/ui/stage';
import { ChevronRight, GripVertical } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { AppLink } from '../../app/app-link';
import { stageName } from '../shared/events';
import { money, type Money } from '../shared/format';
import type { Words } from '../shared/words';
import { totalsOf } from './model';
import { MoveMenu } from './move-menu';
import { More, NextAction, ROW_LINK } from './parts';
import { PAGE_SIZE, type Lead, type Listing } from './types';

/** The way of a relationship, one column each. The two ways it can end stand apart, as they hold no work. */
const COLUMNS: StageValue[] = ['lead', 'pitched', 'negotiating', 'onboarded', 'active'];
const ENDS: StageValue[] = ['repeat-client', 'lost'];
const ORDER = stages.map(({ value }) => value);

type Move = (id: string, stage: StageValue, control: string) => void;

const INSTRUCTIONS =
    'Press Space to pick up the card. Use the left and right arrow keys to choose a stage, Space to move it there, and Escape to leave it where it was.';

/**
 * The open work, one column for each stage. A card is moved with the mouse, with a long press, with the keyboard from
 * its handle, or with its menu. Each column is its own request (`GET /pipeline?stage=`), so its count and value are
 * those of the whole stage and not of the cards that are loaded.
 */
export function Board({
    rows,
    listing,
    now,
    words,
    shown,
    onShow,
    recordHref,
    onMove,
    stageHref,
}: {
    rows: Lead[];
    listing: Listing<Lead>;
    now: Date;
    words: Words;
    shown: Record<string, number>;
    onShow: (key: string, count: number) => void;
    recordHref: (id: string) => string;
    onMove?: Move;
    stageHref: (stage: StageValue) => string;
}) {
    const [dragged, setDragged] = useState<Lead | null>(null);
    /** The stage that the keyboard has reached. The pointer finds its own. */
    const reached = useRef<StageValue | null>(null);

    const coordinates: KeyboardCoordinateGetter = (event, { context, currentCoordinates }) => {
        const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.code];
        if (!by || !reached.current) return undefined;
        event.preventDefault();
        const next = ORDER[ORDER.indexOf(reached.current) + by];
        const rect = next && context.droppableRects.get(next);
        if (!rect) return currentCoordinates;
        reached.current = next;
        return { x: rect.left + 8, y: ENDS.includes(next) ? rect.top : Math.max(rect.top + 56, 120) };
    };
    const sensors = useSensors(
        // A short way before it starts, so that a click on the link stays a click.
        useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
        // A long press, so that a finger can still scroll the page.
        useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
        useSensor(KeyboardSensor, { coordinateGetter: coordinates }),
    );
    const collision: CollisionDetection = (args) => {
        if (args.pointerCoordinates) {
            const within = pointerWithin(args);
            // The dock floats above the columns.
            const dock = within.find(({ id }) => ENDS.includes(id as StageValue));
            return dock ? [dock] : within;
        }
        return reached.current ? [{ id: reached.current }] : closestCenter(args);
    };
    const nameOf = (id: string | number) => rows.find((row) => row.id === id)?.brand_name ?? '';
    const announcements: Announcements = {
        onDragStart: ({ active }) => `${nameOf(active.id)} picked up.`,
        onDragOver: ({ active, over }) =>
            over
                ? `${nameOf(active.id)} is over ${stageName(String(over.id))}.`
                : `${nameOf(active.id)} is over no stage.`,
        // The message of the page says how the move itself ended.
        onDragEnd: ({ active, over }) =>
            over && over.id !== rows.find((row) => row.id === active.id)?.stage
                ? `${nameOf(active.id)} dropped on ${stageName(String(over.id))}. Saving.`
                : `${nameOf(active.id)} stays where it was.`,
        onDragCancel: ({ active }) => `${nameOf(active.id)} stays where it was.`,
    };

    const column = (stage: StageValue) => {
        const cards = rows.filter((row) => row.stage === stage);
        const loaded = shown[stage] ?? PAGE_SIZE;
        return (
            <Column key={stage} stage={stage} count={listing.stageCounts[stage]} totals={totalsOf(cards)}>
                {cards.length > 0 && (
                    <ul className="flex flex-col gap-2">
                        {cards.slice(0, loaded).map((lead) => (
                            <Card key={lead.id} lead={lead} now={now} href={recordHref(lead.id)} onMove={onMove} />
                        ))}
                    </ul>
                )}
                <More
                    total={cards.length}
                    shown={loaded}
                    onShow={(count) => onShow(stage, count)}
                    name={stageName(stage)}
                />
            </Column>
        );
    };

    return (
        <DndContext
            sensors={sensors}
            collisionDetection={collision}
            // After a move the page puts the focus on the card in its new column.
            accessibility={{
                announcements,
                screenReaderInstructions: { draggable: INSTRUCTIONS },
                restoreFocus: false,
            }}
            onDragStart={({ active }) => {
                const lead = rows.find((row) => row.id === active.id) ?? null;
                reached.current = lead?.stage ?? null;
                setDragged(lead);
            }}
            onDragCancel={({ active, activatorEvent }) => {
                setDragged(null);
                if (activatorEvent instanceof KeyboardEvent) focusGrip(String(active.id));
            }}
            onDragEnd={({ active, over, activatorEvent }) => {
                setDragged(null);
                const id = String(active.id);
                const keyboard = activatorEvent instanceof KeyboardEvent;
                if (over && onMove && over.id !== dragged?.stage) {
                    onMove(id, over.id as StageValue, keyboard ? '[data-grip]' : 'a');
                } else if (keyboard) {
                    focusGrip(id);
                }
            }}
        >
            <div
                role="group"
                aria-label={`${words.Many} by stage`}
                className="-mx-4 overflow-x-auto overscroll-x-contain px-4 pb-2 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8"
            >
                <div className="grid min-w-240 grid-cols-5 items-stretch gap-3">{COLUMNS.map(column)}</div>
            </div>
            <ul aria-label="Other stages" className="mt-4 grid gap-3 sm:grid-cols-2">
                {ENDS.map((stage) => (
                    <li key={stage}>
                        <AppLink
                            href={stageHref(stage)}
                            className="flex min-h-13 items-center gap-3 rounded-lg border border-border bg-surface px-4 text-sm transition-colors hover:border-border-field hover:text-primary"
                        >
                            <Stage stage={stage} />
                            <span className="ml-auto font-semibold tabular-nums">{listing.stageCounts[stage]}</span>
                            <ChevronRight aria-hidden="true" className="size-4 text-foreground-muted" />
                        </AppLink>
                    </li>
                ))}
            </ul>
            {dragged && <Dock stages={ENDS} />}
            <DragOverlay dropAnimation={null}>
                {dragged && (
                    <div className="rotate-1 cursor-grabbing rounded-md border border-primary bg-surface p-3 shadow-float">
                        <CardText lead={dragged} now={now}>
                            <span className="font-semibold">{dragged.brand_name}</span>
                        </CardText>
                    </div>
                )}
            </DragOverlay>
        </DndContext>
    );
}

const focusGrip = (id: string) =>
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-lead="${id}"] [data-grip]`)?.focus());

function Column({
    stage,
    count,
    totals,
    children,
}: {
    stage: StageValue;
    count: number;
    totals: Money[];
    children: ReactNode;
}) {
    const { setNodeRef, isOver } = useDroppable({ id: stage });
    return (
        <section
            ref={setNodeRef}
            aria-label={`${stageName(stage)}, ${count}`}
            className={cn(
                'flex min-h-72 min-w-0 flex-col rounded-lg bg-sunken/70 p-2 outline-2 outline-offset-0 outline-transparent transition-colors',
                isOver && 'bg-primary-soft outline-primary outline-dashed',
            )}
        >
            <header className="px-1.5 pt-1 pb-2.5">
                <h2 className="flex items-center justify-between gap-2 font-sans">
                    <Stage stage={stage} className="font-semibold" />
                    <span className="text-sm tabular-nums">{count}</span>
                </h2>
                {/* One line for each currency, and one line at least, so that the cards start at the same height. */}
                <p className="mt-1 min-h-4 text-xs text-foreground-muted tabular-nums">
                    {totals.map(money).join(' · ') || (count ? 'No value yet' : '')}
                </p>
            </header>
            {children}
        </section>
    );
}

function Card({ lead, now, href, onMove }: { lead: Lead; now: Date; href: string; onMove?: Move }) {
    const { setNodeRef, setActivatorNodeRef, listeners, attributes, isDragging } = useDraggable({
        id: lead.id,
        disabled: !onMove,
    });
    // The keyboard picks up at the handle only, because Enter on the name opens the record.
    const { onKeyDown, ...pointer } = (listeners ?? {}) as Record<string, (event: unknown) => void>;
    return (
        <li
            ref={setNodeRef}
            data-lead={lead.id}
            {...(onMove && pointer)}
            className={cn(
                'group relative rounded-md border border-border bg-surface p-3 transition-colors hover:border-border-field',
                onMove && 'cursor-grab select-none [-webkit-touch-callout:none]',
                isDragging && 'opacity-40',
            )}
        >
            <CardText
                lead={lead}
                now={now}
                end={
                    onMove && (
                        <span className="relative -mr-2 -mb-2 flex shrink-0 self-end">
                            <Button
                                ref={setActivatorNodeRef}
                                variant="ghost"
                                size="icon"
                                data-grip=""
                                aria-label={`Drag ${lead.brand_name}`}
                                aria-describedby={attributes['aria-describedby']}
                                onKeyDown={onKeyDown}
                                // It lies over the date while it is wanted, and takes no room otherwise.
                                className="absolute top-0 right-full cursor-grab bg-surface opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:hidden"
                            >
                                <GripVertical aria-hidden="true" />
                            </Button>
                            <MoveMenu
                                name={lead.brand_name}
                                stage={lead.stage}
                                onMove={(stage) => onMove(lead.id, stage, '[data-move]')}
                            />
                        </span>
                    )
                }
            >
                <AppLink href={href} draggable={false} className={ROW_LINK}>
                    {lead.brand_name}
                </AppLink>
            </CardText>
        </li>
    );
}

function CardText({ lead, now, end, children }: { lead: Lead; now: Date; end?: ReactNode; children: ReactNode }) {
    return (
        <>
            <p className="text-sm">{children}</p>
            <div className="flex min-h-9 items-start justify-between gap-1 text-sm">
                <div className="min-w-0 pt-0.5">
                    {lead.value_minor !== '0' && (
                        <p className="tabular-nums">
                            {money({ currency: lead.currency, amount_minor: lead.value_minor })}
                        </p>
                    )}
                    <p className="text-xs">
                        <NextAction due={lead.next_action_due} now={now} />
                    </p>
                </div>
                {end}
            </div>
        </>
    );
}

/** The stages without a column, at hand while a card is dragged. */
function Dock({ stages: targets }: { stages: StageValue[] }) {
    return (
        <div className="fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-lg animate-rise-in gap-2 rounded-lg border border-border bg-surface p-2 shadow-float md:bottom-6">
            {targets.map((stage) => (
                <DockTarget key={stage} stage={stage} />
            ))}
        </div>
    );
}

function DockTarget({ stage }: { stage: StageValue }) {
    const { setNodeRef, isOver } = useDroppable({ id: stage });
    return (
        <div
            ref={setNodeRef}
            className={cn(
                'grid min-h-16 flex-1 place-items-center rounded-md border-2 border-dashed border-border-control transition-colors',
                isOver && 'border-primary bg-primary-soft',
            )}
        >
            <Stage stage={stage} />
        </div>
    );
}
