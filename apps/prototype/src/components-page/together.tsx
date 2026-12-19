import { Badge } from '@weavdash/ui/badge';
import { Button } from '@weavdash/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@weavdash/ui/dropdown-menu';
import { Stage, type StageValue } from '@weavdash/ui/stage';
import { Clock, Ellipsis } from 'lucide-react';
import { Section } from './section';

const ROWS: { brand: string; next: string; stage: StageValue; amount: string; due?: string; action: string }[] = [
    {
        brand: 'Fern & Field',
        next: 'Ines asked for dates in March',
        stage: 'negotiating',
        amount: '€1,450.00',
        due: 'Due today',
        action: 'Reply',
    },
    {
        brand: 'Harbour Lane Coffee',
        next: 'Two documents to check',
        stage: 'onboarded',
        amount: '€3,200.00',
        action: 'Review',
    },
    {
        brand: 'Northlight Cameras',
        next: 'No answer for 9 days',
        stage: 'pitched',
        amount: '€640.00',
        action: 'Follow up',
    },
];

/** Not a product screen: it only shows how the parts look beside each other. */
export function Together() {
    return (
        <Section
            id="together"
            title="Together"
            text="Rows before cards: one object, quiet lines between its rows, and one clear next step. The brands are invented."
        >
            <div className="overflow-hidden rounded-lg border border-border bg-surface">
                <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-border px-5 py-4 sm:px-6">
                    <h3 className="text-lg">Waiting for you</h3>
                    <Button>Add lead</Button>
                </div>
                <ul>
                    {ROWS.map(({ brand, next, stage, amount, due, action }) => (
                        <li
                            key={brand}
                            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-2 border-b border-border-subtle px-5 py-4 last:border-b-0 sm:px-6 lg:grid-cols-[minmax(0,1fr)_9rem_6rem_10rem]"
                        >
                            <div className="col-span-2 min-w-0 lg:col-span-1">
                                <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                    <span className="font-semibold">{brand}</span>
                                    {due && (
                                        <Badge variant="warning">
                                            <Clock aria-hidden="true" />
                                            {due}
                                        </Badge>
                                    )}
                                </p>
                                <p className="mt-0.5 text-sm text-foreground-soft">{next}</p>
                            </div>
                            <span className="row-start-3 text-sm font-semibold tabular-nums lg:order-2 lg:row-auto lg:text-right">
                                {amount}
                            </span>
                            <Stage stage={stage} className="row-start-2 lg:order-1 lg:row-auto" />
                            <div className="row-span-2 row-start-2 flex justify-end gap-1 lg:order-3 lg:row-auto">
                                <Button variant="secondary" aria-label={`${action}: ${brand}`}>
                                    {action}
                                </Button>
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <Button variant="ghost" size="icon" aria-label={`More for ${brand}`}>
                                            <Ellipsis aria-hidden="true" />
                                        </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
                                        <DropdownMenuItem>Set a reminder</DropdownMenuItem>
                                        <DropdownMenuItem>Move to another stage</DropdownMenuItem>
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            </div>
                        </li>
                    ))}
                </ul>
            </div>
        </Section>
    );
}
