import { cn } from '@weavdash/ui/cn';
import { ChevronRight } from 'lucide-react';
import { useId, useState, type ComponentProps } from 'react';
import type { LinkComponent, ShellData, ShellItem } from './types';

/** `page` for the destination itself, `true` for a page inside it. A destination with parts leaves it to them. */
export function currentState({ current, currentPart, page }: ShellData, id: string, part?: string) {
    if (current !== id || currentPart !== part) return undefined;
    return page.parent ? 'true' : 'page';
}

/**
 * A destination with the lists under it. In the wide sidebar and the sheet its row folds them open or closed: open
 * while one of them is shown, closed elsewhere, until the person chooses. Where only icons fit, they appear under the
 * destination that is open.
 */
export function NavItem({
    item,
    data,
    Link,
    stacked,
    className,
    onClick,
}: {
    item: ShellItem;
    data: ShellData;
    Link: LinkComponent;
    stacked?: boolean;
    className?: string;
    onClick?: () => void;
}) {
    const inside = data.current === item.id;
    // A choice holds until the person enters or leaves the destination.
    const [choice, setChoice] = useState<boolean>();
    const [was, setWas] = useState(inside);
    if (was !== inside) {
        setWas(inside);
        setChoice(undefined);
    }
    const listId = useId();
    if (!item.parts)
        return (
            <NavLink
                item={item}
                Link={Link}
                stacked={stacked}
                className={className}
                onClick={onClick}
                aria-current={currentState(data, item.id)}
            />
        );
    const open = stacked ? inside : (choice ?? inside);
    const Icon = item.icon;
    const parts = (
        <ul
            id={listId}
            aria-label={item.label}
            className={cn(
                'flex flex-col gap-0.5',
                // The lists hang from a thread under the icon.
                stacked ? 'mt-0.5' : 'my-0.5 ml-5 border-l border-border pl-2',
            )}
        >
            {item.parts.map((part) => (
                <li key={part.id}>
                    <Link
                        href={part.href}
                        onClick={onClick}
                        aria-current={currentState(data, item.id, part.id)}
                        className={cn(
                            'group relative flex min-h-control items-center rounded-md font-medium text-foreground-soft transition-colors hover:bg-primary-wash hover:text-primary aria-[current]:bg-primary-soft aria-[current]:font-semibold aria-[current]:text-primary',
                            stacked ? 'justify-center px-1 text-center text-xs wrap-anywhere' : 'gap-3 px-3 text-sm',
                            className,
                        )}
                    >
                        {part.label}
                        {!stacked && (
                            <span
                                aria-hidden="true"
                                className="ml-auto hidden h-3.5 w-0.75 rotate-[23deg] rounded-full bg-primary group-aria-[current]:block forced-colors:bg-[Highlight]"
                            />
                        )}
                    </Link>
                </li>
            ))}
        </ul>
    );
    // Where only icons fit, the destination stays a link and its lists follow it.
    if (stacked)
        return (
            <>
                <NavLink
                    item={item}
                    Link={Link}
                    stacked
                    onClick={onClick}
                    data-inside={inside || undefined}
                    className={cn('data-inside:text-primary', className)}
                />
                {open && parts}
            </>
        );
    // The whole row folds the lists open or closed; it leads nowhere itself.
    return (
        <>
            <button
                type="button"
                aria-expanded={open}
                aria-controls={listId}
                data-inside={inside || undefined}
                onClick={() => setChoice(!open)}
                className={cn(
                    'flex min-h-control w-full items-center gap-3 rounded-md px-3 text-left text-sm font-medium text-foreground-soft transition-colors hover:bg-primary-wash hover:text-primary data-inside:text-primary',
                    className,
                )}
            >
                <Icon aria-hidden="true" className="size-4.5" />
                {item.label}
                <ChevronRight
                    aria-hidden="true"
                    className={cn(
                        'ml-auto size-4 text-foreground-muted transition-transform motion-reduce:transition-none',
                        open && 'rotate-90',
                    )}
                />
            </button>
            {open && parts}
        </>
    );
}

/** A destination with its name beside the icon. The current one carries a stitch, as sewn in the logo. */
export function NavLink({
    item: { href, icon: Icon, label },
    Link,
    stacked,
    className,
    ...props
}: Omit<ComponentProps<'a'>, 'href'> & {
    item: ShellItem;
    Link: LinkComponent;
    /** The name in small letters under the icon, for a narrow bar. */ stacked?: boolean;
}) {
    return (
        <Link
            href={href}
            className={cn(
                'group relative flex min-h-control items-center rounded-md font-medium text-foreground-soft transition-colors hover:text-primary aria-[current]:text-primary',
                stacked
                    ? 'flex-col justify-center gap-1 py-1 text-center text-xs wrap-anywhere aria-[current]:font-bold'
                    : 'gap-3 px-3 text-sm hover:bg-primary-wash aria-[current]:bg-primary-soft aria-[current]:font-semibold',
                className,
            )}
            {...props}
        >
            <span
                className={cn(
                    stacked &&
                        'grid h-8 w-14 place-items-center rounded-md transition-colors group-hover:bg-primary-wash group-aria-[current]:bg-primary-soft',
                )}
            >
                <Icon aria-hidden="true" className={stacked ? 'size-5' : 'size-4.5'} />
            </span>
            {label}
            <span
                aria-hidden="true"
                // Forced colours remove the other backgrounds, so this mark is what is left there.
                className={cn(
                    'hidden w-0.75 rounded-full bg-primary group-aria-[current]:block forced-colors:bg-[Highlight]',
                    stacked
                        ? 'absolute top-2 left-1 h-6 group-aria-[current]:hidden forced-colors:group-aria-[current]:block'
                        : 'ml-auto h-3.5 rotate-[23deg]',
                )}
            />
        </Link>
    );
}
