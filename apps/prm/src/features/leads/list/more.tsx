import { Button } from '@weavdash/ui/button';
import { cn } from '@weavdash/ui/cn';
import { Notice } from '@weavdash/ui/notice';
import { Status } from '@weavdash/ui/status';
import { useEffect, useRef, useState } from 'react';
import { failureText } from './model';
import type { Arrival } from './use-lead-list';

/** App\Services\Pipeline: the rows of one page. */
const PAGE = 25;

/** The way to the next page. When it arrives, the focus goes to its first lead, unless the person has moved on. */
export function More({
    hasMore,
    shown,
    total,
    pending,
    failure,
    noun,
    place,
    onShow,
}: {
    hasMore: boolean;
    shown: number;
    total: number;
    pending: boolean;
    failure: unknown;
    /** What the list has, such as "leads". */
    noun: string;
    /** The column that it belongs to, if there are several lists. */
    place?: string;
    onShow: () => Promise<Arrival | null>;
}) {
    const box = useRef<HTMLDivElement>(null);
    const [arrival, setArrival] = useState<Arrival | null>(null);
    const handled = useRef<Arrival | null>(null);
    const allShown = arrival?.isEnd === true && arrival.firstNew === null && !hasMore;
    // The rows can be drawn before or after the arrival is known here, so each drawing looks for them.
    useEffect(() => {
        if (!arrival || handled.current === arrival) return;
        const target = arrival.firstNew
            ? document.querySelector<HTMLElement>(`[data-row="${arrival.firstNew}"] a`)
            : // The button is gone, so the focus stays near it: on the last lead.
              allShown && [...(box.current?.parentElement?.querySelectorAll<HTMLElement>('[data-row] a') ?? [])].at(-1);
        if (!target) return;
        handled.current = arrival;
        const { activeElement } = document;
        if (activeElement === document.body || box.current?.contains(activeElement)) target.focus();
    });
    return (
        <div ref={box} className={cn('flex flex-col gap-3', (hasMore || failure !== null) && 'mt-3')}>
            <Status>{allShown ? `All ${noun} are shown.` : ''}</Status>
            {failure !== null && (
                <Notice kind="error" title={`More ${noun} did not load`}>
                    <p>{failureText(failure)}</p>
                </Notice>
            )}
            {hasMore && (
                <div className="flex flex-wrap items-center gap-x-3 text-sm text-foreground-muted">
                    <Button variant="secondary" pending={pending} onClick={() => void onShow().then(setArrival)}>
                        {failure !== null
                            ? 'Try again'
                            : place
                              ? `Show ${Math.min(PAGE, total - shown)} more`
                              : 'Show more'}
                        {place && <span className="sr-only"> in {place}</span>}
                    </Button>
                    <span className="tabular-nums">
                        {shown.toLocaleString('en')} of {total.toLocaleString('en')}
                    </span>
                </div>
            )}
        </div>
    );
}
