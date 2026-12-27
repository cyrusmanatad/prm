import { Button } from '@weavdash/ui/button';
import { Notice } from '@weavdash/ui/notice';
import { PageState } from '@weavdash/ui/page-state';
import type { ReactNode } from 'react';
import { orderOf, type LeadOrder, type LeadSearch } from '../lib/search';
import type { Words } from '../lib/words';
import { AddLead } from './add-lead';
import { LeadTable } from './lead-table';
import { failureText, nothingFoundTitle } from './model';
import { More } from './more';
import type { LeadListState } from './use-lead-list';

/** The leads, or what stands in their place. */
export function Content({
    list,
    search,
    words,
    workspaceId,
    total,
    isEmpty,
    onOrder,
    onClear,
    onRetry,
}: {
    list: LeadListState;
    search: LeadSearch;
    words: Words;
    workspaceId: string;
    total: number;
    /** The workspace has no lead at all. */
    isEmpty: boolean;
    onOrder: (order: LeadOrder) => void;
    onClear: () => void;
    onRetry: () => void;
}) {
    const { leads, isLoading, isOffline, failure, refreshFailure } = list;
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
    if (isLoading && isOffline) {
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
    if (!isLoading && leads.length === 0) {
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
    return (
        <>
            {isOffline && (
                <Notice kind="paused" title="You are offline" className="mb-4">
                    <p>This list may be out of date. It updates when you are connected again.</p>
                </Notice>
            )}
            {refreshFailure !== null && !isOffline && (
                <Notice
                    kind="error"
                    title="The list could not be updated"
                    className="mb-4"
                    actions={
                        <Button variant="secondary" onClick={onRetry}>
                            Try again
                        </Button>
                    }
                >
                    <p>{failureText(refreshFailure)}</p>
                </Notice>
            )}
            <LeadTable
                label={words.Many}
                leads={leads}
                workspaceId={workspaceId}
                now={new Date(list.readAt)}
                order={orderOf(search)}
                onOrder={onOrder}
                loading={isLoading}
                // While it is not known, the table keeps room for the menus.
                canWrite={list.latest?.canWrite !== false}
                onMenu={list.onMenu}
            />
            <More
                // Another list knows nothing of what was loaded here.
                key={JSON.stringify(search)}
                hasMore={list.hasMore}
                shown={leads.length}
                total={total}
                pending={list.isAdding}
                failure={list.moreFailure}
                noun={words.many}
                onShow={list.showMore}
            />
        </>
    );
}

const Card = ({ children }: { children: ReactNode }) => (
    <div className="rounded-lg border border-border bg-surface">{children}</div>
);
