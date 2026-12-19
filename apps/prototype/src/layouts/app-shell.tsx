import { Button } from '@weavdash/ui/button';
import { cn } from '@weavdash/ui/cn';
import { Tooltip, TooltipContent, TooltipTrigger } from '@weavdash/ui/tooltip';
import { PanelLeft, Search } from 'lucide-react';
import {
    useEffect,
    useState,
    useSyncExternalStore,
    type MouseEvent,
    type MouseEventHandler,
    type ReactNode,
} from 'react';
import { AccountMenu } from './account-menu';
import { CommandMenu, type CommandGroup } from './command-menu';
import { CreateMenu } from './create-menu';
import { currentState, NavLink } from './nav-link';
import { PhoneNav } from './phone-nav';
import type { LinkComponent, ShellData, ShellItem } from './types';
import { WorkspaceSwitcher } from './workspace-switcher';

export interface AppShellProps {
    data: ShellData;
    /** A) a light sidebar, or B) a slim rail under a top bar. On a phone both are a bottom bar. */
    navigation: 'sidebar' | 'rail';
    Link: LinkComponent;
    /** For choices that are not links: the workspace switcher and the command menu. */
    onNavigate: (href: string) => void;
    children: ReactNode;
}

const WIDE = '(min-width: 64rem)';
const subscribeToWidth = (onChange: () => void) => {
    const query = window.matchMedia(WIDE);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
};
/** The sidebar has room for names from 1024 px. */
const useWide = () => useSyncExternalStore(subscribeToWidth, () => window.matchMedia(WIDE).matches);

const isApple = /Mac|iPhone|iPad/.test(navigator.userAgent);

function focusMain() {
    document.getElementById('main')?.focus();
}

/**
 * The frame of every signed-in page. It only shows what it is given: data, permissions and links come from the app.
 * A host that puts something above the shell sets `--shell-top` to its height.
 */
export function AppShell({ data, navigation, Link, onNavigate, children }: AppShellProps) {
    const [commandOpen, setCommandOpen] = useState(false);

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
    const Frame = navigation === 'rail' ? RailFrame : SidebarFrame;
    return (
        <>
            <a
                href="#main"
                onClick={(event) => {
                    event.preventDefault();
                    focusMain();
                }}
                className="fixed top-2 left-2 z-50 -translate-y-20 rounded-md bg-foreground px-4 py-2.5 text-sm font-semibold text-background focus-visible:translate-y-0"
            >
                Skip to content
            </a>
            <Frame data={data} Link={Link} onNavigate={onNavigate} openCommands={openCommands}>
                <main
                    id="main"
                    tabIndex={-1}
                    className="min-w-0 pb-[calc(4.5rem+env(safe-area-inset-bottom))] outline-none md:pb-0"
                >
                    {children}
                </main>
            </Frame>
            <PhoneNav data={data} Link={Link} />
            <CommandMenu
                open={commandOpen}
                onOpenChange={setCommandOpen}
                groups={commandGroups(data)}
                onRun={onNavigate}
            />
        </>
    );
}

function commandGroups({ create, destinations, settings, workspaces, workspace }: ShellData): CommandGroup[] {
    return [
        { label: 'Go to', commands: [...destinations, settings] },
        { label: 'Create', commands: create.map((action) => ({ ...action, id: `new-${action.id}` })) },
        {
            label: 'Switch workspace',
            commands: workspaces
                .filter(({ id }) => id !== workspace.id)
                .map(({ id, name, kind, href }) => ({ id: `workspace-${id}`, label: name, note: kind, href })),
        },
    ].filter(({ commands }) => commands.length);
}

interface FrameProps {
    data: ShellData;
    Link: LinkComponent;
    onNavigate: (href: string) => void;
    openCommands: MouseEventHandler<HTMLButtonElement>;
    children: ReactNode;
}

/** A) The workspace on top, the destinations with their names, and the person at the bottom. */
function SidebarFrame({ data, Link, onNavigate, openCommands, children }: FrameProps) {
    const wide = useWide();
    const [chosen, setChosen] = useState<boolean>();
    const expanded = chosen ?? wide;
    return (
        <div className="md:grid md:grid-cols-[auto_minmax(0,1fr)]">
            <nav
                id="sidebar"
                aria-label="Main"
                className={cn(
                    'sticky top-(--shell-top,0px) hidden h-[calc(100dvh-var(--shell-top,0px))] flex-col gap-4 overflow-y-auto border-r border-border px-3 py-2.5 md:flex',
                    expanded ? 'w-64' : 'w-17 items-center',
                )}
            >
                <WorkspaceSwitcher data={data} Link={Link} onOpen={onNavigate} iconOnly={!expanded} />
                <ul className="flex flex-col gap-0.5">
                    {data.destinations.map((item) => (
                        <li key={item.id}>
                            <SidebarLink item={item} data={data} Link={Link} expanded={expanded} />
                        </li>
                    ))}
                </ul>
                <div className="mt-auto flex flex-col gap-0.5">
                    <SidebarLink item={data.settings} data={data} Link={Link} expanded={expanded} />
                    <AccountMenu data={data} Link={Link} iconOnly={!expanded} />
                </div>
            </nav>
            <div className="min-w-0">
                <PhoneBar data={data} Link={Link} onNavigate={onNavigate} openCommands={openCommands} />
                <header className="sticky top-(--shell-top,0px) z-30 hidden h-14 items-center gap-3 border-b border-border bg-background px-4 md:flex">
                    <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Navigation names"
                        aria-expanded={expanded}
                        aria-controls="sidebar"
                        onClick={() => setChosen(!expanded)}
                    >
                        <PanelLeft aria-hidden="true" />
                    </Button>
                    <PageName data={data} Link={Link} />
                    <div className="ml-auto flex items-center gap-2">
                        <CommandButton onClick={openCommands} />
                        <CreateMenu actions={data.create} Link={Link} />
                    </div>
                </header>
                {children}
            </div>
        </div>
    );
}

function SidebarLink({
    item,
    data,
    Link,
    expanded,
}: {
    item: ShellItem;
    data: ShellData;
    Link: LinkComponent;
    expanded: boolean;
}) {
    const link = <NavLink item={item} Link={Link} iconOnly={!expanded} aria-current={currentState(data, item.id)} />;
    if (expanded) return link;
    return (
        <Tooltip>
            <TooltipTrigger asChild>{link}</TooltipTrigger>
            <TooltipContent side="right">{item.label}</TooltipContent>
        </Tooltip>
    );
}

/** B) Workspace, page, commands and person in one bar; the destinations in a rail with small names. */
function RailFrame({ data, Link, onNavigate, openCommands, children }: FrameProps) {
    return (
        <>
            <PhoneBar data={data} Link={Link} onNavigate={onNavigate} openCommands={openCommands} />
            <header className="sticky top-(--shell-top,0px) z-30 hidden h-14 items-center gap-2 border-b border-border bg-surface pr-4 pl-4 md:flex">
                <WorkspaceSwitcher data={data} Link={Link} onOpen={onNavigate} className="max-w-64" />
                <span aria-hidden="true" className="h-5 w-0.5 rotate-[23deg] rounded-full bg-border-control" />
                <PageName data={data} Link={Link} className="pl-1" />
                <div className="ml-auto flex items-center gap-2">
                    <CommandButton onClick={openCommands} />
                    <CreateMenu actions={data.create} Link={Link} />
                    <AccountMenu data={data} Link={Link} iconOnly />
                </div>
            </header>
            <div className="md:grid md:grid-cols-[auto_minmax(0,1fr)]">
                <nav
                    aria-label="Main"
                    className="sticky top-[calc(var(--shell-top,0px)+3.5rem)] hidden h-[calc(100dvh-var(--shell-top,0px)-3.5rem)] w-23 flex-col justify-between gap-4 overflow-y-auto border-r border-border bg-surface px-1.5 py-3 md:flex"
                >
                    <ul className="flex flex-col gap-1">
                        {data.destinations.map((item) => (
                            <li key={item.id}>
                                <RailLink item={item} data={data} Link={Link} />
                            </li>
                        ))}
                    </ul>
                    <RailLink item={data.settings} data={data} Link={Link} />
                </nav>
                {children}
            </div>
        </>
    );
}

function RailLink({
    item: { id, href, icon: Icon, label },
    data,
    Link,
}: { item: ShellItem } & Pick<FrameProps, 'data' | 'Link'>) {
    return (
        <Link
            href={href}
            aria-current={currentState(data, id)}
            className="group flex flex-col items-center gap-1 rounded-md py-1 text-center text-xs font-medium text-foreground-soft transition-colors hover:text-primary aria-[current]:font-bold aria-[current]:text-primary"
        >
            <span className="grid h-8 w-14 place-items-center rounded-md transition-colors group-hover:bg-primary-wash group-aria-[current]:bg-primary-soft">
                <Icon aria-hidden="true" className="size-5" />
            </span>
            {label}
        </Link>
    );
}

/** The place of the page in the product. The page itself has the heading. */
function PageName({ data: { page }, Link, className }: Pick<FrameProps, 'data' | 'Link'> & { className?: string }) {
    if (!page.parent) return <p className={cn('truncate text-sm font-semibold', className)}>{page.title}</p>;
    return (
        <nav aria-label="Breadcrumb" className={cn('min-w-0', className)}>
            <ol className="flex items-center gap-2 text-sm">
                <li>
                    <Link
                        href={page.parent.href}
                        className="flex min-h-control items-center rounded-sm font-medium text-foreground-soft hover:text-primary hover:underline"
                    >
                        {page.parent.label}
                    </Link>
                </li>
                <li aria-hidden="true" className="text-foreground-muted">
                    /
                </li>
                <li aria-current="page" className="truncate font-semibold">
                    {page.title}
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

/** The top of every page on a phone, in both versions. */
function PhoneBar({ data, Link, onNavigate, openCommands }: Omit<FrameProps, 'children'>) {
    return (
        <header className="sticky top-0 z-30 flex h-14 items-center gap-1 border-b border-border bg-background px-2 md:hidden">
            <WorkspaceSwitcher data={data} Link={Link} onOpen={onNavigate} className="mr-auto" />
            <Button
                variant="ghost"
                size="icon"
                aria-label="Go to or create"
                aria-haspopup="dialog"
                onClick={openCommands}
            >
                <Search aria-hidden="true" />
            </Button>
            <CreateMenu actions={data.create} Link={Link} iconOnly />
        </header>
    );
}
