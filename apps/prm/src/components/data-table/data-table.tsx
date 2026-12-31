import { flexRender, getCoreRowModel, useReactTable, type ColumnDef, type RowData } from '@tanstack/react-table';
import { Button } from '@weavdash/ui/button';
import { cn } from '@weavdash/ui/cn';
import { Skeleton } from '@weavdash/ui/page-state';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@weavdash/ui/table';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { useLate } from './use-late';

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

export type Column<Row> = ColumnDef<Row, unknown>;

/** The order of one column, as the server makes it. */
export interface ColumnOrder {
    current: 'asc' | 'desc' | null;
    onToggle: () => void;
}

const ARROWS = { asc: ArrowUp, desc: ArrowDown };
const LOADING_ROWS = 6;
const MENU = '-mr-3 ml-auto self-start p-0 last:pr-0 sm:last:pr-0 @3xl:py-2 @3xl:pl-0 @3xl:last:pr-4';

/**
 * A list that the server filters, orders and pages. Below 48rem of its own width each row is stacked. The first column
 * is the name of the row. This is the only file that imports TanStack Table.
 */
export function DataTable<Row extends { id: string }>({
    label,
    columns,
    rows,
    orders = {},
    loading = false,
    rowMenu,
}: {
    label: string;
    /** Keep it outside the component, so that it is the same object each time. */
    columns: Column<Row>[];
    rows: Row[];
    /** For the columns that the server can order by, by their `id`. */
    orders?: Record<string, ColumnOrder>;
    /** Other rows are on their way. The given ones fade at once and soon make room, but the head keeps the focus. */
    loading?: boolean;
    /** The menu at the end of a row. */
    rowMenu?: (row: Row) => ReactNode;
}) {
    // It returns functions that change without the compiler noticing. This app does not use the React Compiler.
    // eslint-disable-next-line react-hooks/incompatible-library
    const table = useReactTable({
        data: rows,
        columns,
        getRowId: (row) => row.id,
        getCoreRowModel: getCoreRowModel(),
    });
    const showsSkeleton = useLate(loading);
    return (
        <div className="@container overflow-hidden rounded-lg border border-border bg-surface">
            {/* The roles are repeated, because a stacked row is no longer a table row for some browsers. */}
            <Table role="table" aria-label={label} aria-busy={loading} className="block @3xl:table">
                <TableHeader role="rowgroup" className="hidden @3xl:table-header-group">
                    <TableRow role="row">
                        {table.getLeafHeaders().map(({ id, column, getContext }) => (
                            <HeadCell key={id} order={orders[id]} className={column.columnDef.meta?.headClassName}>
                                {flexRender(column.columnDef.header, getContext())}
                            </HeadCell>
                        ))}
                        {rowMenu && (
                            <TableHead role="columnheader" className="w-0 py-1">
                                <span className="sr-only">Actions</span>
                            </TableHead>
                        )}
                    </TableRow>
                </TableHeader>
                <TableBody
                    role="rowgroup"
                    inert={loading}
                    className={cn(
                        // The browser must not scroll after a row that changes its place.
                        'block [overflow-anchor:none] @3xl:table-row-group',
                        // They fade, but come back at once: new rows are there to be read.
                        loading && !showsSkeleton && 'opacity-60 transition-opacity',
                    )}
                >
                    {showsSkeleton
                        ? Array.from({ length: LOADING_ROWS }, (_, index) => (
                              <TableRow key={index} role="row" className="block @3xl:table-row">
                                  {columns.map(({ meta }, place) =>
                                      place ? (
                                          <TableCell
                                              key={place}
                                              role="cell"
                                              className={cn(meta?.className, 'hidden @3xl:table-cell')}
                                          >
                                              <Skeleton className="inline-block w-16" />
                                          </TableCell>
                                      ) : (
                                          <TableCell key={place} role="cell" className="block @3xl:table-cell">
                                              <Skeleton className={index % 2 ? 'w-56' : 'w-40'} />
                                              <Skeleton className="mt-2.5 w-32" />
                                          </TableCell>
                                      ),
                                  )}
                                  {rowMenu && (
                                      <TableCell role="cell" className={cn(MENU, 'hidden @3xl:table-cell')}>
                                          <span className="block size-control" />
                                      </TableCell>
                                  )}
                              </TableRow>
                          ))
                        : table.getRowModel().rows.map((row) => (
                              <TableRow
                                  key={row.id}
                                  role="row"
                                  data-row={row.id}
                                  className="relative flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 transition-colors hover:bg-background sm:px-6 @3xl:table-row"
                              >
                                  {row.getVisibleCells().map(({ id, column, getContext }, index) => {
                                      const { cell, header, meta } = column.columnDef;
                                      const className = cn(
                                          'p-0 first:pl-0 last:pr-0 sm:first:pl-0 sm:last:pr-0 @3xl:px-3 @3xl:py-3 @3xl:first:pl-6 @3xl:last:pr-6',
                                          meta?.className,
                                      );
                                      return index ? (
                                          <TableCell key={id} role="cell" className={cn('order-2', className)}>
                                              {!meta?.namesItself && (
                                                  <span className="sr-only @3xl:hidden">{String(header)}: </span>
                                              )}
                                              {flexRender(cell, getContext())}
                                          </TableCell>
                                      ) : (
                                          <TableHead
                                              key={id}
                                              scope="row"
                                              role="rowheader"
                                              // Takes what the menu leaves of the first line. With large text that is too
                                              // little for a word, so it gets a line of its own.
                                              className={cn(
                                                  'order-1 min-w-0 grow basis-full @2xs:order-none',
                                                  rowMenu && '@2xs:basis-[calc(100%-var(--wd-control)-1rem)]',
                                                  className,
                                              )}
                                          >
                                              {flexRender(cell, getContext())}
                                          </TableHead>
                                      );
                                  })}
                                  {rowMenu && (
                                      <TableCell role="cell" className={MENU}>
                                          {/* Above the link that covers the row. */}
                                          <div className="relative">{rowMenu(row.original)}</div>
                                      </TableCell>
                                  )}
                              </TableRow>
                          ))}
                </TableBody>
            </Table>
        </div>
    );
}

function HeadCell({
    order,
    className,
    children,
}: {
    order: ColumnOrder | undefined;
    className: string | undefined;
    children: ReactNode;
}) {
    const current = order?.current ?? null;
    const Arrow = current ? ARROWS[current] : ArrowUpDown;
    return (
        <TableHead
            role="columnheader"
            aria-sort={current ? (current === 'asc' ? 'ascending' : 'descending') : undefined}
            className={cn('h-11 py-1', className)}
        >
            {order ? (
                <Button
                    variant="ghost"
                    onClick={order.onToggle}
                    className={cn('-mx-3 gap-1.5 px-3 text-xs', current && 'text-primary')}
                >
                    {children}
                    <Arrow aria-hidden="true" className={cn('size-3.5', !current && 'text-foreground-muted/60')} />
                </Button>
            ) : (
                children
            )}
        </TableHead>
    );
}
