import type { ComponentProps } from 'react';
import { cn } from './cn';

/**
 * The look of a table and nothing more: sorting, selection and the layout on a phone belong to the app. Name it with a
 * `<caption>`, `aria-label` or `aria-labelledby`. For amounts use `text-right tabular-nums`.
 */
export function Table({ className, ...props }: ComponentProps<'table'>) {
    return <table className={cn('w-full border-collapse text-left text-sm', className)} {...props} />;
}

/** Around a table that may be wider than the screen. It can have the focus, so that the arrow keys scroll it. */
export function TableScroll({ className, ...props }: ComponentProps<'div'> & { 'aria-label': string }) {
    return (
        <div
            role="region"
            tabIndex={0}
            className={cn('overflow-x-auto overscroll-x-contain -outline-offset-2', className)}
            {...props}
        />
    );
}

export function TableHeader(props: ComponentProps<'thead'>) {
    return <thead {...props} />;
}

export function TableBody(props: ComponentProps<'tbody'>) {
    return <tbody {...props} />;
}

export function TableRow({ className, ...props }: ComponentProps<'tr'>) {
    return <tr className={cn('border-b border-border-subtle last:border-b-0', className)} {...props} />;
}

/** The title of a column, or of a row with `scope="row"`. */
export function TableHead({ className, scope = 'col', ...props }: ComponentProps<'th'>) {
    return (
        <th
            scope={scope}
            className={cn(
                'px-3 py-3 first:pl-5 last:pr-5 sm:first:pl-6 sm:last:pr-6',
                scope === 'col'
                    ? 'border-b border-border text-xs font-semibold whitespace-nowrap text-foreground-muted'
                    : 'font-semibold',
                className,
            )}
            {...props}
        />
    );
}

export function TableCell({ className, ...props }: ComponentProps<'td'>) {
    return <td className={cn('px-3 py-3 first:pl-5 last:pr-5 sm:first:pl-6 sm:last:pr-6', className)} {...props} />;
}
