import { cn } from '@weavdash/ui/cn';
import { Skeleton } from '@weavdash/ui/page-state';
import { Stage, type StageValue } from '@weavdash/ui/stage';
import type { ReactNode, Ref } from 'react';
import { money, type Money } from '../../../lib/format';
import { stageName } from '../lib/stage-name';
import { COLUMNS } from './use-columns';

/** All columns beside each other. No column is ever cut off: with less room there is one stage at a time. */
export const Row = ({ label, children }: { label: string; children: ReactNode }) => (
    <div role="group" aria-label={label} className="grid grid-cols-5 items-stretch gap-2 xl:gap-3">
        {children}
    </div>
);

/** One stage with its numbers. They are null until Laravel has said them. */
export function Column({
    ref,
    stage,
    count,
    totals,
    isTarget,
    children,
}: {
    ref?: Ref<HTMLElement>;
    stage: StageValue;
    count: number | null;
    totals: Money[];
    /** A card is held over it. */
    isTarget?: boolean;
    children: ReactNode;
}) {
    const worth = totals.filter(({ amount_minor }) => amount_minor !== '0').map(money);
    return (
        <section
            ref={ref}
            aria-label={count === null ? stageName(stage) : `${stageName(stage)}, ${count.toLocaleString('en')}`}
            className={cn(
                // Forced colours remove the background and show the outline instead.
                'flex min-h-72 min-w-0 flex-col rounded-lg bg-sunken/70 p-2 outline-2 outline-offset-0 outline-transparent transition-colors',
                isTarget && 'bg-primary-soft outline-primary outline-dashed forced-colors:outline-[Highlight]',
            )}
        >
            <header className="px-1.5 pt-1 pb-2.5">
                {/* All of it fits. Only on a screen that just became narrow is it cut, until the page is measured. */}
                <h2 className="flex flex-wrap items-center justify-between gap-x-2 overflow-x-clip font-sans">
                    <Stage stage={stage} className="font-semibold" />
                    <span className="text-sm tabular-nums">{count?.toLocaleString('en')}</span>
                </h2>
                {/* One line for each currency, and one line at least, so that the cards start at the same height. */}
                <p className="mt-1 min-h-4 text-xs wrap-anywhere text-foreground-muted tabular-nums">
                    {worth.join(' · ') || (count ? 'No value yet' : '')}
                </p>
            </header>
            {children}
        </section>
    );
}

export const LoadingCards = () => (
    <div className="flex flex-col gap-2">
        {['w-24', 'w-32', 'w-20'].map((width) => (
            <div key={width} className="rounded-md border border-border bg-surface p-3">
                <Skeleton className={width} />
                <Skeleton className="mt-2.5 mb-3 w-16" />
            </div>
        ))}
    </div>
);

/** While the part that moves cards is on its way. */
export const WaitingBoard = ({ label }: { label: string }) => (
    <Row label={label}>
        {COLUMNS.map((stage) => (
            <Column key={stage} stage={stage} count={null} totals={[]}>
                <LoadingCards />
            </Column>
        ))}
    </Row>
);
