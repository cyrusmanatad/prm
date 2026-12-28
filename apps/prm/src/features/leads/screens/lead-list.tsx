import { getRouteApi } from '@tanstack/react-router';
import { cn } from '@weavdash/ui/cn';
import { Status } from '@weavdash/ui/status';
import { Plus } from 'lucide-react';
import { useRef } from 'react';
import { useLate } from '../../../components/data-table/use-late';
import { useWorkspace } from '../../../lib/session/context';
import { isFiltered, NO_FILTERS, orderSearch, type LeadSearch } from '../lib/search';
import { wordsFor } from '../lib/words';
import { AddLead } from '../list/add-lead';
import { Content } from '../list/content';
import { Filters } from '../list/filters';
import { summaryOf, totalOf } from '../list/model';
import { ReadOnlyNote } from '../list/read-only-note';
import { useLeadList } from '../list/use-lead-list';
import { useKept } from '../list/use-kept';
import { useNews } from '../list/use-news';
import { useRowFocus } from '../list/use-row-focus';
import { useWide } from '../list/use-wide';

const route = getRouteApi('/w/$workspaceId/leads');

export function LeadList() {
    const workspace = useWorkspace();
    const words = wordsFor(workspace);
    const search = route.useSearch();
    const navigate = route.useNavigate();
    const list = useLeadList(search);
    const isRefreshing = useLate(list.isRefreshing);
    const isSaving = useLate(list.isSaving);
    const doing = isSaving ? 'Saving…' : isRefreshing ? 'Updating…' : '';
    /** Its room stays while a menu is open. Another line would move the rows. */
    const room = useKept(doing, list.hasMenu);
    // The stages in a row need this much room.
    const [content, wide] = useWide(40);
    const heading = useRef<HTMLHeadingElement>(null);
    const onFocus = useRowFocus(heading);

    const change = (next: LeadSearch, { replace } = { replace: false }) =>
        void navigate({ search: (current) => ({ ...current, ...next }), replace, resetScroll: false });
    // The buttons that call these two disappear, so the focus goes to the title.
    const clear = () => {
        change(NO_FILTERS);
        heading.current?.focus();
    };
    const retry = () => {
        void list.retry();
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
        isLoading,
        isOffline: list.isOffline,
        answer,
        words,
        summary: isEmpty ? `No ${words.many} yet.` : summary,
        isFiltered: isFiltered(search),
    });

    return (
        <>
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
                        search={search}
                        counts={knowsCounts ? (latest?.stageCounts ?? null) : null}
                        wide={wide}
                        onChange={change}
                        onClear={clear}
                    />
                )}
                <Content
                    list={list}
                    search={search}
                    words={words}
                    workspaceId={workspace.id}
                    total={total}
                    isEmpty={isEmpty}
                    onOrder={(order) => change(orderSearch(order))}
                    onClear={clear}
                    onRetry={retry}
                />
            </div>
        </>
    );
}
