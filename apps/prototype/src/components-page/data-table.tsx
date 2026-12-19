import {
    flexRender,
    functionalUpdate,
    getCoreRowModel,
    getSortedRowModel,
    useReactTable,
    type ColumnDef,
    type RowData,
    type SortingState,
} from '@tanstack/react-table';
import { Button } from '@weavdash/ui/button';
import { Checkbox } from '@weavdash/ui/checkbox';
import { cn } from '@weavdash/ui/cn';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuTrigger,
} from '@weavdash/ui/dropdown-menu';
import { Status } from '@weavdash/ui/status';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@weavdash/ui/table';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown } from 'lucide-react';
import { useId, useState, type ReactNode, type RefObject } from 'react';

declare module '@tanstack/react-table' {
    // The names of the parameters must match the original.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    interface ColumnMeta<TData extends RowData, TValue> {
        /** How both directions are called: "A to Z" and "Z to A". Their presence makes the column sortable. */
        order?: { asc: string; desc: string };
        /** For the cells on a wide screen, and for their place when a row is stacked. */
        className?: string;
        /** The cell says the name of its column itself while the row is stacked. Otherwise only screen readers get it. */
        namesItself?: boolean;
        /** For the title of the column. */
        headClassName?: string;
    }
}

type Row = { id: string; name: string };

/**
 * A table in the app, not in `@weavdash/ui` (design D4). Below 48rem of its own width each row is stacked, so it fits a
 * phone and a narrow place beside a sidebar, and grows with larger text. The order is then in a menu.
 *
 * Every column needs an `id`, and a sortable one `meta.order` and a text as its header. The first column is the name of the row.
 */
export function DataTable<T extends Row>({
    title,
    noun,
    columns,
    rows,
    start,
    placeholder,
    status,
    onStatus,
    titleRef,
    rowMenu,
    bulkActions,
}: {
    title: string;
    /** What a row is, one and many: `['lead', 'leads']`. */
    noun: [string, string];
    /** Keep it outside the component, so that it is the same object each time. */
    columns: ColumnDef<T, unknown>[];
    rows: T[];
    /** The order at the beginning. */
    start: SortingState;
    /** Stands in place of the rows: loading, empty or failed. */
    placeholder?: ReactNode;
    /** What happened last, for screen readers. The table sets it for the order and the selection, you for the rest. */
    status: string;
    onStatus: (status: string) => void;
    /** Takes the focus when the row or button that had it is gone. */
    titleRef: RefObject<HTMLHeadingElement | null>;
    /** The menu at the end of a row. */
    rowMenu: (row: T) => ReactNode;
    /** Buttons for the selected rows. Call `done` after one has worked. */
    bulkActions: (ids: string[], done: (status: string) => void) => ReactNode;
}) {
    const titleId = useId();
    const selectAllId = useId();
    const [sorting, setSorting] = useState(start);
    const [selection, setSelection] = useState<Record<string, boolean>>({});
    const count = `${rows.length} ${noun[rows.length === 1 ? 0 : 1]}`;
    const sortable = columns.filter(({ meta }) => meta?.order);
    /** The order in words: "Value, highest first". */
    const name = ([order]: SortingState) => {
        const column = sortable.find(({ id }) => id === order?.id);
        return `${String(column?.header)}, ${column?.meta?.order?.[order?.desc ? 'desc' : 'asc']}`;
    };
    // It returns functions that change without the compiler noticing. This app does not use the React Compiler.
    // eslint-disable-next-line react-hooks/incompatible-library
    const table = useReactTable({
        data: rows,
        columns,
        state: { sorting, rowSelection: selection },
        getRowId: (row) => row.id,
        enableSortingRemoval: false,
        enableMultiSort: false,
        onSortingChange: (update) => {
            const next = functionalUpdate(update, sorting);
            setSorting(next);
            onStatus(`Sorted by ${name(next)}`);
        },
        onRowSelectionChange: (update) => {
            const next = functionalUpdate(update, selection);
            setSelection(next);
            onStatus(`${rows.filter(({ id }) => next[id]).length} of ${count} selected`);
        },
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
    });

    const selected = table.getSelectedRowModel().rows.map(({ id }) => id);
    const all = table.getIsAllRowsSelected() || (selected.length > 0 && 'indeterminate');
    const selectAll = () => table.toggleAllRowsSelected(all !== true);
    const clear = (message: string) => {
        setSelection({});
        onStatus(message);
        titleRef.current?.focus();
    };

    const actions =
        // While it loads or has failed, the selected rows cannot be seen, so nothing may happen to them.
        selected.length > 0 && !placeholder ? (
            <div role="group" aria-label={`Selected ${noun[1]}`} className="flex flex-wrap gap-2">
                {bulkActions(selected, clear)}
                <Button variant="ghost" onClick={() => clear('Nothing selected')}>
                    Clear
                </Button>
            </div>
        ) : null;

    return (
        <div className="@container overflow-hidden rounded-lg border border-border bg-surface">
            <div className="flex min-h-18 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border px-5 py-3 sm:px-6">
                <div className="flex flex-wrap items-baseline gap-x-3">
                    <h3 ref={titleRef} id={titleId} tabIndex={-1} className="rounded-sm text-lg">
                        {title}
                    </h3>
                    {!placeholder && (
                        <p className="text-sm text-foreground-muted tabular-nums">
                            {selected.length ? `${selected.length} of ${count} selected` : count}
                        </p>
                    )}
                </div>
                {actions && <div className="hidden @3xl:block">{actions}</div>}
                <Status>{status}</Status>
            </div>
            {placeholder ?? (
                <>
                    <div className="flex flex-wrap items-center justify-between gap-x-4 border-b border-border-subtle px-2 py-1 @3xl:hidden">
                        <div className="flex items-center">
                            <Checkbox id={selectAllId} checked={all} onCheckedChange={selectAll} />
                            <label htmlFor={selectAllId} className="pr-2 text-sm font-medium">
                                Select all
                            </label>
                        </div>
                        {/* In place of the order, so that the rows do not move under the finger. */}
                        {actions ?? (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="ghost" className="px-3">
                                        <span className="sr-only">Order: </span>
                                        {name(sorting)}
                                        <ChevronDown aria-hidden="true" />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuLabel>Order</DropdownMenuLabel>
                                    <DropdownMenuRadioGroup
                                        value={sorting.map(({ id, desc }) => `${id} ${desc}`).join()}
                                        onValueChange={(value) => {
                                            const [id = '', desc] = value.split(' ');
                                            table.setSorting([{ id, desc: desc === 'true' }]);
                                        }}
                                    >
                                        {sortable.flatMap(({ id = '' }) =>
                                            [false, true].map((desc) => (
                                                <DropdownMenuRadioItem key={`${id} ${desc}`} value={`${id} ${desc}`}>
                                                    {name([{ id, desc }])}
                                                </DropdownMenuRadioItem>
                                            )),
                                        )}
                                    </DropdownMenuRadioGroup>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        )}
                    </div>
                    {/* The roles are repeated, because a stacked row is no longer a table row for some browsers. */}
                    <Table role="table" aria-labelledby={titleId} className="block @3xl:table">
                        <TableHeader role="rowgroup" className="hidden @3xl:table-header-group">
                            <TableRow role="row">
                                <TableHead role="columnheader" className="w-0 py-1 pr-0 pl-3 first:pl-3 sm:first:pl-4">
                                    <Checkbox
                                        aria-label={`Select all ${noun[1]}`}
                                        checked={all}
                                        onCheckedChange={selectAll}
                                    />
                                </TableHead>
                                {table.getLeafHeaders().map(({ id, column, getContext }) => {
                                    const { header, meta } = column.columnDef;
                                    const title = flexRender(header, getContext());
                                    const sorted = column.getIsSorted();
                                    const Arrow = { asc: ArrowUp, desc: ArrowDown, none: ArrowUpDown }[
                                        sorted || 'none'
                                    ];
                                    return (
                                        <TableHead
                                            key={id}
                                            role="columnheader"
                                            aria-sort={
                                                sorted ? (sorted === 'asc' ? 'ascending' : 'descending') : undefined
                                            }
                                            className={cn('py-1', meta?.headClassName)}
                                        >
                                            {meta?.order ? (
                                                <Button
                                                    variant="ghost"
                                                    onClick={() => column.toggleSorting()}
                                                    className={cn(
                                                        '-mx-3 gap-1.5 px-3 text-xs',
                                                        sorted && 'text-primary',
                                                    )}
                                                >
                                                    {title}
                                                    <Arrow
                                                        aria-hidden="true"
                                                        className={cn(
                                                            'size-3.5',
                                                            !sorted && 'text-foreground-muted/60',
                                                        )}
                                                    />
                                                </Button>
                                            ) : (
                                                title
                                            )}
                                        </TableHead>
                                    );
                                })}
                                <TableHead role="columnheader" className="w-0 py-1">
                                    <span className="sr-only">Actions</span>
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody role="rowgroup" className="block @3xl:table-row-group">
                            {table.getRowModel().rows.map((row) => (
                                <TableRow
                                    key={row.id}
                                    role="row"
                                    className={cn(
                                        'flex flex-wrap items-center gap-x-3 gap-y-1 py-3 pr-5 pl-2 transition-colors @3xl:table-row',
                                        row.getIsSelected() && 'bg-primary-wash',
                                    )}
                                >
                                    <TableCell
                                        role="cell"
                                        className="-mr-3 self-start p-0 first:pl-0 sm:first:pl-0 @3xl:py-2 @3xl:pr-0 @3xl:first:pl-4"
                                    >
                                        <Checkbox
                                            aria-label={`Select ${row.original.name}`}
                                            checked={row.getIsSelected()}
                                            onCheckedChange={() => row.toggleSelected()}
                                        />
                                    </TableCell>
                                    {row.getVisibleCells().map(({ id, column, getContext }, index) => {
                                        const { cell, header, meta } = column.columnDef;
                                        const content = (
                                            <>
                                                {!meta?.namesItself && (
                                                    <span className="sr-only @3xl:hidden">{String(header)}: </span>
                                                )}
                                                {flexRender(cell, getContext())}
                                            </>
                                        );
                                        const className = cn('p-0 @3xl:px-3 @3xl:py-3', meta?.className);
                                        return index ? (
                                            <TableCell key={id} role="cell" className={cn('order-2', className)}>
                                                {content}
                                            </TableCell>
                                        ) : (
                                            <TableHead
                                                key={id}
                                                scope="row"
                                                role="rowheader"
                                                // Takes what the checkbox and the menu leave of the first line. With
                                                // large text that is too little for a word, so it gets the next line.
                                                className={cn(
                                                    'order-1 min-w-0 grow basis-full',
                                                    '@2xs:order-none @2xs:basis-[calc(100%-2*var(--wd-control)-1.5rem)]',
                                                    className,
                                                    'pl-3 @2xs:pl-0 @3xl:pl-3',
                                                )}
                                            >
                                                {content}
                                            </TableHead>
                                        );
                                    })}
                                    <TableCell
                                        role="cell"
                                        className="-mr-3 ml-auto self-start p-0 last:pr-0 sm:last:pr-0 @3xl:py-2 @3xl:pl-0 @3xl:last:pr-4"
                                    >
                                        {rowMenu(row.original)}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </>
            )}
        </div>
    );
}
