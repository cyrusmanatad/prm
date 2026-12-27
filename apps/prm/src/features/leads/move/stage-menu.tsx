import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuTrigger,
} from '@weavdash/ui/dropdown-menu';
import { Stage, stages } from '@weavdash/ui/stage';
import { useState, type ReactElement } from 'react';
import type { Lead, LeadStage } from '../api/schemas.ts';

/** The menu that moves a lead to another stage. */
export function StageMenu({
    lead: { id, brand_name: name, stage },
    pending,
    align,
    onOpen,
    onMove,
    children,
}: {
    lead: Lead;
    pending: boolean;
    align?: 'start' | 'end';
    /** It opened or closed. */
    onOpen?: (isOpen: boolean) => void;
    onMove: (stage: LeadStage) => void;
    /** The button that opens it. */
    children: ReactElement;
}) {
    const [open, setOpen] = useState(false);
    return (
        // The button keeps the focus during a save. A press then must not open the menu when the save ends.
        <DropdownMenu
            open={open && !pending}
            onOpenChange={(next) => {
                setOpen(next && !pending);
                onOpen?.(next && !pending);
            }}
        >
            <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
            <DropdownMenuContent align={align} data-menu-of={id}>
                <DropdownMenuLabel className="max-w-64 truncate">Move {name} to</DropdownMenuLabel>
                <DropdownMenuRadioGroup
                    value={stage}
                    onValueChange={(value) => {
                        const to = stages.find((item) => item.value === value)?.value;
                        if (to && to !== stage && !pending) onMove(to);
                    }}
                >
                    {stages.map(({ value }) => (
                        <DropdownMenuRadioItem key={value} value={value}>
                            <Stage stage={value} />
                        </DropdownMenuRadioItem>
                    ))}
                </DropdownMenuRadioGroup>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
