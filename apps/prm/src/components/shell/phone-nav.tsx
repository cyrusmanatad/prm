import { Link } from '@tanstack/react-router';
import { Sheet, SheetBody, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@weavdash/ui/sheet';
import { Ellipsis, LogOut } from 'lucide-react';
import { useState } from 'react';
import { useLeaveToSignOut } from '../../lib/session/sign-out';
import { Initials } from './account-menu';
import { currentState, NavLink, ONLY_ITSELF } from './nav-link';
import { PHONE_TABS } from './navigation';
import type { ShellData } from './types';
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

/** Four destinations within reach of the thumb, and a sheet with the rest and the account. */
export function PhoneNav({ workspace, user, destinations, place }: ShellData) {
    const [open, setOpen] = useState(false);
    const { onLeave, onCloseAutoFocus } = useLeavingLayer();
    const leaveToSignOut = useLeaveToSignOut();
    const workspaceId = workspace.id;
    const rest = destinations.slice(PHONE_TABS);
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
                {destinations.slice(0, PHONE_TABS).map(({ id, to, icon: Icon, label }) => (
                    <li key={id}>
                        <Link
                            to={to}
                            params={{ workspaceId }}
                            activeOptions={ONLY_ITSELF}
                            aria-current={currentState(place, id)}
                            className={tab}
                        >
                            <Stitch />
                            <Icon aria-hidden="true" className="size-5 max-[20rem]:hidden" />
                            {label}
                        </Link>
                    </li>
                ))}
                <li>
                    <Sheet open={open} onOpenChange={setOpen}>
                        <SheetTrigger
                            data-current={rest.some(({ id }) => id === place.current?.id) || undefined}
                            className={tab}
                        >
                            <Stitch />
                            <Ellipsis aria-hidden="true" className="size-5 max-[20rem]:hidden" />
                            More
                        </SheetTrigger>
                        <SheetContent side="bottom" aria-describedby={undefined} onCloseAutoFocus={onCloseAutoFocus}>
                            <SheetHeader>
                                <SheetTitle>More</SheetTitle>
                            </SheetHeader>
                            <SheetBody className="px-3 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
                                {rest.length > 0 && (
                                    <nav aria-label="More destinations">
                                        <ul className="mb-3 border-b border-border pb-3">
                                            {rest.map((item) => (
                                                <li key={item.id}>
                                                    <NavLink
                                                        item={item}
                                                        place={place}
                                                        workspaceId={workspaceId}
                                                        onClick={leave}
                                                        className="text-base"
                                                    />
                                                </li>
                                            ))}
                                        </ul>
                                    </nav>
                                )}
                                <div className="flex items-center gap-3 px-3">
                                    <Initials name={user.name} />
                                    <p className="min-w-0 flex-1 text-sm">
                                        <span className="block font-semibold wrap-anywhere">{user.name}</span>
                                        <span className="block wrap-anywhere text-foreground-muted">{user.email}</span>
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            leave();
                                            leaveToSignOut();
                                        }}
                                        className="flex min-h-control items-center gap-2 rounded-md px-3 text-sm font-semibold text-foreground-soft hover:text-primary"
                                    >
                                        <LogOut aria-hidden="true" className="size-4" />
                                        Sign out
                                    </button>
                                </div>
                            </SheetBody>
                        </SheetContent>
                    </Sheet>
                </li>
            </ul>
        </nav>
    );
}
