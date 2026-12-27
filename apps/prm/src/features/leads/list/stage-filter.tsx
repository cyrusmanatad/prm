import { cn } from '@weavdash/ui/cn';
import { Select, SelectItem } from '@weavdash/ui/select';
import { StageMark, stages } from '@weavdash/ui/stage';
import type { LeadList, LeadStage } from '../api/schemas';
import { countOf, totalOf } from './model';

const ALL = 'all';

/** The stages with their numbers: in a row where there is room, otherwise in one field. */
export function StageFilter({
    value,
    counts,
    wide,
    onChange,
}: {
    value: LeadStage | undefined;
    /** Null while the numbers for the other filters are not known. */
    counts: LeadList['stageCounts'] | null;
    wide: boolean;
    onChange: (stage: LeadStage | undefined) => void;
}) {
    const chosen = value ?? ALL;
    const options = [
        { value: ALL, label: 'All', stage: null, count: counts && totalOf(counts) },
        ...stages.map(({ value: stage, label }) => ({
            value: stage,
            label,
            stage,
            count: counts && countOf(counts, stage),
        })),
    ] as const;
    const choose = (option: string) => onChange(options.find(({ value }) => value === option)?.stage ?? undefined);

    if (!wide) {
        return (
            <Select value={chosen} onValueChange={choose} aria-label="Stage">
                {options.map(({ value: option, stage, label, count }) => (
                    <SelectItem key={option} value={option}>
                        {stage ? label : 'All stages'}
                        {count !== null && ` (${count})`}
                    </SelectItem>
                ))}
            </Select>
        );
    }
    return (
        <div role="group" aria-label="Stage" className="flex flex-wrap gap-1 border-b border-border pb-2">
            {options.map(({ value: option, stage, label, count }) => {
                const active = option === chosen;
                return (
                    <button
                        key={option}
                        type="button"
                        aria-pressed={active}
                        onClick={() => choose(option)}
                        className={cn(
                            'flex min-h-control items-center gap-2 rounded-md px-2.5 text-sm font-medium text-foreground-soft transition-colors hover:bg-primary-wash',
                            active && 'bg-primary-soft text-primary forced-colors:underline',
                        )}
                    >
                        {stage && <StageMark stage={stage} />}
                        {label}
                        {/* The width stays while the number is not known, so that the row does not jump. */}
                        <span className={cn('min-w-[1ch] tabular-nums', !active && 'text-foreground-muted')}>
                            {count}
                        </span>
                    </button>
                );
            })}
        </div>
    );
}
