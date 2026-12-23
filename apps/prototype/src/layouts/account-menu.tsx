import { cn } from '@weavdash/ui/cn';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@weavdash/ui/dropdown-menu';
import { LogOut } from 'lucide-react';
import type { LinkComponent, ShellData } from './types';
import { useLeavingLayer } from './use-leaving-layer';

export function Initials({ name, className }: { name: string; className?: string }) {
    const letters = name
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => word[0])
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

/** The signed-in person. It shows the name in a sidebar, and only the initials in a top bar or a collapsed sidebar. */
export function AccountMenu({
    data: { account, settings, signOutHref },
    Link,
    iconOnly,
}: {
    data: ShellData;
    Link: LinkComponent;
    iconOnly?: boolean;
}) {
    const { onLeave, onCloseAutoFocus } = useLeavingLayer();
    const { icon: SettingsIcon } = settings;
    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                aria-label={`Account: ${account.name}`}
                className={cn(
                    'flex min-h-control items-center gap-2.5 rounded-md px-2 text-sm font-medium text-foreground-soft transition-colors hover:bg-primary-wash hover:text-primary',
                    iconOnly ? 'w-control justify-center px-0' : 'w-full',
                )}
            >
                <Initials name={account.name} />
                {!iconOnly && <span className="truncate">{account.name}</span>}
            </DropdownMenuTrigger>
            <DropdownMenuContent align={iconOnly ? 'end' : 'start'} onCloseAutoFocus={onCloseAutoFocus}>
                <div className="flex items-center gap-3 px-3 py-2 text-sm">
                    <Initials name={account.name} className="size-9 text-sm" />
                    <p className="min-w-0">
                        <span className="block truncate font-semibold">{account.name}</span>
                        <span className="block truncate text-foreground-muted">{account.email}</span>
                    </p>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild onSelect={onLeave}>
                    <Link href={settings.href}>
                        <SettingsIcon aria-hidden="true" />
                        {settings.label}
                    </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild onSelect={onLeave}>
                    <Link href={signOutHref}>
                        <LogOut aria-hidden="true" />
                        Sign out
                    </Link>
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
