import { cn } from '@weavdash/ui/cn';
import { TextLink as Look } from '@weavdash/ui/link';
import type { ComponentProps } from 'react';
import { AppLink } from '../../app/app-link';

/** A link that stands alone, with the height of a control. */
export function TextLink({ className, ...props }: ComponentProps<typeof AppLink>) {
    return (
        <Look asChild className={cn('inline-flex min-h-control items-center text-sm', className)}>
            <AppLink {...props} />
        </Look>
    );
}
