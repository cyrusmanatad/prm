import { Button } from '@weavdash/ui/button';
import { Select, SelectItem } from '@weavdash/ui/select';
import { StageMark, stages } from '@weavdash/ui/stage';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { LeadList, LeadStage } from '../api/schemas';
import { countOf } from './model';

/** One stage of the board at a time, with the way to its neighbours. */
export function StageSteps({
    value,
    counts,
    onChange,
    onAll,
}: {
    value: LeadStage;
    /** Null while the numbers for the other filters are not known. */
    counts: LeadList['stageCounts'] | null;
    onChange: (stage: LeadStage) => void;
    /** The way back to all stages, if there is room for them. */
    onAll?: () => void;
}) {
    const index = stages.findIndex((stage) => stage.value === value);
    const step = (by: number, text: string, Icon: typeof ChevronLeft) => {
        const stage = stages[index + by];
        return (
            <Button
                variant="secondary"
                size="icon"
                aria-label={stage ? `${text}: ${stage.label}` : text}
                // Stays in place with the focus at the end of the row.
                aria-disabled={!stage}
                onClick={() => stage && onChange(stage.value)}
                className="aria-disabled:cursor-not-allowed aria-disabled:border-transparent aria-disabled:bg-sunken aria-disabled:text-foreground-muted"
            >
                <Icon aria-hidden="true" />
            </Button>
        );
    };
    return (
        <div className="flex items-center gap-2">
            {step(-1, 'Previous stage', ChevronLeft)}
            <Select
                value={value}
                onValueChange={(chosen) => {
                    const stage = stages.find((option) => option.value === chosen);
                    if (stage) onChange(stage.value);
                }}
                aria-label="Stage"
                className="w-auto min-w-0 flex-1 font-semibold sm:max-w-64"
            >
                {stages.map(({ value: stage, label }) => (
                    <SelectItem key={stage} value={stage}>
                        <span className="inline-flex items-center gap-2">
                            <StageMark stage={stage} />
                            {label}
                            {counts && ` (${countOf(counts, stage)})`}
                        </span>
                    </SelectItem>
                ))}
            </Select>
            {step(1, 'Next stage', ChevronRight)}
            {onAll && (
                <Button variant="ghost" data-leaves="" onClick={onAll}>
                    All stages
                </Button>
            )}
        </div>
    );
}
