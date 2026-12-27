import { Button } from '@weavdash/ui/button';
import { Notice } from '@weavdash/ui/notice';
import { Status } from '@weavdash/ui/status';
import { useEffect, useRef, useState } from 'react';
import { failureText } from './model';
import type { Arrival } from './use-lead-list';

/** The way to the next page. When it arrives, the focus goes to its first lead, unless the person has moved on. */
export function More({
    hasMore,
    shown,
    total,
    pending,
    failure,
    noun,
    onShow,
}: {
    hasMore: boolean;
    shown: number;
    total: number;
    pending: boolean;
    failure: unknown;
    /** What the list has, such as "leads". */
    noun: string;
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
              allShown && [...document.querySelectorAll<HTMLElement>('[data-row] a')].at(-1);
        if (!target) return;
        handled.current = arrival;
        const { activeElement } = document;
        if (activeElement === document.body || box.current?.contains(activeElement)) target.focus();
    });
    return (
        <div ref={box} className="mt-3 flex flex-col gap-3">
            <Status>{allShown ? `All ${noun} are shown.` : ''}</Status>
            {failure !== null && (
                <Notice kind="error" title={`More ${noun} did not load`}>
                    <p>{failureText(failure)}</p>
                </Notice>
            )}
            {hasMore && (
                <div className="flex flex-wrap items-center gap-x-3 text-sm text-foreground-muted">
                    <Button variant="secondary" pending={pending} onClick={() => void onShow().then(setArrival)}>
                        {failure === null ? 'Show more' : 'Try again'}
                    </Button>
                    <span className="tabular-nums">
                        {shown.toLocaleString('en')} of {total.toLocaleString('en')}
                    </span>
                </div>
            )}
        </div>
    );
}
