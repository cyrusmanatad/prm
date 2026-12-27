import { useNavigate } from '@tanstack/react-router';
import { buttonVariants } from '@weavdash/ui/button';
import { cn } from '@weavdash/ui/cn';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuTrigger,
} from '@weavdash/ui/dropdown-menu';
import { Logo } from '@weavdash/ui/logo';
import { ChevronsUpDown } from 'lucide-react';
import { kindOf } from '../../lib/session/kind';
import type { ShellData } from './types';
import { useLeavingLayer } from './use-leaving-layer';

/** Names the workspace and leads to another. The logo stands for the product, so the shell needs no second header. */
export function WorkspaceSwitcher({
    workspace,
    workspaces,
    stacked,
    className,
}: Pick<ShellData, 'workspace' | 'workspaces'> & {
    /** The name in small letters under the logo, for a narrow bar. */
    stacked?: boolean;
    className?: string;
}) {
    const navigate = useNavigate();
    const { onLeave, onCloseAutoFocus } = useLeavingLayer();
    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                className={cn(
                    buttonVariants({ variant: 'ghost' }),
                    'min-w-0 shrink justify-start gap-2.5 px-2 py-1 text-left hover:text-foreground data-[state=open]:bg-primary-wash [&_svg]:size-auto',
                    stacked && 'w-full shrink-0 flex-col justify-center gap-1 px-0 text-center',
                    className,
                )}
            >
                <Logo width={32} height={30} className={cn(!stacked && 'max-[20rem]:hidden')} />
                <span className="sr-only">Workspace: </span>
                {stacked ? (
                    <span className="line-clamp-2 text-xs leading-tight font-bold wrap-anywhere text-foreground">
                        {workspace.name} <span className="sr-only">{kindOf(workspace)}</span>
                    </span>
                ) : (
                    <>
                        <span className="min-w-0 flex-1">
                            <span className="line-clamp-2 text-sm leading-4.5 font-bold wrap-anywhere text-foreground">
                                {workspace.name}
                            </span>
                            <span className="block truncate text-xs font-medium text-foreground-muted">
                                {kindOf(workspace)}
                            </span>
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
                    {workspaces.map((other) => (
                        <DropdownMenuRadioItem
                            key={other.id}
                            value={other.id}
                            onSelect={() => {
                                if (other.id === workspace.id) return;
                                onLeave();
                                void navigate({ to: '/w/$workspaceId', params: { workspaceId: other.id } });
                            }}
                        >
                            <span className="min-w-0">
                                <span className="block wrap-anywhere">{other.name}</span>
                                <span className="block text-xs text-foreground-muted">{kindOf(other)}</span>
                            </span>
                        </DropdownMenuRadioItem>
                    ))}
                </DropdownMenuRadioGroup>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
