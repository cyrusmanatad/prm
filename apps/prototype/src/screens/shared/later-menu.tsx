import { Button } from '@weavdash/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@weavdash/ui/dropdown-menu';
import { Clock } from 'lucide-react';
import type { ReactNode } from 'react';
import { DELAYS, inDays } from '../leads/model';
import { shortDay } from './format';

/** Moves something that is due to nine o'clock on a later day. */
export function LaterMenu({
    what,
    now,
    onMove,
    children,
}: {
    /** For the name of the button: "Move to a later day: “Send the rate card”". */
    what: string;
    now: Date;
    onMove: (days: number) => void;
    /** More items, for a place where more can be done with it. */
    children?: ReactNode;
}) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label={`Move to a later day: ${what}`}>
                    <Clock aria-hidden="true" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
                <DropdownMenuLabel>Move to a later day</DropdownMenuLabel>
                {DELAYS.map(({ text, days }) => (
                    <DropdownMenuItem key={text} onSelect={() => onMove(days)}>
                        {text}
                        <span className="ml-auto pl-6 text-foreground-muted">{shortDay(inDays(now, days))}</span>
                    </DropdownMenuItem>
                ))}
                {children && <DropdownMenuSeparator />}
                {children}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
