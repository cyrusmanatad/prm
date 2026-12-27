import { Link } from '@tanstack/react-router';
import { Button } from '@weavdash/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@weavdash/ui/dropdown-menu';
import { Plus } from 'lucide-react';
import type { ShellData } from './types';
import { useLeavingLayer } from './use-leaving-layer';

/** Everything this person may add here. Absent when that is nothing. */
export function CreateMenu({
    create,
    workspace,
    iconOnly,
}: Pick<ShellData, 'create' | 'workspace'> & { iconOnly?: boolean }) {
    const { onLeave, onCloseAutoFocus } = useLeavingLayer();
    if (!create.length) return null;
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                {iconOnly ? (
                    <Button size="icon" aria-label="New">
                        <Plus aria-hidden="true" />
                    </Button>
                ) : (
                    <Button>
                        <Plus aria-hidden="true" />
                        New
                    </Button>
                )}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" onCloseAutoFocus={onCloseAutoFocus}>
                {create.map(({ id, to, icon: Icon, label }) => (
                    <DropdownMenuItem key={id} asChild onSelect={onLeave}>
                        <Link to={to} params={{ workspaceId: workspace.id }}>
                            <Icon aria-hidden="true" />
                            {label}
                        </Link>
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
