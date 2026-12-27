import { Button } from '@weavdash/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuTrigger,
} from '@weavdash/ui/dropdown-menu';
import { Stage, stages } from '@weavdash/ui/stage';
import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import type { LeadStage } from '../api/schemas.ts';
import { stageName } from './history';

/** The stage of a lead, and the menu that changes it. */
export function StageMenu({
    name,
    stage,
    pending,
    onMove,
}: {
    name: string;
    stage: LeadStage;
    pending: boolean;
    onMove: (stage: LeadStage) => void;
}) {
    const [open, setOpen] = useState(false);
    return (
        // The button keeps the focus during a save. A press then must not open the menu when the save ends.
        <DropdownMenu open={open && !pending} onOpenChange={(next) => setOpen(next && !pending)}>
            <DropdownMenuTrigger asChild>
                <Button
                    variant="secondary"
                    pending={pending}
                    aria-label={`Stage: ${stageName(stage)}. Change it`}
                    // The button would make its mark as small as an icon.
                    className="pr-3 [&_span_svg]:h-3 [&_span_svg]:w-7"
                >
                    <Stage stage={stage} className="font-semibold" />
                    <ChevronDown aria-hidden="true" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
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
