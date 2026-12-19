import { cn } from '@weavdash/ui/cn';
import type { ComponentProps } from 'react';
import type { LinkComponent, ShellData, ShellItem } from './types';

/** `page` for the destination itself, `true` for a page inside it. */
export function currentState({ current, page }: ShellData, id: string) {
    if (current !== id) return undefined;
    return page.parent ? 'true' : 'page';
}

/** A destination with its name beside the icon. The current one carries a stitch, as sewn in the logo. */
export function NavLink({
    item: { href, icon: Icon, label },
    Link,
    iconOnly,
    className,
    ...props
}: Omit<ComponentProps<'a'>, 'href'> & { item: ShellItem; Link: LinkComponent; iconOnly?: boolean }) {
    return (
        <Link
            href={href}
            className={cn(
                'group relative flex min-h-control items-center gap-3 rounded-md px-3 text-sm font-medium text-foreground-soft transition-colors',
                'hover:bg-primary-wash hover:text-primary aria-[current]:bg-primary-soft aria-[current]:font-semibold aria-[current]:text-primary',
                iconOnly && 'w-control justify-center px-0',
                className,
            )}
            {...props}
        >
            <Icon aria-hidden="true" className="size-4.5 shrink-0" />
            <span className={cn(iconOnly && 'sr-only')}>{label}</span>
            <span
                aria-hidden="true"
                className={cn(
                    'ml-auto hidden h-3.5 w-0.75 rotate-[23deg] rounded-full bg-primary group-aria-[current]:block',
                    iconOnly && 'group-aria-[current]:hidden',
                )}
            />
        </Link>
    );
}
