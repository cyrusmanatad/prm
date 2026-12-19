import type { ReactNode } from 'react';
import { cn } from './cn';
import { Status } from './status';

/** The stitches of `Stage`, larger: none sewn yet, a thread that broke, and one that waits. */
const MARKS = {
    empty: (
        <>
            <path d="M4 14h18" className="stroke-progress" strokeWidth="4" />
            {[36, 52, 68, 84].map((x) => (
                <path key={x} d={`M${x} 14h0`} className="stroke-border-field" strokeWidth="4" />
            ))}
        </>
    ),
    error: <path d="M4 14h28M60 14h28M40 23l12-18" className="stroke-danger" strokeWidth="4" />,
    paused: (
        <>
            <path d="M4 14h26M62 14h26" className="stroke-progress" strokeWidth="4" />
            <path d="M41 5v18M51 5v18" className="stroke-warning" strokeWidth="4" />
        </>
    ),
};

/**
 * Stands in place of content that is not there: nothing yet, a failure to load, or an area that is paused. If content
 * remains on the page, use `Notice`. A failure is announced when it appears. If a button here brings the content, it
 * disappears with the state, so move the focus to the title of the content.
 */
export function PageState({
    kind,
    title,
    heading: Heading = 'h2',
    children,
    actions,
    className,
}: {
    kind: keyof typeof MARKS;
    title: string;
    /** The level that fits the page: `h1` if this is all there is. */
    heading?: 'h1' | 'h2' | 'h3' | 'h4';
    /** What it means and what to do next, in a sentence or two. */
    children?: ReactNode;
    /** Buttons or links, the main one first. */
    actions?: ReactNode;
    className?: string;
}) {
    return (
        <div className={cn('flex flex-col items-start gap-5 px-5 py-10 sm:px-6', className)}>
            <svg viewBox="0 0 92 28" width="92" height="28" aria-hidden="true" fill="none" strokeLinecap="round">
                {MARKS[kind]}
            </svg>
            <div role={kind === 'error' ? 'alert' : undefined} className="max-w-md">
                <Heading className="font-display text-lg font-bold wrap-anywhere">{title}</Heading>
                {children && <div className="mt-1.5 text-sm wrap-anywhere text-foreground-soft">{children}</div>}
            </div>
            {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
    );
}

/** The shape of one line of text that is still loading. Set its width to that of the text. */
export function Skeleton({ className }: { className?: string }) {
    return (
        // The outline keeps it visible in forced colours, which remove the background.
        <span
            aria-hidden="true"
            className={cn(
                'block h-3.5 max-w-full animate-breathe rounded-sm bg-sunken outline-1 -outline-offset-1 outline-transparent',
                className,
            )}
        />
    );
}

const WIDTHS = ['w-40', 'w-56', 'w-32', 'w-48'];

/** Rows that are still loading. `label` is announced, such as "Loading leads". */
export function LoadingRows({ label, rows = 4, className }: { label: string; rows?: number; className?: string }) {
    return (
        <div className={className}>
            <Status>{label}</Status>
            {Array.from({ length: rows }, (_, index) => (
                <div
                    key={index}
                    className="flex items-center justify-between gap-6 border-b border-border-subtle px-5 py-4 last:border-b-0 sm:px-6"
                >
                    <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                        <Skeleton className={WIDTHS[index % WIDTHS.length]} />
                        <Skeleton className="w-72" />
                    </div>
                    <Skeleton className="w-16 shrink-0" />
                </div>
            ))}
        </div>
    );
}
