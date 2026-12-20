import { flexRender, getCoreRowModel, useReactTable, type ColumnDef, type RowData } from '@tanstack/react-table';
import { Button } from '@weavdash/ui/button';
import { cn } from '@weavdash/ui/cn';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@weavdash/ui/table';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import type { ReactNode } from 'react';

declare module '@tanstack/react-table' {
    // The names of the parameters must match the original.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    interface ColumnMeta<TData extends RowData, TValue> {
        /** For the cells on a wide screen, and for their place when a row is stacked. */
        className?: string;
        /** The cell says the name of its column itself while the row is stacked. Otherwise only screen readers get it. */
        namesItself?: boolean;
        /** For the title of the column. */
        headClassName?: string;
    }
}

/** The order of one column, as the server makes it. */
export interface ColumnOrder {
    current: 'asc' | 'desc' | null;
    onToggle: () => void;
}

/**
 * The table of `src/components-page/data-table.tsx`, for lists that the server orders and pages. Below 48rem of its own
 * width each row is stacked. The first column is the name of the row.
 */
export function DataTable<T extends { id: string }>({
    label,
    columns,
    rows,
    orders = {},
    rowMenu,
}: {
    label: string;
    /** Keep it outside the component, so that it is the same object each time. */
    columns: ColumnDef<T, unknown>[];
    rows: T[];
    /** For the columns that the server can order by, by their `id`. */
    orders?: Record<string, ColumnOrder>;
    /** The menu at the end of a row. */
    rowMenu?: (row: T) => ReactNode;
}) {
    // It returns functions that change without the compiler noticing. This app does not use the React Compiler.
    // eslint-disable-next-line react-hooks/incompatible-library
    const table = useReactTable({
        data: rows,
        columns,
        getRowId: (row) => row.id,
        getCoreRowModel: getCoreRowModel(),
    });
    return (
        <div className="@container overflow-hidden rounded-lg border border-border bg-surface">
            {/* The roles are repeated, because a stacked row is no longer a table row for some browsers. */}
            <Table role="table" aria-label={label} className="block @3xl:table">
                <TableHeader role="rowgroup" className="hidden @3xl:table-header-group">
                    <TableRow role="row">
                        {table.getLeafHeaders().map(({ id, column, getContext }) => {
                            const { header, meta } = column.columnDef;
                            const title = flexRender(header, getContext());
                            const order = orders[id];
                            const Arrow = { asc: ArrowUp, desc: ArrowDown, none: ArrowUpDown }[
                                order?.current ?? 'none'
                            ];
                            return (
                                <TableHead
                                    key={id}
                                    role="columnheader"
                                    aria-sort={
                                        order?.current
                                            ? order.current === 'asc'
                                                ? 'ascending'
                                                : 'descending'
                                            : undefined
                                    }
                                    className={cn('h-11 py-1', meta?.headClassName)}
                                >
                                    {order ? (
                                        <Button
                                            variant="ghost"
                                            onClick={order.onToggle}
                                            className={cn(
                                                '-mx-3 gap-1.5 px-3 text-xs',
                                                order.current && 'text-primary',
                                            )}
                                        >
                                            {title}
                                            <Arrow
                                                aria-hidden="true"
                                                className={cn('size-3.5', !order.current && 'text-foreground-muted/60')}
                                            />
                                        </Button>
                                    ) : (
                                        title
                                    )}
                                </TableHead>
                            );
                        })}
                        {rowMenu && (
                            <TableHead role="columnheader" className="w-0 py-1">
                                <span className="sr-only">Actions</span>
                            </TableHead>
                        )}
                    </TableRow>
                </TableHeader>
                <TableBody role="rowgroup" className="block @3xl:table-row-group">
                    {table.getRowModel().rows.map((row) => (
                        <TableRow
                            key={row.id}
                            role="row"
                            data-lead={row.id}
                            className="relative flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 transition-colors hover:bg-background sm:px-6 @3xl:table-row"
                        >
                            {row.getVisibleCells().map(({ id, column, getContext }, index) => {
                                const { cell, header, meta } = column.columnDef;
                                const content = (
                                    <>
                                        {index > 0 && !meta?.namesItself && (
                                            <span className="sr-only @3xl:hidden">{String(header)}: </span>
                                        )}
                                        {flexRender(cell, getContext())}
                                    </>
                                );
                                const className = cn(
                                    'p-0 first:pl-0 last:pr-0 sm:first:pl-0 sm:last:pr-0 @3xl:px-3 @3xl:py-3 @3xl:first:pl-6 @3xl:last:pr-6',
                                    meta?.className,
                                );
                                return index ? (
                                    <TableCell key={id} role="cell" className={cn('order-2', className)}>
                                        {content}
                                    </TableCell>
                                ) : (
                                    <TableHead
                                        key={id}
                                        scope="row"
                                        role="rowheader"
                                        // Takes what the menu leaves of the first line. With large text that is too little for a
                                        // word, so it gets a line of its own.
                                        className={cn(
                                            'order-1 min-w-0 grow basis-full @2xs:order-none',
                                            rowMenu && '@2xs:basis-[calc(100%-var(--wd-control)-1rem)]',
                                            className,
                                        )}
                                    >
                                        {content}
                                    </TableHead>
                                );
                            })}
                            {rowMenu && (
                                <TableCell
                                    role="cell"
                                    className="relative -mr-3 ml-auto self-start p-0 last:pr-0 sm:last:pr-0 @3xl:py-2 @3xl:pl-0 @3xl:last:pr-4"
                                >
                                    {rowMenu(row.original)}
                                </TableCell>
                            )}
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    );
}
