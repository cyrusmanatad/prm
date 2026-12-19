import { Button } from '@weavdash/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuTrigger,
} from '@weavdash/ui/dropdown-menu';
import { Stage, stages, type StageValue } from '@weavdash/ui/stage';
import { ArrowRightLeft } from 'lucide-react';
import { useRef, type ReactElement } from 'react';
import { afterDraw } from '../../app/save';

/** The stage of a lead as a menu: the way to move one without dragging. */
export function MoveMenu({
    name,
    stage,
    onMove,
    children,
}: {
    name: string;
    stage: StageValue;
    onMove: (stage: StageValue) => void;
    /** Another button that opens the menu. */
    children?: ReactElement;
}) {
    const chosen = useRef<StageValue>(null);
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                {children ?? (
                    <Button variant="ghost" size="icon" data-move="" aria-label={`Move ${name}`}>
                        <ArrowRightLeft aria-hidden="true" />
                    </Button>
                )}
            </DropdownMenuTrigger>
            <DropdownMenuContent
                align="end"
                onCloseAutoFocus={(event) => {
                    const to = chosen.current;
                    chosen.current = null;
                    if (!to) return;
                    // The move takes this button away with its card, so it waits for the menu to be gone.
                    event.preventDefault();
                    onMove(to);
                }}
            >
                <DropdownMenuLabel className="max-w-64 truncate">Move {name} to</DropdownMenuLabel>
                <DropdownMenuRadioGroup
                    value={stage}
                    onValueChange={(value) => {
                        if (value !== stage) chosen.current = value as StageValue;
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

/** Puts the focus on a control of a lead. Without the lead, on the one that followed it, or on the heading. */
export function keepFocus(id: string, control: string) {
    const all = [...document.querySelectorAll<HTMLElement>('#main [data-lead]')].map((row) => row.dataset.lead);
    const next = all[all.indexOf(id) + 1];
    const find = (lead: string | undefined, part: string) =>
        lead ? document.querySelector<HTMLElement>(`#main [data-lead="${lead}"] ${part}`) : null;
    return () =>
        afterDraw(() => {
            const target =
                find(id, control) ?? find(next, 'a') ?? document.querySelector<HTMLElement>('#main h1[tabindex]');
            target?.focus();
        });
}
