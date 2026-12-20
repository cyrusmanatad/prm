import { cn } from '@weavdash/ui/cn';
import { useId, type ReactNode } from 'react';

/** A part of a record on a surface of its own, with a heading. */
export function Panel({
    title,
    aside,
    className,
    children,
}: {
    title: string;
    /** Stands at the end of the heading. */
    aside?: ReactNode;
    className?: string;
    children: ReactNode;
}) {
    const id = useId();
    return (
        <section aria-labelledby={id} className={cn('rounded-lg border border-border bg-surface', className)}>
            <div className="flex min-h-control flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 pt-4 sm:px-6">
                <h2 id={id} tabIndex={-1} className="rounded-sm">
                    {title}
                </h2>
                {aside}
            </div>
            <div className="px-5 pt-2 pb-5 sm:px-6 sm:pb-6">{children}</div>
        </section>
    );
}

/** A remark of the prototype, not of the product. */
export function PrototypeNote({ title, children }: { title?: string; children: ReactNode }) {
    return (
        <aside
            aria-label={title ?? 'About this prototype'}
            className="border-t-4 border-dotted border-border-control pt-4 text-sm text-foreground-soft"
        >
            <p className="font-semibold text-foreground">{title ?? 'About this prototype'}</p>
            {children}
        </aside>
    );
}

/** Names and values. An empty value says so. */
export function Facts({ rows }: { rows: { label: string; value: ReactNode; note?: ReactNode }[] }) {
    return (
        <dl className="flex flex-col">
            {rows.map(({ label, value, note }) => (
                <div
                    key={label}
                    className="grid gap-x-6 gap-y-0.5 border-t border-border-subtle py-3 first:border-t-0 sm:grid-cols-[9rem_minmax(0,1fr)]"
                >
                    <dt className="text-sm text-foreground-muted">
                        {label}
                        {note && <span className="mt-1 block">{note}</span>}
                    </dt>
                    <dd className="min-w-0 wrap-anywhere whitespace-pre-line">
                        {value || <span className="text-foreground-muted">Not given</span>}
                    </dd>
                </div>
            ))}
        </dl>
    );
}
