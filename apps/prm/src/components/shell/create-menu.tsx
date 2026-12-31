import { Button } from '@weavdash/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@weavdash/ui/dropdown-menu';
import { Plus } from 'lucide-react';
import { useRef } from 'react';
import { CreateLink } from './create-link';
import { startCreating } from './creating';
import type { ShellData } from './types';
import { useLeavingLayer } from './use-leaving-layer';

/** Everything this person may add here. Absent when that is nothing. */
export function CreateMenu({
    create,
    workspace,
    iconOnly,
}: Pick<ShellData, 'create' | 'workspace'> & { iconOnly?: boolean }) {
    const { openNext, onCloseAutoFocus } = useLeavingLayer();
    const trigger = useRef<HTMLButtonElement>(null);
    if (!create.length) return null;
    return (
        <DropdownMenu>
            <DropdownMenuTrigger ref={trigger} asChild>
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
                {create.map(({ id, icon: Icon, label }) => (
                    <DropdownMenuItem key={id} asChild>
                        <CreateLink workspaceId={workspace.id} start={() => openNext(startCreating, trigger.current)}>
                            <Icon aria-hidden="true" />
                            {label}
                        </CreateLink>
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
