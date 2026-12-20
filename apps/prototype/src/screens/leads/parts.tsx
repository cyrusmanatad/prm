import { Button } from '@weavdash/ui/button';
import { useRef } from 'react';
import { afterDraw } from '../../app/save';
import { dueText } from '../shared/format';
import { PAGE_SIZE } from './types';

/** The next part of a list, as the server sends it. The focus goes to the first new row. */
export function More({
    total,
    shown,
    onShow,
    name,
    step = PAGE_SIZE,
}: {
    total: number;
    shown: number;
    onShow: (count: number) => void;
    /** What the rows belong to, if there are several lists. */
    name?: string;
    /** How many rows one answer of the server has. */
    step?: number;
}) {
    const button = useRef<HTMLDivElement>(null);
    if (total <= shown) return null;
    const next = Math.min(step, total - shown);
    return (
        <div ref={button} className="mt-3 flex flex-wrap items-center gap-x-3 text-sm text-foreground-muted">
            <Button
                variant="secondary"
                onClick={() => {
                    const list = button.current?.parentElement;
                    onShow(shown + step);
                    afterDraw(() =>
                        list?.querySelectorAll<HTMLElement>('[data-lead]')[shown]?.querySelector('a')?.focus(),
                    );
                }}
            >
                Show {next} more
                {name && <span className="sr-only"> in {name}</span>}
            </Button>
            <span className="tabular-nums">
                {shown} of {total}
            </span>
        </div>
    );
}

/** The next action of a lead in words. Late is said, not only coloured. */
export function NextAction({
    due,
    now,
    plain,
}: {
    due: string | null;
    now: Date;
    /** Its name stands beside it already. */
    plain?: boolean;
}) {
    if (!due) return null;
    const at = new Date(due);
    return (
        <span className={at < now ? 'font-semibold text-danger' : 'text-foreground-soft'}>
            {!plain && <span className="sr-only">Next action: </span>}
            {/* Here the words stand alone, without the heading that they have on Home. */}
            {dueText(at, now).replace(/^Since/, 'Due since')}
        </span>
    );
}

/** A secondary button that stays pressed. Forced colours remove its background, so it is underlined there. */
export const PRESSED =
    'aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary forced-colors:aria-pressed:underline';

/** A record link that covers its row. */
export const ROW_LINK =
    'rounded-sm font-semibold wrap-anywhere underline-offset-4 after:absolute after:inset-0 hover:text-primary hover:underline';
