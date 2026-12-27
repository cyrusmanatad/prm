import { Button } from '@weavdash/ui/button';
import { Notice } from '@weavdash/ui/notice';
import { useEffect, useRef, useState } from 'react';
import { failureText } from './model';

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
    /** Resolves with the ID of the first new row. */
    onShow: () => Promise<string | null>;
}) {
    const box = useRef<HTMLDivElement>(null);
    const [target, setTarget] = useState<string | null>(null);
    const reached = useRef<string | null>(null);
    // The row can be drawn before or after its ID is known here, so each drawing looks for it.
    useEffect(() => {
        if (target === null || reached.current === target) return;
        const link = document.querySelector<HTMLElement>(`[data-row="${target}"] a`);
        if (!link) return;
        reached.current = target;
        const { activeElement } = document;
        if (activeElement === document.body || box.current?.contains(activeElement)) link.focus();
    });
    return (
        <div ref={box} className="mt-3 flex flex-col gap-3 empty:hidden">
            {failure !== null && (
                <Notice kind="error" title={`More ${noun} did not load`}>
                    <p>{failureText(failure)}</p>
                </Notice>
            )}
            {hasMore && (
                <div className="flex flex-wrap items-center gap-x-3 text-sm text-foreground-muted">
                    <Button
                        variant="secondary"
                        pending={pending}
                        onClick={() => void onShow().then((id) => id !== null && setTarget(id))}
                    >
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
