import { Button } from '@weavdash/ui/button';
import { cn } from '@weavdash/ui/cn';
import { Lock, RotateCw } from 'lucide-react';
import { AppLink } from '../../app/app-link';
import type { HomeModel } from './model';
import { Loop, ThreadLine } from './thread';

const Bar = ({ className }: { className: string }) => <div className={cn('rounded-sm bg-sunken', className)} />;

/** Holds the places of the header and the rows, so that nothing jumps when they arrive. */
export function LoadingHome() {
    return (
        <div aria-busy="true">
            <h1 className="sr-only">Home</h1>
            <p role="status" className="sr-only">
                Loading Home
            </p>
            <div aria-hidden="true" className="flex flex-col gap-8">
                <div className="flex flex-col gap-3">
                    <Bar className="h-4 w-40" />
                    <Bar className="h-10 w-full max-w-md" />
                    <Bar className="h-4 w-64" />
                </div>
                <div className="rounded-lg border border-border bg-surface">
                    {[0, 1, 2, 3, 4].map((row) => (
                        <div
                            key={row}
                            className="flex items-center gap-5 border-t border-border-subtle px-6 py-5 first:border-t-0"
                        >
                            <Bar className="size-6 rounded-full" />
                            <div className="flex flex-1 flex-col gap-2">
                                <Bar className="h-4 w-1/3" />
                                <Bar className="h-3 w-1/2" />
                            </div>
                            <Bar className="hidden h-9 w-28 sm:block" />
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}

export function FailedHome({ onRetry }: { onRetry: () => void }) {
    return (
        <div className="flex max-w-lg flex-col items-start gap-4 py-10">
            <h1 tabIndex={-1} className="outline-none">
                Home did not load
            </h1>
            <p role="alert" className="text-foreground-soft">
                WeavDash did not answer. Your records are safe, and the other pages may still work.
            </p>
            <Button onClick={onRetry}>
                <RotateCw aria-hidden="true" />
                Try again
            </Button>
        </div>
    );
}

/** Says once, at the top, why nothing can be changed. */
export function ReadOnlyNote({ title, text }: { title: string; text: string }) {
    return (
        <div role="note" className="mb-8 flex gap-3 rounded-md bg-warning-soft px-4 py-3 text-sm text-warning">
            <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <p>
                <strong className="font-semibold">{title}</strong> {text}
            </p>
        </div>
    );
}

/** A workspace without records: what to do, in order, on a thread that is not sewn yet. */
export function FirstSteps({ first }: { first: NonNullable<HomeModel['first']> }) {
    return (
        <ol className="relative max-w-2xl rounded-lg border border-border bg-surface">
            <ThreadLine className="top-0 left-9 h-14" />
            <span
                aria-hidden="true"
                className="absolute top-16 bottom-8 left-9.5 border-l-3 border-dotted border-border-control"
            />
            {first.steps.map(({ title, text, link }, index) => (
                <li
                    key={title}
                    className={cn(
                        'relative grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-5 px-6 py-5',
                        index > 0 && 'border-t border-border',
                    )}
                >
                    {index === 0 ? (
                        <Loop />
                    ) : (
                        <span className="relative grid size-7 place-items-center rounded-full border border-border-control bg-surface text-xs font-semibold text-foreground-muted">
                            {index + 1}
                        </span>
                    )}
                    <div className="flex flex-col items-start gap-1">
                        <h2 className="font-sans text-base">{title}</h2>
                        <p className="text-sm text-foreground-soft">{text}</p>
                        {link && (
                            <Button asChild variant={index ? 'secondary' : 'primary'} className="mt-2">
                                <AppLink href={link.href}>{link.text}</AppLink>
                            </Button>
                        )}
                    </div>
                </li>
            ))}
        </ol>
    );
}
