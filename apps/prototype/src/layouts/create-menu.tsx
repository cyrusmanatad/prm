import { Button } from '@weavdash/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@weavdash/ui/dropdown-menu';
import { Plus } from 'lucide-react';
import type { LinkComponent, ShellItem } from './types';
import { useLeavingLayer } from './use-leaving-layer';

/** Everything this person may add here. Absent when that is nothing. */
export function CreateMenu({
    actions,
    Link,
    iconOnly,
}: {
    actions: ShellItem[];
    Link: LinkComponent;
    iconOnly?: boolean;
}) {
    const { onLeave, onCloseAutoFocus } = useLeavingLayer();
    if (!actions.length) return null;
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
                {actions.map(({ id, href, icon: Icon, label }) => (
                    <DropdownMenuItem key={id} asChild onSelect={onLeave}>
                        <Link href={href}>
                            <Icon aria-hidden="true" />
                            {label}
                        </Link>
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
