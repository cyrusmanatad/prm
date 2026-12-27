import { Link, useLocation } from '@tanstack/react-router';
import { Button } from '@weavdash/ui/button';
import { cn } from '@weavdash/ui/cn';
import { Notice } from '@weavdash/ui/notice';
import { Status } from '@weavdash/ui/status';
import { Tooltip, TooltipContent, TooltipTrigger } from '@weavdash/ui/tooltip';
import { PanelLeft, Search } from 'lucide-react';
import { useEffect, useState, type MouseEvent, type MouseEventHandler, type ReactNode } from 'react';
import { AccountMenu } from './account-menu';
import { CommandMenu } from './command-menu';
import { CreateMenu } from './create-menu';
import { useHeading } from './heading';
import { NavLink } from './nav-link';
import { PhoneNav } from './phone-nav';
import { recentVisits } from './recent';
import type { ShellData } from './types';
import { useCommands } from './use-commands';
import { useOnline } from './use-online';
import { useSidebar } from './use-sidebar';
import { WorkspaceSwitcher } from './workspace-switcher';

const isApple = /Mac|iPhone|iPad/.test(navigator.userAgent);

/** The frame of every page inside a workspace. It only shows what it is given. */
export function AppShell({ data, children }: { data: ShellData; children: ReactNode }) {
    const [commandOpen, setCommandOpen] = useState(false);
    const { expanded, toggle } = useSidebar();
    const online = useOnline();
    const [wasOffline, setWasOffline] = useState(!online);
    if (!online && !wasOffline) setWasOffline(true);
    const connection = !online
        ? 'You are offline. You cannot save until you are connected again.'
        : wasOffline
          ? 'You are connected again.'
          : '';

    useEffect(() => {
        function onKeyDown(event: KeyboardEvent) {
            if (event.key.toLowerCase() !== 'k' || !(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey)
                return;
            event.preventDefault();
            setCommandOpen((open) => !open);
        }
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, []);

    const openCommands = ({ currentTarget }: MouseEvent<HTMLButtonElement>) => {
        // Safari does not focus a button on a click, and the menu returns the focus to what had it.
        currentTarget.focus();
        setCommandOpen(true);
    };
    const { workspace, workspaces, destinations, create, user, place } = data;
    const toggleName = expanded ? 'Make the sidebar narrow' : 'Make the sidebar wide';
    return (
        <>
            <a
                href="#main"
                onClick={(event) => {
                    event.preventDefault();
                    document.getElementById('main')?.focus();
                }}
                className="fixed top-2 left-2 z-50 -translate-y-20 rounded-md bg-foreground px-4 py-2.5 text-sm font-semibold text-background focus-visible:translate-y-0"
            >
                Skip to content
            </a>
            <div className="md:grid md:grid-cols-[auto_minmax(0,1fr)]">
                <nav
                    id="sidebar"
                    aria-label="Main"
                    className={cn(
                        'sticky top-0 hidden h-dvh flex-col gap-4 overflow-y-auto border-r border-border py-2.5 md:flex',
                        // Room for an icon with its name under it.
                        expanded ? 'w-64 px-3' : 'w-23 px-1.5',
                    )}
                >
                    <WorkspaceSwitcher workspace={workspace} workspaces={workspaces} stacked={!expanded} />
                    <ul className="flex flex-col gap-0.5">
                        {destinations.map((item) => (
                            <li key={item.id}>
                                <NavLink item={item} place={place} workspaceId={workspace.id} stacked={!expanded} />
                            </li>
                        ))}
                    </ul>
                    <div className={cn('mt-auto flex flex-col', !expanded && 'items-center')}>
                        <AccountMenu user={user} iconOnly={!expanded} />
                    </div>
                </nav>
                <div className="min-w-0">
                    <header className="sticky top-0 z-30 flex min-h-14 items-center gap-1 border-b border-border bg-background px-2 md:hidden">
                        <WorkspaceSwitcher workspace={workspace} workspaces={workspaces} className="mr-auto" />
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Go to or create"
                            aria-haspopup="dialog"
                            onClick={openCommands}
                        >
                            <Search aria-hidden="true" />
                        </Button>
                        <CreateMenu create={create} workspace={workspace} iconOnly />
                    </header>
                    <header className="sticky top-0 z-30 hidden h-14 items-center gap-3 border-b border-border bg-background px-4 md:flex">
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    aria-label={toggleName}
                                    aria-controls="sidebar"
                                    onClick={toggle}
                                >
                                    <PanelLeft aria-hidden="true" />
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent>{toggleName}</TooltipContent>
                        </Tooltip>
                        <PageName place={place} workspaceId={workspace.id} />
                        <div className="ml-auto flex items-center gap-2">
                            <CommandButton onClick={openCommands} />
                            <CreateMenu create={create} workspace={workspace} />
                        </div>
                    </header>
                    <main
                        id="main"
                        tabIndex={-1}
                        className="min-w-0 pb-[calc(4.5rem+env(safe-area-inset-bottom))] outline-none md:pb-0"
                    >
                        <Status>{connection}</Status>
                        {!online && (
                            <Notice kind="paused" title="You are offline" className="sticky top-18 z-20 mx-4 mt-4">
                                {/* A low screen has room for the title only. */}
                                <p data-offline="" className="[@media(max-height:30rem)]:hidden">
                                    What you see may be out of date. You cannot save until you are connected again.
                                </p>
                            </Notice>
                        )}
                        {children}
                    </main>
                </div>
            </div>
            <PhoneNav {...data} />
            <Commands data={data} open={commandOpen} onOpenChange={setCommandOpen} />
        </>
    );
}

function Commands({ data, ...props }: { data: ShellData; open: boolean; onOpenChange: (open: boolean) => void }) {
    const here = useLocation({ select: ({ pathname }) => pathname });
    return <CommandMenu groups={useCommands(data, here)} {...props} />;
}

/** The place of the page in the product. The page itself has the heading. */
function PageName({ place: { current, inside }, workspaceId }: { place: ShellData['place']; workspaceId: string }) {
    const heading = useHeading();
    if (!current || !inside) return <p className="truncate text-sm font-semibold">{heading}</p>;
    const path = current.to.replace('$workspaceId', workspaceId);
    // Back to the list as it was left, with its filters.
    const search = recentVisits(workspaceId, '').find((visit) => visit.path === path)?.search;
    return (
        <nav aria-label="Breadcrumb" className="min-w-0">
            <ol className="flex items-center gap-2 text-sm">
                <li>
                    <Link
                        to={current.to}
                        params={{ workspaceId }}
                        // Each list checks its own filters when it is opened.
                        search={search as never}
                        className="flex min-h-control items-center rounded-sm font-medium text-foreground-soft hover:text-primary hover:underline"
                    >
                        {current.label}
                    </Link>
                </li>
                <li aria-hidden="true" className="text-foreground-muted">
                    /
                </li>
                <li aria-current="page" className="truncate font-semibold">
                    {heading}
                </li>
            </ol>
        </nav>
    );
}

function CommandButton({ onClick }: { onClick: MouseEventHandler<HTMLButtonElement> }) {
    return (
        <button
            type="button"
            aria-haspopup="dialog"
            aria-keyshortcuts="Control+K Meta+K"
            onClick={onClick}
            className="flex min-h-control items-center gap-2 rounded-md border border-border-control bg-surface px-3 text-sm text-foreground-soft transition-colors hover:border-border-field lg:w-60"
        >
            <Search aria-hidden="true" className="size-4 shrink-0" />
            <span>Go to or create</span>
            <kbd aria-hidden="true" className="ml-auto hidden font-sans text-xs text-foreground-muted lg:block">
                {isApple ? '⌘K' : 'Ctrl K'}
            </kbd>
        </button>
    );
}
