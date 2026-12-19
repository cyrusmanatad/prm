import { buttonVariants } from '@weavdash/ui/button';
import { cn } from '@weavdash/ui/cn';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@weavdash/ui/dropdown-menu';
import { Logo } from '@weavdash/ui/logo';
import { ChevronsUpDown, Settings } from 'lucide-react';
import type { LinkComponent, ShellData } from './types';
import { useLeavingLayer } from './use-leaving-layer';

/** Names the workspace and changes it. The logo stands for the product, so the shell needs no second header. */
export function WorkspaceSwitcher({
    data: { workspace, workspaces, settings },
    Link,
    onOpen,
    iconOnly,
    className,
}: {
    data: ShellData;
    Link: LinkComponent;
    /** Opens another workspace. */
    onOpen: (href: string) => void;
    iconOnly?: boolean;
    className?: string;
}) {
    const { onLeave, onCloseAutoFocus } = useLeavingLayer();
    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                className={cn(
                    buttonVariants({ variant: 'ghost' }),
                    'min-w-0 shrink justify-start gap-2.5 px-2 py-1 text-left hover:text-foreground data-[state=open]:bg-primary-wash [&_svg]:size-auto',
                    iconOnly && 'justify-center px-0',
                    className,
                )}
            >
                <Logo width={32} height={30} />
                <span className="sr-only">Workspace: {iconOnly && `${workspace.name} ${workspace.kind}`}</span>
                {!iconOnly && (
                    <>
                        <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm leading-4.5 font-bold text-foreground">
                                {workspace.name}
                            </span>
                            <span className="block text-xs font-medium text-foreground-muted">{workspace.kind}</span>
                        </span>
                        <ChevronsUpDown
                            aria-hidden="true"
                            width={16}
                            height={16}
                            className="shrink-0 text-foreground-muted"
                        />
                    </>
                )}
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-72" onCloseAutoFocus={onCloseAutoFocus}>
                <DropdownMenuLabel>Your workspaces</DropdownMenuLabel>
                <DropdownMenuRadioGroup value={workspace.id}>
                    {workspaces.map(({ id, name, kind, href }) => (
                        <DropdownMenuRadioItem
                            key={id}
                            value={id}
                            onSelect={() => {
                                if (id === workspace.id) return;
                                onLeave();
                                onOpen(href);
                            }}
                        >
                            <span className="min-w-0">
                                <span className="block truncate">{name}</span>
                                <span className="block text-xs text-foreground-muted">{kind}</span>
                            </span>
                        </DropdownMenuRadioItem>
                    ))}
                </DropdownMenuRadioGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild onSelect={onLeave}>
                    <Link href={settings.href}>
                        <Settings aria-hidden="true" />
                        Manage workspaces
                    </Link>
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
