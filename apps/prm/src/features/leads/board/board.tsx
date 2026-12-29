import {
    closestCenter,
    DndContext,
    DragOverlay,
    KeyboardCode,
    KeyboardSensor,
    MouseSensor,
    pointerWithin,
    TouchSensor,
    useDroppable,
    useSensor,
    useSensors,
    type Active,
    type Announcements,
    type CollisionDetection,
    type KeyboardCoordinateGetter,
    type Over,
} from '@dnd-kit/core';
import { Link } from '@tanstack/react-router';
import { Button } from '@weavdash/ui/button';
import { cn } from '@weavdash/ui/cn';
import { Stage, stages } from '@weavdash/ui/stage';
import { ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLate } from '../../../components/data-table/use-late';
import type { Lead, LeadList, LeadStage } from '../api/schemas.ts';
import type { LeadSearch } from '../lib/search';
import { stageName } from '../lib/stage-name';
import type { Words } from '../lib/words';
import { countOf, failureText } from '../list/model';
import { More } from '../list/more';
import type { LeadListState } from '../list/use-lead-list';
import { useMove } from '../move/use-move';
import { Card, CardText } from './card';
import { Column, LoadingCards, Row } from './column';
import { COLUMNS, ENDS, type Columns } from './use-columns';

const ORDER = stages.map(({ value }) => value);
const isEnd = (id: unknown) => (ENDS as readonly unknown[]).includes(id);
const leadOf = ({ data }: Active) => (data.current as { lead: Lead }).lead;
const stageOf = (over: Over | null) => (over?.id ?? null) as LeadStage | null;

// Kept outside: with new ones at each drawing, the library makes new handlers for every card.
/** A short way before it starts, so that a click on the link stays a click. */
const MOUSE = { activationConstraint: { distance: 6 } };
/** A long press, so that a finger can still scroll the page. */
const TOUCH = { activationConstraint: { delay: 220, tolerance: 8 } };
const KEYS = {
    start: [KeyboardCode.Space, KeyboardCode.Enter],
    end: [KeyboardCode.Space, KeyboardCode.Enter],
    // By itself the library drops the card with Tab.
    cancel: [KeyboardCode.Esc, KeyboardCode.Tab],
};

const INSTRUCTIONS =
    'Press Space to pick up the card. Use the left and right arrow keys to choose a stage, Space to move it there, and Escape to leave it where it was.';

/**
 * The open work, one column for each stage. A card is moved with the mouse, with a long press, with the keyboard from
 * its handle, or with its menu.
 */
export default function Board({
    columns,
    stageCounts,
    words,
    workspaceId,
    search,
    hold,
    onRetry,
}: {
    columns: Columns;
    /** For the stages without a column. Null while they are not known. */
    stageCounts: LeadList['stageCounts'] | null;
    words: Words;
    workspaceId: string;
    search: LeadSearch;
    /** Keeps everything in its place while a menu is open or a card is dragged. */
    hold: (by: string, isOn: boolean) => void;
    onRetry: (column: LeadListState) => void;
}) {
    const { move, isMoving } = useMove();
    const [dragged, setDragged] = useState<{ lead: Lead; now: Date } | null>(null);
    /** The stage that the keyboard has reached. The pointer finds its own. */
    const reached = useRef<LeadStage | null>(null);

    // Nothing here changes from one drawing to the next, so that a card is drawn again only when it changes itself.
    // Otherwise a board with hundreds of cards stops for a moment at each column that the dragged card reaches.
    const latest = useRef({ move, hold });
    useEffect(() => {
        latest.current = { move, hold };
    });
    const onMove = useCallback((lead: Lead, to: LeadStage) => void latest.current.move(lead, to), []);
    const onMenu = useCallback((lead: Lead, isOpen: boolean) => latest.current.hold(lead.id, isOpen), []);
    const keyboard = useMemo(() => {
        const coordinateGetter: KeyboardCoordinateGetter = (event, { context, currentCoordinates }) => {
            const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.code];
            if (!by || !reached.current) return undefined;
            event.preventDefault();
            const next = ORDER[ORDER.indexOf(reached.current) + by];
            const rect = next && context.droppableRects.get(next);
            if (!rect) return currentCoordinates;
            reached.current = next;
            return { x: rect.left + 8, y: isEnd(next) ? rect.top : Math.max(rect.top + 56, 120) };
        };
        return { coordinateGetter, keyboardCodes: KEYS };
    }, []);
    const sensors = useSensors(
        useSensor(MouseSensor, MOUSE),
        useSensor(TouchSensor, TOUCH),
        useSensor(KeyboardSensor, keyboard),
    );
    const collision: CollisionDetection = (args) => {
        if (args.pointerCoordinates) {
            const within = pointerWithin(args);
            // The dock floats above the columns.
            const dock = within.find(({ id }) => isEnd(id));
            return dock ? [dock] : within;
        }
        return reached.current ? [{ id: reached.current }] : closestCenter(args);
    };

    /** The stage that a drop moves the lead to. Null if everything stays as it is. */
    const targetOf = (active: Active, over: Over | null) => {
        const { id, stage } = leadOf(active);
        const to = stageOf(over);
        return to === stage || isMoving(id) ? null : to;
    };
    const stays = ({ active }: { active: Active }) => `${leadOf(active).brand_name} stays where it was.`;
    const announcements: Announcements = {
        onDragStart: ({ active }) => `${leadOf(active).brand_name} picked up.`,
        onDragOver: ({ active, over }) =>
            `${leadOf(active).brand_name} is over ${over ? stageName(String(over.id)) : 'no stage'}.`,
        // The message of the page says how the move itself ended.
        onDragEnd: ({ active, over }) => {
            const to = targetOf(active, over);
            return to ? `${leadOf(active).brand_name} dropped on ${stageName(to)}. Saving.` : stays({ active });
        },
        onDragCancel: stays,
    };

    function end() {
        setDragged(null);
        hold('drag', false);
    }

    return (
        <DndContext
            sensors={sensors}
            collisionDetection={collision}
            // The list itself keeps the focus with the card.
            accessibility={{
                announcements,
                screenReaderInstructions: { draggable: INSTRUCTIONS },
                restoreFocus: false,
            }}
            onDragStart={({ active }) => {
                const lead = leadOf(active);
                reached.current = lead.stage;
                const column = COLUMNS.find((stage) => stage === lead.stage);
                setDragged({ lead, now: new Date(column ? columns[column].readAt : Date.now()) });
                hold('drag', true);
            }}
            onDragCancel={({ activatorEvent }) => {
                if (activatorEvent instanceof MouseEvent) ignoreRelease();
                end();
            }}
            onDragEnd={({ active, over, activatorEvent }) => {
                const lead = leadOf(active);
                const to = targetOf(active, over);
                if (to) {
                    // The keyboard goes on where the card is, also after the mouse.
                    if (!(activatorEvent instanceof KeyboardEvent)) {
                        document
                            .querySelector<HTMLElement>(`[data-row="${lead.id}"] a`)
                            ?.focus({ preventScroll: true });
                    }
                    // Before the end, so that the card is never drawn in its old column again.
                    void move(lead, to);
                }
                end();
            }}
        >
            <Row label={`${words.Many} by stage`}>
                {COLUMNS.map((stage) => (
                    <Target
                        key={stage}
                        stage={stage}
                        list={columns[stage]}
                        noun={words.many}
                        onRetry={() => onRetry(columns[stage])}
                    >
                        {(lead) => (
                            <Card
                                key={lead.id}
                                lead={lead}
                                workspaceId={workspaceId}
                                readAt={columns[stage].readAt}
                                pending={isMoving(lead.id)}
                                onMenu={onMenu}
                                {...(columns[stage].latest?.canWrite && { onMove })}
                            />
                        )}
                    </Target>
                ))}
            </Row>
            <ul aria-label="Other stages" className="mt-4 grid gap-3 sm:grid-cols-2">
                {ENDS.map((stage) => (
                    <li key={stage}>
                        <Link
                            to="/w/$workspaceId/leads"
                            params={{ workspaceId }}
                            search={{ ...search, stage }}
                            data-leaves=""
                            className="flex min-h-13 items-center gap-3 rounded-lg border border-border bg-surface px-4 text-sm transition-colors hover:border-border-field hover:text-primary"
                        >
                            <Stage stage={stage} />
                            <span className="ml-auto font-semibold tabular-nums">
                                {stageCounts && countOf(stageCounts, stage).toLocaleString('en')}
                            </span>
                            <ChevronRight aria-hidden="true" className="size-4 text-foreground-muted" />
                        </Link>
                    </li>
                ))}
            </ul>
            {dragged && <Dock />}
            <DragOverlay dropAnimation={null}>
                {dragged && (
                    <div className="rotate-1 cursor-grabbing rounded-md border border-primary bg-surface p-3 shadow-float">
                        <CardText {...dragged}>
                            <span className="font-semibold">{dragged.lead.brand_name}</span>
                        </CardText>
                    </div>
                )}
            </DragOverlay>
        </DndContext>
    );
}

/**
 * After Escape the mouse is still held down over the link of a card. Letting go would open the lead, because the
 * library ignores that click only for a moment.
 */
function ignoreRelease() {
    const over = new AbortController();
    const ignore = (event: Event) => {
        event.preventDefault();
        event.stopPropagation();
    };
    window.addEventListener('click', ignore, { capture: true, signal: over.signal });
    // The click comes right behind the release. If that is never seen, the next press ends it.
    window.addEventListener('mouseup', () => setTimeout(() => over.abort()), { capture: true, signal: over.signal });
    window.addEventListener('mousedown', () => over.abort(), { capture: true, signal: over.signal });
}

/** A column that takes cards. */
function Target({
    stage,
    list,
    noun,
    onRetry,
    children,
}: {
    stage: LeadStage;
    list: LeadListState;
    noun: string;
    onRetry: () => void;
    children: (lead: Lead) => React.ReactNode;
}) {
    const { setNodeRef, isOver } = useDroppable({ id: stage });
    const { leads, latest, isLoading, failure } = list;
    const isLate = useLate(isLoading);
    const answer = isLoading || failure !== null ? null : latest;
    const count = answer && countOf(answer.counts, stage);
    return (
        <Column ref={setNodeRef} stage={stage} count={count} totals={answer?.totals ?? []} isTarget={isOver}>
            {failure !== null ? (
                <div role="alert" className="px-1.5 text-sm">
                    <p className="font-semibold">Not loaded</p>
                    <p className="mt-1 mb-3 wrap-anywhere text-foreground-soft">{failureText(failure)}</p>
                    <Button variant="secondary" data-leaves="" onClick={onRetry}>
                        Try again
                    </Button>
                </div>
            ) : isLate || (isLoading && !leads.length) ? (
                <LoadingCards />
            ) : (
                leads.length > 0 && (
                    <ul
                        inert={isLoading}
                        className={cn(
                            'flex flex-col gap-2 [overflow-anchor:none]',
                            // As in the table, new cards are there at once.
                            isLoading && 'opacity-60 transition-opacity',
                        )}
                    >
                        {leads.map(children)}
                    </ul>
                )
            )}
            {count !== null && (
                <More
                    hasMore={list.hasMore}
                    shown={leads.length}
                    total={count}
                    pending={list.isAdding}
                    failure={list.moreFailure}
                    noun={noun}
                    place={stageName(stage)}
                    onShow={list.showMore}
                />
            )}
        </Column>
    );
}

/** The stages without a column, at hand while a card is dragged. */
const Dock = () => (
    <div
        data-dock=""
        className="fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-lg animate-rise-in gap-2 rounded-lg border border-border bg-surface p-2 shadow-float md:bottom-6"
    >
        {ENDS.map((stage) => (
            <DockTarget key={stage} stage={stage} />
        ))}
    </div>
);

function DockTarget({ stage }: { stage: LeadStage }) {
    const { setNodeRef, isOver } = useDroppable({ id: stage });
    return (
        <div
            ref={setNodeRef}
            className={cn(
                'grid min-h-16 flex-1 place-items-center rounded-md border-2 border-dashed border-border-control transition-colors',
                isOver && 'border-primary bg-primary-soft forced-colors:border-[Highlight]',
            )}
        >
            <Stage stage={stage} />
        </div>
    );
}
