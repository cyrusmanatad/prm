import { getRouteApi } from '@tanstack/react-router';
import { cn } from '@weavdash/ui/cn';
import { Status } from '@weavdash/ui/status';
import { Plus } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useLate } from '../../../components/data-table/use-late';
import { useWorkspace } from '../../../lib/session/context';
import type { LeadStage } from '../api/schemas';
import { useColumns } from '../board/use-columns';
import { isFiltered, NO_FILTERS, orderSearch, queryOf, viewOf, type LeadQuery, type LeadSearch } from '../lib/search';
import { wordsFor } from '../lib/words';
import { AddLead } from '../list/add-lead';
import { Content } from '../list/content';
import { Filters } from '../list/filters';
import { countOf, firstStage, summaryOf, totalOf } from '../list/model';
import { ReadOnlyNote } from '../list/read-only-note';
import { useHold } from '../list/use-hold';
import { useKept } from '../list/use-kept';
import { useLeadRead, useShownList } from '../list/use-lead-list';
import { useNews } from '../list/use-news';
import { useRowFocus } from '../list/use-row-focus';
import { useWidth } from '../list/use-width';

const route = getRouteApi('/w/$workspaceId/leads');

/**
 * How much room, in rem, the five columns of the board need, the stages of the table in a row, and the order beside the
 * views.
 */
const ROOM = { board: 52, table: 40, order: 59 };

export function LeadList() {
    const workspace = useWorkspace();
    const words = wordsFor(workspace);
    const search = route.useSearch();
    const navigate = route.useNavigate();
    const { q, due, stage } = search;
    const isBoard = viewOf(search) === 'board';
    const [content, width] = useWidth();
    const isWide = width !== null && width >= ROOM[viewOf(search)];
    const mode = !isBoard ? 'table' : isWide && !stage ? 'columns' : 'steps';
    const { isHeld, hold } = useHold(JSON.stringify([search, mode]));

    /** What the address asks for. On the board it brings the numbers of all stages. */
    const list = useShownList(useLeadRead(useMemo(() => queryOf(search), [search])), isHeld);
    const filters = useMemo(() => ({ q, due }), [q, due]);
    const columns = useColumns(filters, mode === 'columns', isHeld);

    // A narrow board starts with the first stage that has a lead. It stays there when the last one leaves. Numbers from
    // before the person added a lead do not decide it: that lead would not be there when the person comes back.
    const [first, setFirst] = useState<{ filters: LeadQuery; stage: LeadStage; isSure: boolean } | null>(null);
    const needsFirst = mode === 'steps' && !stage && width !== null;
    if (needsFirst && !list.isLoading && list.latest && !(first?.filters === filters && first.isSure)) {
        const next = firstStage(list.latest.stageCounts);
        const isSure = !list.isOutdated || list.isSaving;
        if (first?.filters !== filters || first.stage !== next || isSure) setFirst({ filters, stage: next, isSure });
    }
    const start = needsFirst && first?.filters === filters ? first.stage : null;
    const single = mode === 'steps' ? (stage ?? start) : null;
    // A list of its own, so that the rows before those of a stage are never the leads of all stages.
    const ofSingle = useMemo(() => single && { ...filters, stage: single }, [filters, single]);
    const step = useShownList(useLeadRead(ofSingle), isHeld);
    const rows = mode === 'steps' ? step : list;

    const lists = mode === 'columns' ? [list, ...Object.values(columns)] : start === null ? [list] : [list, step];
    const isRefreshing = useLate(lists.some((one) => one.isRefreshing));
    const isSaving = useLate(list.isSaving);
    const doing = isSaving ? 'Saving…' : isRefreshing ? 'Updating…' : '';
    /** Its room stays while a menu is open. Another line would move the rows. */
    const room = useKept(doing, isHeld);
    const heading = useRef<HTMLHeadingElement>(null);
    const onFocus = useRowFocus(heading, {
        isSaving: list.isSaving,
        isReading: lists.some((one) => one.isLoading || one.isRefreshing),
        path: `/w/${workspace.id}/leads`,
    });

    /** The filters are no steps of their own, so that Back leaves the list. */
    const change = (next: LeadSearch) =>
        void navigate({ search: (current) => ({ ...current, ...next }), replace: true, resetScroll: false });
    // The buttons that call these two disappear, so the focus goes to the title.
    const clear = () => {
        change(NO_FILTERS);
        heading.current?.focus();
    };
    const retry = () => {
        for (const one of lists.filter((one) => one.failure ?? one.refreshFailure)) void one.retry();
        heading.current?.focus();
    };

    const { latest, isLoading } = list;
    /** Null while the answer for these filters is not here. */
    const answer = isLoading ? null : latest;
    const summary = answer ? summaryOf(answer, search, words) : '';
    const total = answer ? totalOf(answer.counts) : 0;
    const isEmpty = answer !== null && total === 0 && !isFiltered(search);
    // Counts depend on neither the stage nor the order, so they stay while another stage loads.
    const knowsCounts =
        answer !== null || (latest?.filters.q === (search.q ?? '') && latest.filters.due === (search.due ?? false));
    const news = useNews({
        isLoading: lists.some((one) => one.isLoading && one.failure === null),
        isOffline: list.isOffline,
        answer,
        words,
        summary: isEmpty ? `No ${words.many} yet.` : summary,
        isFiltered: isFiltered(search),
    });

    return (
        // The frame gives a page with this mark more room.
        <div data-wide="">
            {latest?.canWrite === false && <ReadOnlyNote />}
            <header className="mb-5">
                <div className="flex min-h-control items-center justify-between gap-x-6">
                    <h1 ref={heading} tabIndex={-1} className="min-w-0 outline-none">
                        {words.Many}
                    </h1>
                    {latest?.canWrite && !isEmpty && (
                        <AddLead workspaceId={workspace.id} variant="secondary">
                            <Plus aria-hidden="true" />
                            Add a {words.one}
                        </AddLead>
                    )}
                </div>
                {!isEmpty && list.failure === null && (
                    // Its height stays while it is empty, so that the list below does not jump.
                    <p className="mt-1 min-h-6 wrap-anywhere text-foreground-soft tabular-nums">
                        {summary}
                        {room && (
                            <span className={cn('text-foreground-muted', !doing && 'invisible')}> {doing || room}</span>
                        )}
                    </p>
                )}
            </header>
            <Status>{news}</Status>
            <Status>{list.isSaving ? 'Saving…' : ''}</Status>
            <div ref={content} onFocus={onFocus}>
                {!isEmpty && (
                    <Filters
                        words={words}
                        workspaceId={workspace.id}
                        search={search}
                        counts={knowsCounts ? (latest?.stageCounts ?? null) : null}
                        wide={isWide}
                        orderFirst={width !== null && width >= ROOM.order}
                        single={mode === 'steps' ? (single ?? undefined) : null}
                        onChange={change}
                        onClear={clear}
                    />
                )}
                <Content
                    list={list}
                    rows={rows}
                    columns={mode === 'columns' ? columns : null}
                    notice={
                        list.isOffline
                            ? 'offline'
                            : (lists.find((one) => one.refreshFailure !== null)?.refreshFailure ?? null)
                    }
                    single={single}
                    isHeld={isHeld}
                    hold={hold}
                    search={search}
                    words={words}
                    workspaceId={workspace.id}
                    total={start === null ? total : countOf(latest?.stageCounts ?? [], start)}
                    isEmpty={isEmpty}
                    onOrder={(order) => change(orderSearch(order))}
                    onClear={clear}
                    onRetry={retry}
                    onRetryColumn={(column) => void column.retry()}
                />
            </div>
        </div>
    );
}
