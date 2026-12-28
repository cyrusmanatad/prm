import { lazyRouteComponent } from '@tanstack/react-router';
import { Button } from '@weavdash/ui/button';
import { Notice } from '@weavdash/ui/notice';
import { PageState } from '@weavdash/ui/page-state';
import { Suspense, type ReactNode } from 'react';
import type { LeadStage } from '../api/schemas';
import { WaitingBoard } from '../board/column';
import type { Columns } from '../board/use-columns';
import { orderOf, viewOf, type LeadOrder, type LeadSearch } from '../lib/search';
import { stageName } from '../lib/stage-name';
import type { Words } from '../lib/words';
import { AddLead } from './add-lead';
import { LeadTable } from './lead-table';
import { failureText, nothingFoundTitle } from './model';
import { More } from './more';
import { useKept } from './use-kept';
import type { LeadListState } from './use-lead-list';

/** What drags is loaded only with the board. As for a screen, the page loads anew once if its file is not there. */
const Board = lazyRouteComponent(() => import('../board/board'));

/** The leads, or what stands in their place. */
export function Content({
    list,
    rows,
    columns,
    notice,
    single,
    isHeld,
    hold,
    search,
    words,
    workspaceId,
    total,
    isEmpty,
    onOrder,
    onClear,
    onRetry,
    onRetryColumn,
}: {
    /** The leads for the filters in the address. */
    list: LeadListState;
    /** The rows of the table. They are others if the board shows one stage of them. */
    rows: LeadListState;
    /** The board. Null if there is a table. */
    columns: Columns | null;
    /** Why the leads may be old: 'offline', or the error of an update. */
    notice: unknown;
    /** The one stage of the board that is shown. */
    single: LeadStage | null;
    /** A menu is open or a card is dragged. */
    isHeld: boolean;
    hold: (by: string, isOn: boolean) => void;
    search: LeadSearch;
    words: Words;
    workspaceId: string;
    /** How many rows there are. */
    total: number;
    /** The workspace has no lead at all. */
    isEmpty: boolean;
    onOrder: (order: LeadOrder) => void;
    onClear: () => void;
    onRetry: () => void;
    onRetryColumn: (column: LeadListState) => void;
}) {
    const above = useKept(notice, isHeld);
    const failure = list.failure ?? rows.failure;
    if (failure !== null) {
        return (
            <Card>
                <PageState
                    kind="error"
                    title={`${words.Many} did not load`}
                    actions={<Button onClick={onRetry}>Try again</Button>}
                >
                    {failureText(failure)}
                </PageState>
            </Card>
        );
    }
    if ((list.isLoading || rows.isLoading) && list.isOffline) {
        return (
            <Card>
                <PageState kind="paused" title="You are offline">
                    The {words.many} load as soon as you are connected again.
                </PageState>
            </Card>
        );
    }
    if (isEmpty) {
        const canWrite = list.latest?.canWrite;
        return (
            <Card>
                <PageState
                    kind="empty"
                    title={`No ${words.many} yet`}
                    actions={canWrite && <AddLead workspaceId={workspaceId}>Add your first {words.one}</AddLead>}
                >
                    {canWrite
                        ? `Add a ${words.one === 'client' ? 'client' : 'brand'} you are talking to. A name is enough to start.`
                        : `Others in this workspace add the ${words.many}. They appear here.`}
                </PageState>
            </Card>
        );
    }
    /** A stage of the board that is only empty says what belongs there. */
    const isEmptyStage = single !== null && !search.q && !search.due;
    if (!list.isLoading && list.leads.length === 0 && !isEmptyStage) {
        return (
            <Card>
                <PageState
                    kind="empty"
                    title={nothingFoundTitle(search, words)}
                    actions={
                        <Button variant="secondary" onClick={onClear}>
                            Show all {words.many}
                        </Button>
                    }
                >
                    {search.q
                        ? `The search looks at names only, and none contains “${search.q}” with these filters.`
                        : 'Nothing fits these filters now.'}
                </PageState>
            </Card>
        );
    }
    const isBoard = viewOf(search) === 'board';
    return (
        <>
            {above !== null && <ListNotice about={above} onRetry={onRetry} className="mb-4" />}
            {columns ? (
                <Suspense fallback={<WaitingBoard label={`${words.Many} by stage`} />}>
                    <Board
                        // What is dragged belongs to these filters.
                        key={JSON.stringify([search.q, search.due])}
                        columns={columns}
                        stageCounts={list.isLoading ? null : (list.latest?.stageCounts ?? null)}
                        words={words}
                        workspaceId={workspaceId}
                        search={search}
                        hold={hold}
                        onRetry={onRetryColumn}
                    />
                </Suspense>
            ) : single && !rows.isLoading && rows.leads.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border-control px-5 py-8 text-sm text-foreground-soft">
                    {words.Many} that you move to {stageName(single)} appear here.
                </p>
            ) : (
                <LeadTable
                    label={words.Many}
                    leads={rows.leads}
                    workspaceId={workspaceId}
                    now={new Date(rows.readAt)}
                    isBoard={isBoard}
                    {...(!isBoard && { order: { value: orderOf(search), onChange: onOrder } })}
                    loading={rows.isLoading}
                    // While it is not known, the table keeps room for the menus.
                    canWrite={rows.latest?.canWrite !== false}
                    onMenu={hold}
                />
            )}
            {/* Above the rows it would move them under the open menu. */}
            {notice !== above && notice !== null && <ListNotice about={notice} onRetry={onRetry} className="mt-4" />}
            {!columns && (
                <More
                    // Another list knows nothing of what was loaded here.
                    key={JSON.stringify([search, single])}
                    hasMore={rows.hasMore}
                    shown={rows.leads.length}
                    total={total}
                    pending={rows.isAdding}
                    failure={rows.moreFailure}
                    noun={words.many}
                    onShow={rows.showMore}
                />
            )}
        </>
    );
}

/** Why the rows may be old: 'offline', or the error of an update. */
function ListNotice({ about, onRetry, className }: { about: unknown; onRetry: () => void; className: string }) {
    if (about === 'offline') {
        return (
            <Notice kind="paused" title="You are offline" className={className}>
                <p>This list may be out of date. It updates when you are connected again.</p>
            </Notice>
        );
    }
    return (
        <Notice
            kind="error"
            title="The list could not be updated"
            className={className}
            actions={
                <Button variant="secondary" onClick={onRetry}>
                    Try again
                </Button>
            }
        >
            <p>{failureText(about)}</p>
        </Notice>
    );
}

const Card = ({ children }: { children: ReactNode }) => (
    <div className="rounded-lg border border-border bg-surface">{children}</div>
);
