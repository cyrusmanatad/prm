import { Slot } from '@radix-ui/react-slot';
import type { ComponentProps } from 'react';
import { cn } from './cn';

/**
 * A link in a text or on its own. With `asChild` it gives its look to the link of a router. One that stands alone needs
 * the height of a control: `inline-flex min-h-control items-center`. A link that is the main step of a view is a
 * `<Button asChild>`.
 */
export function TextLink({
    asChild,
    className,
    ...props
}: ComponentProps<'a'> & {
    /** Gives the look to the single child instead of rendering a link. */
    asChild?: boolean;
}) {
    const Link = asChild ? Slot : 'a';
    return (
        <Link
            className={cn(
                'rounded-sm font-semibold text-primary underline underline-offset-4 transition-colors hover:text-primary-hover',
                className,
            )}
            {...props}
        />
    );
}
