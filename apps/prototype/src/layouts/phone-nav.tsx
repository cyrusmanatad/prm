import { cn } from '@weavdash/ui/cn';
import { Sheet, SheetBody, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@weavdash/ui/sheet';
import { Ellipsis, LogOut } from 'lucide-react';
import { useState } from 'react';
import { Initials } from './account-menu';
import { currentState, NavLink } from './nav-link';
import type { LinkComponent, ShellData } from './types';
import { useLeavingLayer } from './use-leaving-layer';

const tab =
    'group relative flex min-h-14 w-full flex-col max-[20rem]:min-h-[44px] items-center justify-center gap-1 px-0.5 text-center text-xs leading-tight wrap-anywhere font-medium text-foreground-soft aria-[current]:font-bold aria-[current]:text-primary data-current:font-bold data-current:text-primary';

function Stitch() {
    return (
        <span
            aria-hidden="true"
            className="absolute -top-px h-0.75 w-9 rounded-full bg-primary opacity-0 forced-colors:bg-[Highlight] group-aria-[current]:opacity-100 group-data-current:opacity-100"
        />
    );
}

/** Four destinations within reach of the thumb, and a sheet with the rest, settings and the account. */
export function PhoneNav({ data, Link }: { data: ShellData; Link: LinkComponent }) {
    const [open, setOpen] = useState(false);
    const { onLeave, onCloseAutoFocus } = useLeavingLayer();
    const tabs = data.destinations.filter(({ id }) => data.tabs.includes(id));
    const rest = [...data.destinations.filter(({ id }) => !data.tabs.includes(id)), data.settings];
    const inRest = rest.some(({ id }) => id === data.current);
    const leave = () => {
        onLeave();
        setOpen(false);
    };
    return (
        <nav
            aria-label="Main"
            className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
        >
            {/* Very large text (below 20rem) takes two lines of names without icons, so that no name is cut. */}
            <ul className="flex *:min-w-0 *:flex-auto max-[20rem]:flex-wrap">
                {tabs.map(({ id, href, icon: Icon, label }) => (
                    <li key={id}>
                        <Link href={href} aria-current={currentState(data, id)} className={tab}>
                            <Stitch />
                            <Icon aria-hidden="true" className="size-5 max-[20rem]:hidden" />
                            {label}
                        </Link>
                    </li>
                ))}
                <li>
                    <Sheet open={open} onOpenChange={setOpen}>
                        <SheetTrigger data-current={inRest || undefined} className={tab}>
                            <Stitch />
                            <Ellipsis aria-hidden="true" className="size-5 max-[20rem]:hidden" />
                            More
                        </SheetTrigger>
                        <SheetContent side="bottom" aria-describedby={undefined} onCloseAutoFocus={onCloseAutoFocus}>
                            <SheetHeader>
                                <SheetTitle>More</SheetTitle>
                            </SheetHeader>
                            <SheetBody className="px-3 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
                                <nav aria-label="More destinations">
                                    <ul>
                                        {rest.map((item) => (
                                            <li key={item.id}>
                                                <NavLink
                                                    item={item}
                                                    Link={Link}
                                                    aria-current={currentState(data, item.id)}
                                                    onClick={() => leave()}
                                                    className="text-base"
                                                />
                                            </li>
                                        ))}
                                    </ul>
                                </nav>
                                <div className="mt-3 flex items-center gap-3 border-t border-border px-3 pt-3">
                                    <Initials name={data.account.name} />
                                    <p className="min-w-0 flex-1 text-sm">
                                        <span className="block truncate font-semibold">{data.account.name}</span>
                                        <span className="block truncate text-foreground-muted">
                                            {data.account.email}
                                        </span>
                                    </p>
                                    <Link
                                        href={data.signOutHref}
                                        onClick={() => leave()}
                                        className={cn(
                                            'flex min-h-control items-center gap-2 rounded-md px-3 text-sm font-semibold text-foreground-soft hover:text-primary',
                                        )}
                                    >
                                        <LogOut aria-hidden="true" className="size-4" />
                                        Sign out
                                    </Link>
                                </div>
                            </SheetBody>
                        </SheetContent>
                    </Sheet>
                </li>
            </ul>
        </nav>
    );
}
