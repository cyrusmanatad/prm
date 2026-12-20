import type { ColumnDef } from '@tanstack/react-table';
import { Button } from '@weavdash/ui/button';
import { cn } from '@weavdash/ui/cn';
import { Input } from '@weavdash/ui/input';
import { LoadingRows, PageState } from '@weavdash/ui/page-state';
import { Select, SelectItem } from '@weavdash/ui/select';
import { Stage, StageMark, stages, type StageValue } from '@weavdash/ui/stage';
import { Status } from '@weavdash/ui/status';
import { CalendarClock, ChevronLeft, ChevronRight, Plus, Search, SquareKanban, TableProperties, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AppLink } from '../../app/app-link';
import { DataTable } from '../shared/data-table';
import { stageName } from '../shared/events';
import { money } from '../shared/format';
import type { Words } from '../shared/words';
import { Board } from './board';
import { isFiltered, stageInView, summaryOf, type Filters } from './model';
import { keepFocus, MoveMenu } from './move-menu';
import { More, NextAction, PRESSED, ROW_LINK } from './parts';
import { PAGE_SIZE, type Lead, type Listing } from './types';
import { useWide } from './use-wide';

export type Change = (next: Partial<Filters>) => void;
export const NO_FILTERS = { q: '', stage: '', due: false, partner: '', campaign: '', recent: false } as const;

/** Everything about a list that does not depend on its rows. */
export interface ListProps {
    words: Words;
    filters: Filters;
    onChange: Change;
    /** The address of this list with other filters, for links. */
    hrefWith: (next: Partial<Filters>) => string;
    status: 'ready' | 'loading' | 'error';
    onRetry: () => void;
}

export function LeadList({
    listing,
    now,
    isEmpty,
    addHref,
    recordHref,
    onMove,
    shown,
    onShow,
    ...list
}: ListProps & {
    listing: Listing<Lead>;
    now: Date;
    /** The workspace has no lead at all. */
    isEmpty: boolean;
    /** Only for who may add one. */
    addHref?: string;
    recordHref: (id: string) => string;
    /** Only for who may change a lead. */
    onMove?: (id: string, stage: StageValue, keep: () => () => void) => void;
    /** How many rows are loaded, for each stage of the board or for the table (`all`). */
    shown: Record<string, number>;
    onShow: (key: string, count: number) => void;
}) {
    const { words, filters, onChange } = list;
    const board = filters.view === 'board';
    // All five columns, or one stage at a time: no column is ever cut off.
    const [content, wide] = useWide(board ? 52 : 40);
    const move =
        onMove && ((id: string, stage: StageValue, control: string) => onMove(id, stage, () => keepFocus(id, control)));
    // A narrow board shows one stage. It is the first with a lead until one is chosen.
    const single = board && (!wide || filters.stage !== '') ? stageInView(filters.stage, listing.stageCounts) : null;
    const rows = single && !filters.stage ? listing.rows.filter(({ stage }) => stage === single) : listing.rows;

    return (
        <ListFrame
            {...list}
            count={listing.total}
            summary={summaryOf(listing, filters, words)}
            action={
                addHref && (
                    <Button asChild variant="secondary">
                        <AppLink href={addHref}>
                            <Plus aria-hidden="true" />
                            Add a {words.one}
                        </AppLink>
                    </Button>
                )
            }
            filtersNode={
                <Button
                    variant="secondary"
                    aria-pressed={filters.due}
                    onClick={() => onChange({ due: !filters.due })}
                    className={PRESSED}
                >
                    <CalendarClock aria-hidden="true" />
                    Next action due
                </Button>
            }
            stageNode={
                single ? (
                    <StageSteps
                        value={single}
                        counts={listing.stageCounts}
                        all={wide}
                        onChange={(stage) => onChange({ stage })}
                    />
                ) : board ? null : (
                    <StageFilter value={filters.stage} counts={listing.stageCounts} wide={wide} onChange={onChange} />
                )
            }
            empty={
                isEmpty && {
                    title: `No ${words.many} yet`,
                    text: addHref
                        ? `Add a ${words.one === 'client' ? 'client' : 'brand'} you are talking to. A name is enough to start.`
                        : `Others in this workspace add the ${words.many}. They appear here.`,
                    action: addHref && (
                        <Button asChild>
                            <AppLink href={addHref}>Add your first {words.one}</AppLink>
                        </Button>
                    ),
                }
            }
        >
            <div ref={content}>
                {board && !single ? (
                    <Board
                        rows={listing.rows}
                        listing={listing}
                        now={now}
                        words={words}
                        shown={shown}
                        onShow={onShow}
                        recordHref={recordHref}
                        onMove={move}
                        stageHref={(stage) => list.hrefWith({ stage })}
                    />
                ) : (
                    <>
                        {rows.length ? (
                            <LeadTable
                                label={words.Many}
                                rows={rows.slice(0, shown[single ?? 'all'] ?? PAGE_SIZE)}
                                showStage={!single}
                                {...{ now, recordHref }}
                                onMove={move}
                            />
                        ) : (
                            <p className="rounded-lg border border-dashed border-border-control px-5 py-8 text-sm text-foreground-soft">
                                {words.Many} that you move to {stageName(single!)} appear here.
                            </p>
                        )}
                        <More
                            total={rows.length}
                            shown={shown[single ?? 'all'] ?? PAGE_SIZE}
                            onShow={(count) => onShow(single ?? 'all', count)}
                        />
                    </>
                )}
            </div>
        </ListFrame>
    );
}

/** The header, the filters and the states of a list. The rows are its children. */
export function ListFrame({
    words,
    filters,
    onChange,
    hrefWith,
    status,
    onRetry,
    count,
    summary,
    action,
    filtersNode,
    stageNode,
    empty,
    children,
}: ListProps & {
    count: number;
    summary: string;
    action?: ReactNode;
    filtersNode: ReactNode;
    stageNode: ReactNode;
    empty: { title: string; text: string; action?: ReactNode } | false;
    children: ReactNode;
}) {
    const heading = useRef<HTMLHeadingElement>(null);
    const ready = status === 'ready' && !empty;
    // The steps of the board have their own way back to all stages.
    const steps = filters.view === 'board' && Boolean(stageNode);
    const others = isFiltered({ ...filters, stage: '' });
    const clearable = steps ? others : isFiltered(filters);
    const clear = () => {
        onChange(NO_FILTERS);
        heading.current?.focus();
    };
    return (
        <>
            <header className="mb-5">
                <div className="flex items-center justify-between gap-x-6">
                    <h1 ref={heading} tabIndex={-1} className="min-w-0 outline-none">
                        {words.Many}
                    </h1>
                    {ready && action}
                </div>
                {ready && <p className="mt-1 text-foreground-soft tabular-nums">{summary}</p>}
            </header>
            {/* The result of a filter. It does not repeat itself while nothing is filtered. */}
            <Status>{ready && isFiltered(filters) ? summary : ''}</Status>
            {status === 'loading' && (
                <div className="rounded-lg border border-border bg-surface">
                    <LoadingRows label={`Loading ${words.many}`} rows={6} />
                </div>
            )}
            {status === 'error' && (
                <div className="rounded-lg border border-border bg-surface">
                    <PageState
                        kind="error"
                        title={`${words.Many} did not load`}
                        actions={<Button onClick={onRetry}>Try again</Button>}
                    >
                        WeavDash did not answer. Your records are safe.
                    </PageState>
                </div>
            )}
            {status === 'ready' && empty && (
                <div className="rounded-lg border border-border bg-surface">
                    <PageState kind="empty" title={empty.title} actions={empty.action}>
                        {empty.text}
                    </PageState>
                </div>
            )}
            {ready && (
                <>
                    <div className="mb-4 flex flex-wrap items-center gap-2">
                        <SearchField words={words} value={filters.q} onChange={(q) => onChange({ q })} />
                        {filtersNode}
                        {clearable && (
                            <Button variant="ghost" onClick={clear}>
                                Clear
                            </Button>
                        )}
                        <ViewSwitch view={filters.view} hrefWith={hrefWith} />
                    </div>
                    {stageNode && <div className="mb-4">{stageNode}</div>}
                    {count > 0 || (steps && !others) ? (
                        children
                    ) : (
                        <div className="rounded-lg border border-border bg-surface">
                            <PageState
                                kind="empty"
                                title={others ? `No ${words.one} matches` : `No ${words.one} is in this stage`}
                                actions={
                                    <Button variant="secondary" onClick={clear}>
                                        Show all {words.many}
                                    </Button>
                                }
                            >
                                {filters.q
                                    ? `The search looks at names only, and none contains “${filters.q}” with these filters.`
                                    : 'Nothing fits these filters now.'}
                            </PageState>
                        </div>
                    )}
                </>
            )}
        </>
    );
}

/** Searches as one types. The address follows a moment later, so that typing stays quick. */
export function SearchField({
    words,
    value,
    onChange,
}: {
    words: Pick<Words, 'many'>;
    value: string;
    onChange: (q: string) => void;
}) {
    const [text, setText] = useState(value);
    const [known, setKnown] = useState(value);
    // The address can change from elsewhere, such as "Clear" or the back button.
    if (value !== known) {
        setKnown(value);
        setText(value);
    }
    const latest = useRef(onChange);
    useEffect(() => {
        latest.current = onChange;
    });
    useEffect(() => {
        if (text === value) return;
        const timer = setTimeout(() => latest.current(text), 180);
        return () => clearTimeout(timer);
    }, [text, value]);
    return (
        <div className="relative min-w-[min(12rem,100%)] flex-1 basis-56 sm:max-w-72">
            <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-foreground-muted"
            />
            <Input
                type="search"
                aria-label={`Search ${words.many} by name`}
                placeholder="Search by name"
                maxLength={160}
                value={text}
                onChange={(event) => setText(event.target.value)}
                className="pr-11 pl-9 [&::-webkit-search-cancel-button]:hidden"
            />
            {text && (
                <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Clear the search"
                    onClick={(event) => {
                        event.currentTarget.parentElement?.querySelector('input')?.focus();
                        setText('');
                    }}
                    className="absolute top-0 right-0"
                >
                    <X aria-hidden="true" />
                </Button>
            )}
        </div>
    );
}

const VIEWS = [
    { view: 'board', label: 'Board', Icon: SquareKanban },
    { view: 'table', label: 'Table', Icon: TableProperties },
] as const;

/** Two addresses of the same list, so they are links. */
function ViewSwitch({ view, hrefWith }: { view: Filters['view']; hrefWith: ListProps['hrefWith'] }) {
    return (
        <nav aria-label="View" className="ml-auto flex rounded-md border border-border-control bg-surface">
            {VIEWS.map(({ view: value, label, Icon }) => (
                <AppLink
                    key={value}
                    href={hrefWith({ view: value })}
                    aria-current={value === view ? 'page' : undefined}
                    className="flex min-h-[calc(var(--wd-control)-2px)] items-center gap-2 rounded-md px-3 text-sm font-semibold text-foreground-soft transition-colors hover:text-primary aria-[current]:bg-primary-soft aria-[current]:text-primary forced-colors:aria-[current]:underline"
                >
                    <Icon aria-hidden="true" className="size-4" />
                    {label}
                </AppLink>
            ))}
        </nav>
    );
}

const ALL = 'all';

/** The stages with their numbers: in a row where there is room, otherwise in one field. */
export function StageFilter({
    value,
    counts,
    wide,
    onChange,
}: {
    value: StageValue | '';
    counts: Record<StageValue, number>;
    wide: boolean;
    onChange: Change;
}) {
    const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
    const choose = (stage: string) => onChange({ stage: stage === ALL ? '' : (stage as StageValue) });
    if (!wide) {
        return (
            <Select value={value || ALL} onValueChange={choose} aria-label="Stage">
                <SelectItem value={ALL}>All stages ({total})</SelectItem>
                {stages.map(({ value: stage, label }) => (
                    <SelectItem key={stage} value={stage}>
                        {label} ({counts[stage]})
                    </SelectItem>
                ))}
            </Select>
        );
    }
    return (
        <div role="group" aria-label="Stage" className="flex flex-wrap gap-1 border-b border-border pb-2">
            {[{ value: ALL, label: 'All' }, ...stages].map(({ value: stage, label }) => {
                const active = (value || ALL) === stage;
                return (
                    <button
                        key={stage}
                        type="button"
                        aria-pressed={active}
                        onClick={() => choose(stage)}
                        className={cn(
                            'flex min-h-control items-center gap-2 rounded-md px-2.5 text-sm font-medium text-foreground-soft transition-colors hover:bg-primary-wash',
                            active && 'bg-primary-soft text-primary forced-colors:underline',
                        )}
                    >
                        {stage !== ALL && <StageMark stage={stage as StageValue} />}
                        {label}
                        <span className={cn('tabular-nums', !active && 'text-foreground-muted')}>
                            {stage === ALL ? total : counts[stage as StageValue]}
                        </span>
                    </button>
                );
            })}
        </div>
    );
}

/** One stage of the board at a time, with the way to its neighbours. */
function StageSteps({
    value,
    counts,
    all,
    onChange,
}: {
    value: StageValue;
    counts: Record<StageValue, number>;
    /** There is room for all stages, so there is a way back to them. */
    all: boolean;
    onChange: (stage: StageValue | '') => void;
}) {
    const index = stages.findIndex((stage) => stage.value === value);
    const step = (by: number, text: string, Icon: typeof ChevronLeft) => {
        const stage = stages[index + by];
        return (
            <Button
                variant="secondary"
                size="icon"
                aria-label={stage ? `${text}: ${stage.label}` : text}
                // Stays in place with the focus at the end of the row.
                aria-disabled={!stage}
                onClick={() => stage && onChange(stage.value)}
                className="aria-disabled:cursor-not-allowed aria-disabled:border-transparent aria-disabled:bg-sunken aria-disabled:text-foreground-muted"
            >
                <Icon aria-hidden="true" />
            </Button>
        );
    };
    return (
        <div className="flex items-center gap-2">
            {step(-1, 'Previous stage', ChevronLeft)}
            <Select
                value={value}
                onValueChange={(stage) => onChange(stage as StageValue)}
                aria-label="Stage"
                className="w-auto min-w-0 flex-1 font-semibold sm:max-w-64"
            >
                {stages.map(({ value: stage, label }) => (
                    <SelectItem key={stage} value={stage}>
                        <span className="inline-flex items-center gap-2">
                            <StageMark stage={stage} />
                            {label} ({counts[stage]})
                        </span>
                    </SelectItem>
                ))}
            </Select>
            {step(1, 'Next stage', ChevronRight)}
            {all && (
                <Button variant="ghost" onClick={() => onChange('')}>
                    All stages
                </Button>
            )}
        </div>
    );
}

type Row = Lead & { href: string; now: Date };
const NAME: ColumnDef<Row, unknown> = {
    id: 'name',
    header: 'Name',
    cell: ({ row: { original } }) => (
        <>
            <AppLink href={original.href} className={ROW_LINK}>
                {original.brand_name}
            </AppLink>
            {original.contact_name && (
                <span className="block font-normal text-foreground-muted">{original.contact_name}</span>
            )}
        </>
    ),
};
const STAGE: ColumnDef<Row, unknown> = {
    id: 'stage',
    header: 'Stage',
    meta: { className: '@3xl:w-44' },
    cell: ({ row: { original } }) => <Stage stage={original.stage} />,
};
const REST: ColumnDef<Row, unknown>[] = [
    {
        id: 'value',
        header: 'Value',
        meta: { className: 'tabular-nums @3xl:w-36 @3xl:text-right', headClassName: 'text-right' },
        cell: ({ row: { original } }) =>
            original.value_minor === '0' ? (
                <span className="text-foreground-muted">No value</span>
            ) : (
                money({ currency: original.currency, amount_minor: original.value_minor })
            ),
    },
    {
        id: 'next',
        header: 'Next action',
        meta: { className: '@3xl:w-52 @3xl:pl-8', headClassName: 'pl-8', namesItself: true },
        cell: ({ row: { original } }) => (
            <span className="inline-flex flex-wrap gap-x-1">
                {original.next_action_due ? (
                    <>
                        <span className="text-foreground-muted @3xl:hidden">Next: </span>
                        <NextAction due={original.next_action_due} now={original.now} plain />
                    </>
                ) : (
                    <span className="text-foreground-muted">No next action</span>
                )}
            </span>
        ),
    },
];
const ALL_COLUMNS = [NAME, STAGE, ...REST];
const ONE_STAGE = [NAME, ...REST];

function LeadTable({
    label,
    rows,
    showStage,
    now,
    recordHref,
    onMove,
}: {
    label: string;
    rows: Lead[];
    showStage: boolean;
    now: Date;
    recordHref: (id: string) => string;
    onMove?: (id: string, stage: StageValue, control: string) => void;
}) {
    return (
        <DataTable<Row>
            label={label}
            columns={showStage ? ALL_COLUMNS : ONE_STAGE}
            rows={rows.map((row) => ({ ...row, href: recordHref(row.id), now }))}
            rowMenu={
                onMove &&
                ((row) => (
                    <MoveMenu
                        name={row.brand_name}
                        stage={row.stage}
                        onMove={(stage) => onMove(row.id, stage, '[data-move]')}
                    />
                ))
            }
        />
    );
}
