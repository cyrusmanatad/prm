import { Link } from '@tanstack/react-router';
import { cn } from '@weavdash/ui/cn';
import type { Destination } from './navigation';
import type { Place } from './types';

/** `page` for the destination itself, `true` for a page inside it. */
export const currentState = ({ current, inside }: Place, id: string) =>
    current?.id !== id ? undefined : inside ? 'true' : 'page';

/** The router marks only the destination itself, so that a page inside it can be marked as `true`. */
export const ONLY_ITSELF = { exact: true, includeSearch: false };

/** A destination with its name beside the icon. The current one carries a stitch, as sewn in the logo. */
export function NavLink({
    item: { id, to, icon: Icon, label },
    place,
    workspaceId,
    stacked,
    className,
    onClick,
}: {
    item: Destination;
    place: Place;
    workspaceId: string;
    /** The name in small letters under the icon, for a narrow bar. */
    stacked?: boolean;
    className?: string;
    onClick?: () => void;
}) {
    const current = currentState(place, id);
    return (
        <Link
            to={to}
            params={{ workspaceId }}
            onClick={onClick}
            activeOptions={ONLY_ITSELF}
            aria-current={current}
            className={cn(
                'group relative flex min-h-control items-center rounded-md font-medium text-foreground-soft transition-colors hover:text-primary aria-[current]:text-primary',
                stacked
                    ? 'flex-col justify-center gap-1 py-1 text-center text-xs wrap-anywhere aria-[current]:font-bold'
                    : 'gap-3 px-3 text-sm hover:bg-primary-wash aria-[current]:bg-primary-soft aria-[current]:font-semibold',
                className,
            )}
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
