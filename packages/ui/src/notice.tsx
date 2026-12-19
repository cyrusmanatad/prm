import { cva } from 'class-variance-authority';
import { CircleAlert, CircleCheck, Eye, Pause, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from './cn';

const KINDS = {
    /** Something the person did was refused or failed. */
    error: { Icon: CircleAlert, urgent: true },
    /** Something worked and can be followed by a step, such as Undo. Announce it with `Status`. */
    done: { Icon: CircleCheck, urgent: false },
    /** Someone else changed the record first. Keep what was typed, and offer to look at the latest version. */
    conflict: { Icon: RefreshCw, urgent: true },
    /** The plan or the workspace is paused: what is there can be read. */
    paused: { Icon: Pause, urgent: false },
    /** The role may look but not change. Say who can. */
    'read-only': { Icon: Eye, urgent: false },
};

const noticeVariants = cva(
    'flex flex-wrap items-center gap-x-4 gap-y-3 rounded-md border px-4 py-3 text-sm wrap-anywhere text-foreground-soft',
    {
        variants: {
            kind: {
                error: 'border-danger-border/30 bg-danger-soft [&_svg]:text-danger',
                done: 'border-success/30 bg-success-soft [&_svg]:text-success',
                conflict: 'border-warning/30 bg-warning-soft [&_svg]:text-warning',
                paused: 'border-warning/30 bg-warning-soft [&_svg]:text-warning',
                'read-only': 'border-border-control bg-surface [&_svg]:text-foreground-muted',
            },
        },
    },
);

/**
 * Stands above content that stays on the page, and says what is different about it. An error or a conflict is announced
 * when it appears. If there is no content to show, use `PageState`.
 */
export function Notice({
    kind,
    title,
    children,
    actions,
    className,
}: {
    kind: keyof typeof KINDS;
    title: string;
    children?: ReactNode;
    /** Buttons or links. */
    actions?: ReactNode;
    className?: string;
}) {
    const { Icon, urgent } = KINDS[kind];
    return (
        <div className={cn(noticeVariants({ kind }), className)}>
            <div role={urgent ? 'alert' : undefined} className="flex min-w-0 flex-1 basis-44 gap-3">
                <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                <div className="min-w-0">
                    <p className="font-semibold text-foreground">{title}</p>
                    {children}
                </div>
            </div>
            {actions && <div className="flex flex-wrap gap-2 pl-7">{actions}</div>}
        </div>
    );
}
