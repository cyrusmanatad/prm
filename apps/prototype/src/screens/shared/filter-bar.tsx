import { cn } from '@weavdash/ui/cn';
import { Select, SelectItem } from '@weavdash/ui/select';

export interface FilterOption {
    value: string;
    label: string;
    count: number;
}

/** A filter with the number of rows behind each choice: in a row where there is room, otherwise in one field. */
export function FilterBar({
    label,
    value,
    options,
    wide,
    onChange,
}: {
    label: string;
    value: string;
    options: FilterOption[];
    wide: boolean;
    onChange: (value: string) => void;
}) {
    if (!wide) {
        return (
            <Select value={value} onValueChange={onChange} aria-label={label}>
                {options.map(({ value: option, label: name, count }) => (
                    <SelectItem key={option} value={option}>
                        {name} ({count})
                    </SelectItem>
                ))}
            </Select>
        );
    }
    return (
        <div role="group" aria-label={label} className="flex flex-wrap gap-1 border-b border-border pb-2">
            {options.map(({ value: option, label: name, count }) => {
                const active = option === value;
                return (
                    <button
                        key={option}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onChange(option)}
                        className={cn(
                            'flex min-h-control items-center gap-2 rounded-md px-2.5 text-sm font-medium text-foreground-soft transition-colors hover:bg-primary-wash',
                            active && 'bg-primary-soft text-primary forced-colors:underline',
                        )}
                    >
                        {name}
                        <span className={cn('tabular-nums', !active && 'text-foreground-muted')}>{count}</span>
                    </button>
                );
            })}
        </div>
    );
}
