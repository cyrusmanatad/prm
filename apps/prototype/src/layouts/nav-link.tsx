import { cn } from '@weavdash/ui/cn';
import { ChevronDown } from 'lucide-react';
import { useId, useState, type ComponentProps } from 'react';
import type { LinkComponent, ShellData, ShellItem } from './types';

/** `page` for the destination itself, `true` for a page inside it. A destination with parts leaves it to them. */
export function currentState({ current, currentPart, page }: ShellData, id: string, part?: string) {
    if (current !== id || currentPart !== part) return undefined;
    return page.parent ? 'true' : 'page';
}

/**
 * A destination with the lists under it. In the wide sidebar and the sheet a button folds them open or closed: open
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
    const toggle = `${open ? 'Hide' : 'Show'} the lists of ${item.label}`;
    return (
        <>
            <div className="relative">
                <NavLink
                    item={item}
                    Link={Link}
                    stacked={stacked}
                    onClick={onClick}
                    data-inside={inside || undefined}
                    className={cn('data-inside:text-primary', !stacked && 'pr-12', className)}
                />
                {!stacked && (
                    <button
                        type="button"
                        aria-label={toggle}
                        title={toggle}
                        aria-expanded={open}
                        aria-controls={listId}
                        onClick={() => setChoice(!open)}
                        className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-md text-foreground-muted transition-colors hover:bg-primary-wash hover:text-primary"
                    >
                        <ChevronDown
                            aria-hidden="true"
                            className={cn(
                                'size-4 transition-transform motion-reduce:transition-none',
                                open && 'rotate-180',
                            )}
                        />
                    </button>
                )}
            </div>
            {open && (
                <ul
                    id={listId}
                    aria-label={item.label}
                    className={cn('flex flex-col', stacked ? 'mt-0.5 gap-0.5' : 'gap-0.5')}
                >
                    {item.parts.map((part) => (
                        <li key={part.id}>
                            <Link
                                href={part.href}
                                onClick={onClick}
                                aria-current={currentState(data, item.id, part.id)}
                                className={cn(
                                    'group relative flex min-h-control items-center rounded-md font-medium text-foreground-soft transition-colors hover:bg-primary-wash hover:text-primary aria-[current]:bg-primary-soft aria-[current]:font-semibold aria-[current]:text-primary',
                                    stacked
                                        ? 'justify-center px-1 text-center text-xs wrap-anywhere'
                                        : 'gap-3 pr-3 pl-10.5 text-sm',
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
            )}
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
