import type { ColumnDef } from '@tanstack/react-table';
import { Badge } from '@weavdash/ui/badge';
import { Button } from '@weavdash/ui/button';
import { PageState } from '@weavdash/ui/page-state';
import { Status } from '@weavdash/ui/status';
import { Plus } from 'lucide-react';
import { AppLink } from '../../app/app-link';
import { SearchField } from '../leads/list';
import { ONBOARDING } from '../leads/model';
import { More, ROW_LINK } from '../leads/parts';
import { useWide } from '../leads/use-wide';
import { DataTable } from '../shared/data-table';
import { FilterBar } from '../shared/filter-bar';
import { shortDay } from '../shared/format';
import { FILTERS, lastStep, requestSummary, suggestedTitle, type listRequests } from './model';
import { REQUEST_PAGE, type OnboardingRequest } from './types';

/** The suggested title only repeats the name of the client, so a row shows a title that someone chose. */
type Row = OnboardingRequest & { href: string; now: Date; ownTitle: boolean };
const COLUMNS: ColumnDef<Row, unknown>[] = [
    {
        id: 'name',
        header: 'Client',
        cell: ({ row: { original } }) => (
            <>
                <AppLink href={original.href} className={ROW_LINK}>
                    {original.brand_name}
                </AppLink>
                {original.ownTitle && <span className="block font-normal text-foreground-muted">{original.label}</span>}
            </>
        ),
    },
    {
        id: 'status',
        header: 'Status',
        meta: { className: '@3xl:w-48' },
        cell: ({ row: { original } }) => (
            <Badge variant={ONBOARDING[original.status].variant}>{ONBOARDING[original.status].label}</Badge>
        ),
    },
    {
        id: 'last',
        header: 'Last step',
        meta: { className: 'text-foreground-soft @3xl:w-72' },
        cell: ({ row: { original } }) => lastStep(original, original.now),
    },
    {
        id: 'created',
        header: 'Started',
        meta: { className: 'text-foreground-muted max-@3xl:hidden @3xl:w-36' },
        cell: ({ row: { original } }) => shortDay(new Date(original.created_at)),
    },
];

/** Every request of the workspace. It opens on what waits for a review. */
export function RequestList({
    listing: { status, counts, all, total, rows },
    empty,
    q,
    now,
    workspace,
    startHref,
    recordHref,
    onSearch,
    onFilter,
    onShow,
}: {
    listing: ReturnType<typeof listRequests>;
    /** There is no request at all. */
    empty: boolean;
    q: string;
    now: Date;
    workspace: string;
    startHref?: string;
    recordHref: (id: string) => string;
    onSearch: (q: string) => void;
    onFilter: (status: string) => void;
    onShow: (count: number) => void;
}) {
    const [ref, wide] = useWide(44);
    const start = startHref && (
        <Button asChild>
            <AppLink href={startHref}>
                <Plus aria-hidden="true" />
                Start onboarding
            </AppLink>
        </Button>
    );
    const summary = requestSummary(counts, q.trim() !== '', total);
    return (
        <div ref={ref}>
            <header className="mb-5">
                <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                    <h1 tabIndex={-1} className="outline-none">
                        Onboarding
                    </h1>
                    {!empty && start}
                </div>
                {!empty && <p className="mt-1 text-foreground-soft">{summary}</p>}
            </header>
            <Status>{q.trim() ? summary : ''}</Status>
            {empty ? (
                <div className="rounded-lg border border-border bg-surface">
                    <PageState kind="empty" title="No onboarding yet" actions={start}>
                        When a client says yes, send one private form. You get their details, what the work is about and
                        their files in one place, and you check them before you begin.
                    </PageState>
                </div>
            ) : (
                <>
                    <div className="mb-4 flex flex-wrap items-center gap-2">
                        <SearchField words={{ many: 'requests' }} value={q} onChange={onSearch} />
                    </div>
                    <div className="mb-4">
                        <FilterBar
                            label="Status"
                            wide={wide}
                            value={status}
                            onChange={onFilter}
                            options={[
                                ...FILTERS.map((value) => ({
                                    value,
                                    label: ONBOARDING[value].label,
                                    count: counts[value],
                                })),
                                { value: 'all', label: 'All', count: all },
                            ]}
                        />
                    </div>
                    {rows.length ? (
                        <div>
                            <DataTable<Row>
                                label="Onboarding requests"
                                columns={COLUMNS}
                                rows={rows.map((row) => ({
                                    ...row,
                                    href: recordHref(row.id),
                                    now,
                                    ownTitle: row.label !== suggestedTitle(workspace, row.brand_name),
                                }))}
                            />
                            <More total={total} shown={rows.length} onShow={onShow} step={REQUEST_PAGE} />
                        </div>
                    ) : (
                        <div className="rounded-lg border border-border bg-surface">
                            <PageState
                                kind="empty"
                                title={q.trim() ? 'No request matches' : EMPTY[status]}
                                actions={
                                    <Button
                                        variant="secondary"
                                        onClick={() => {
                                            onSearch('');
                                            onFilter('all');
                                            document.querySelector<HTMLElement>('#main h1')?.focus();
                                        }}
                                    >
                                        Show all requests
                                    </Button>
                                }
                            >
                                {q.trim()
                                    ? `No client and no title contains “${q.trim()}”${status === 'all' ? '' : ' with this status'}.`
                                    : 'The other requests are still here.'}
                            </PageState>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

const EMPTY = {
    submitted: 'Nothing waits for your review',
    draft: 'No client has an open invitation',
    correction: 'No client was asked for a change',
    accepted: 'Nothing is accepted yet',
    revoked: 'No access was ended',
    all: 'No request',
};
