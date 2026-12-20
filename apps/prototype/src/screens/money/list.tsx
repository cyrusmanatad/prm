import type { ColumnDef } from '@tanstack/react-table';
import { Badge } from '@weavdash/ui/badge';
import { Button } from '@weavdash/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@weavdash/ui/dropdown-menu';
import { PageState } from '@weavdash/ui/page-state';
import { Download, Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { AppLink } from '../../app/app-link';
import { showMessage } from '../../app/messages';
import { More, ROW_LINK } from '../leads/parts';
import { useWide } from '../leads/use-wide';
import { DataTable } from '../shared/data-table';
import { FilterBar } from '../shared/filter-bar';
import { money } from '../shared/format';
import { PartNav } from '../shared/part-nav';
import {
    balanceOf,
    dueOf,
    INVOICE_FILTERS,
    invoiceState,
    invoiceSummary,
    leftOf,
    PAYMENT_FILTERS,
    paymentState,
    paymentSummary,
    receivedOn,
    type listInvoices,
    type listPayments,
    type State,
} from './model';
import { MONEY_PAGE, type Invoice, type Payment } from './types';

const StateBadge = ({ label, variant }: State) => <Badge variant={variant}>{label}</Badge>;
const RIGHT = 'tabular-nums @3xl:w-36 @3xl:text-right';

type InvoiceRow = Invoice & { href: string; now: Date };
const INVOICES: ColumnDef<InvoiceRow, unknown>[] = [
    {
        id: 'for',
        header: 'For',
        cell: ({ row: { original } }) => (
            <>
                <AppLink href={original.href} className={ROW_LINK}>
                    {original.recipient_name}
                </AppLink>
                <span className="block font-normal text-foreground-muted">
                    {original.lines[0]!.description}
                    {original.lines.length > 1 && ` and ${original.lines.length - 1} more`}
                </span>
            </>
        ),
    },
    {
        id: 'state',
        header: 'State',
        meta: { className: '@3xl:w-40' },
        cell: ({ row: { original } }) => <StateBadge {...invoiceState(original, original.now)} />,
    },
    {
        id: 'due',
        header: 'Due',
        meta: { className: 'text-foreground-soft @3xl:w-44', namesItself: true },
        cell: ({ row: { original } }) => (
            <>
                {original.due_date && <span className="@3xl:hidden">Due </span>}
                {dueOf(original, original.now)}
            </>
        ),
    },
    {
        id: 'total',
        header: 'Total',
        meta: { className: RIGHT, headClassName: 'text-right' },
        cell: ({ row: { original } }) => money({ currency: original.currency, amount_minor: original.total_minor }),
    },
    {
        id: 'open',
        header: 'Still to come',
        meta: { className: RIGHT, headClassName: 'text-right', namesItself: true },
        cell: ({ row: { original } }) =>
            original.status === 'voided' || balanceOf(original) === '0' ? (
                <span className="text-foreground-muted @max-3xl:hidden">None</span>
            ) : (
                <>
                    <span className="text-foreground-muted @3xl:hidden">Still to come: </span>
                    <span className="font-semibold">
                        {money({ currency: original.currency, amount_minor: balanceOf(original) })}
                    </span>
                </>
            ),
    },
];

type PaymentRow = Payment & { href: string; now: Date };
const PAYMENTS: ColumnDef<PaymentRow, unknown>[] = [
    {
        id: 'amount',
        header: 'Amount',
        cell: ({ row: { original } }) => (
            <>
                <AppLink href={original.href} className={`${ROW_LINK} tabular-nums`}>
                    {money(original)}
                </AppLink>
                <span className="block font-normal text-foreground-muted">{original.evidence_reference}</span>
            </>
        ),
    },
    {
        id: 'received',
        header: 'Received',
        meta: { className: 'text-foreground-soft @3xl:w-40' },
        cell: ({ row: { original } }) => receivedOn(original, original.now),
    },
    {
        id: 'state',
        header: 'State',
        meta: { className: '@3xl:w-40' },
        cell: ({ row: { original } }) => <StateBadge {...paymentState(original)} />,
    },
    {
        id: 'for',
        header: 'Matched to',
        meta: { className: 'text-foreground-soft wrap-anywhere @3xl:w-64' },
        cell: ({ row: { original } }) => {
            const names = original.allocations
                .filter(({ reversal_reason }) => reversal_reason === null)
                .map(({ recipient_name }) => recipient_name);
            return names.length ? (
                new Intl.ListFormat('en-GB').format(new Set(names))
            ) : (
                <span className="text-foreground-muted">Nothing</span>
            );
        },
    },
    {
        id: 'left',
        header: 'Not matched',
        meta: { className: RIGHT, headClassName: 'text-right', namesItself: true },
        cell: ({ row: { original } }) =>
            original.status === 'voided' || leftOf(original) === '0' ? (
                <span className="text-foreground-muted @max-3xl:hidden">None</span>
            ) : (
                <>
                    <span className="text-foreground-muted @3xl:hidden">Not matched: </span>
                    {money({ currency: original.currency, amount_minor: leftOf(original) })}
                </>
            ),
    },
];

/** Both lists of the money area under one heading. `part` is the one that is open. */
export function MoneyList({
    part,
    invoices,
    payments,
    shown,
    now,
    canWrite,
    exports,
    hrefs,
    onFilter,
    onShow,
    onRecord,
}: {
    part: 'invoices' | 'payments';
    invoices: ReturnType<typeof listInvoices>;
    payments: ReturnType<typeof listPayments>;
    shown: number;
    now: Date;
    canWrite: boolean;
    /** Only a Professional can download a file. */
    exports: boolean;
    hrefs: { invoices: string; payments: string; draft: string; record: (id: string) => string };
    onFilter: (show: string) => void;
    onShow: (count: number) => void;
    onRecord: () => void;
}) {
    const [ref, wide] = useWide(36);
    const draft = canWrite && (
        <Button asChild>
            <AppLink href={hrefs.draft}>
                <Plus aria-hidden="true" />
                Draft an invoice
            </AppLink>
        </Button>
    );
    const record = canWrite && (
        <Button data-record="" onClick={onRecord}>
            <Plus aria-hidden="true" />
            Record a payment
        </Button>
    );
    const onInvoices = part === 'invoices';
    const list = onInvoices ? invoices : payments;
    const filters = Object.entries(onInvoices ? INVOICE_FILTERS : PAYMENT_FILTERS).map(([value, label]) => ({
        value,
        label,
        count: (list.counts as Record<string, number>)[value] ?? 0,
    }));
    const rows = list.rows.slice(0, shown);
    return (
        <div ref={ref}>
            <header className="mb-5">
                <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                    <h1 tabIndex={-1} className="outline-none">
                        Money
                    </h1>
                    <div className="flex flex-wrap gap-2">
                        {exports && <ExportMenu />}
                        {list.counts.all > 0 && (onInvoices ? draft : record)}
                    </div>
                </div>
                <p className="mt-1 max-w-prose text-foreground-soft">
                    Private invoice drafts, and payments you type in after they arrive. WeavDash sends no invoice and
                    moves no money.
                </p>
            </header>
            <PartNav
                label="Parts of Money"
                parts={[
                    { text: 'Invoices', href: hrefs.invoices, current: onInvoices, count: invoices.counts.open },
                    {
                        text: 'Payments',
                        href: hrefs.payments,
                        current: !onInvoices,
                        count: payments.counts.all - payments.counts.voided,
                    },
                ]}
            />
            {list.counts.all === 0 ? (
                <Surface>
                    {onInvoices ? (
                        <PageState kind="empty" title="No invoice draft yet" actions={draft}>
                            Work out what you will ask for, line by line, and see what is still to come in. You send the
                            invoice itself from your own program.
                        </PageState>
                    ) : (
                        <PageState kind="empty" title="No payment recorded yet" actions={record}>
                            When money arrives in your account, write it down here and match it to a draft.
                        </PageState>
                    )}
                </Surface>
            ) : (
                <>
                    <p className="mb-4 text-lg font-semibold text-balance tabular-nums">
                        {onInvoices ? invoiceSummary(invoices) : paymentSummary(payments)}
                    </p>
                    <div className="mb-4">
                        <FilterBar
                            label={onInvoices ? 'Invoices' : 'Payments'}
                            wide={wide}
                            value={list.filter}
                            options={filters}
                            onChange={onFilter}
                        />
                    </div>
                    {rows.length === 0 ? (
                        <Surface>
                            <PageState
                                kind="empty"
                                title={onInvoices ? 'No invoice here' : 'No payment here'}
                                actions={
                                    <Button
                                        variant="secondary"
                                        onClick={() => {
                                            onFilter('all');
                                            document.querySelector<HTMLElement>('#main h1')?.focus();
                                        }}
                                    >
                                        Show all
                                    </Button>
                                }
                            >
                                Nothing is in this state now.
                            </PageState>
                        </Surface>
                    ) : (
                        <div>
                            {onInvoices ? (
                                <DataTable<InvoiceRow>
                                    label="Invoice drafts"
                                    columns={INVOICES}
                                    rows={(rows as Invoice[]).map((row) => ({
                                        ...row,
                                        href: hrefs.record(row.id),
                                        now,
                                    }))}
                                />
                            ) : (
                                <DataTable<PaymentRow>
                                    label="Payments"
                                    columns={PAYMENTS}
                                    rows={(rows as Payment[]).map((row) => ({
                                        ...row,
                                        href: hrefs.record(row.id),
                                        now,
                                    }))}
                                />
                            )}
                            <More total={list.rows.length} shown={rows.length} onShow={onShow} step={MONEY_PAGE} />
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

const Surface = ({ children }: { children: ReactNode }) => (
    <div className="rounded-lg border border-border bg-surface">{children}</div>
);

function ExportMenu() {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="secondary">
                    <Download aria-hidden="true" />
                    Download as CSV
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
                {['Invoices', 'Payments'].map((name) => (
                    <DropdownMenuItem
                        key={name}
                        onSelect={() =>
                            showMessage({
                                kind: 'done',
                                title: `${name}: the prototype does not create files.`,
                                text: 'The real file holds every record in plain text, so keep it somewhere private.',
                            })
                        }
                    >
                        {name}
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
