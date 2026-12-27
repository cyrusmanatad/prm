import { cn } from '@weavdash/ui/cn';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@weavdash/ui/dropdown-menu';
import { LogOut } from 'lucide-react';
import { useLeaveToSignOut } from '../../lib/session/sign-out';
import type { ShellData } from './types';
import { useLeavingLayer } from './use-leaving-layer';

export function Initials({ name, className }: { name: string; className?: string }) {
    const letters = name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => [...word][0])
        .join('');
    return (
        <span
            aria-hidden="true"
            // A picture rather than a label, so it is not text: the name stands beside it or in the control.
            data-initials={letters}
            className={cn(
                'grid size-7 shrink-0 place-items-center rounded-full bg-sand text-xs font-bold text-foreground before:content-[attr(data-initials)]',
                className,
            )}
        />
    );
}

/** The signed-in person: with the name in a wide sidebar, and only the initials in a narrow one. */
export function AccountMenu({ user, iconOnly }: Pick<ShellData, 'user'> & { iconOnly?: boolean }) {
    const { onLeave, onCloseAutoFocus } = useLeavingLayer();
    const leaveToSignOut = useLeaveToSignOut();
    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                aria-label={`Account: ${user.name}`}
                className={cn(
                    'flex min-h-control items-center gap-2.5 rounded-md px-2 text-sm font-medium text-foreground-soft transition-colors hover:bg-primary-wash hover:text-primary',
                    iconOnly ? 'w-control justify-center px-0' : 'w-full',
                )}
            >
                <Initials name={user.name} />
                {!iconOnly && <span className="truncate">{user.name}</span>}
            </DropdownMenuTrigger>
            <DropdownMenuContent onCloseAutoFocus={onCloseAutoFocus}>
                <div className="flex items-center gap-3 px-3 py-2 text-sm">
                    <Initials name={user.name} className="size-9 text-sm" />
                    <p className="min-w-0">
                        <span className="block font-semibold wrap-anywhere">{user.name}</span>
                        <span className="block wrap-anywhere text-foreground-muted">{user.email}</span>
                    </p>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                    onSelect={() => {
                        onLeave();
                        leaveToSignOut();
                    }}
                >
                    <LogOut aria-hidden="true" />
                    Sign out
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
