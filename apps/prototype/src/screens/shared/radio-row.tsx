import { cn } from '@weavdash/ui/cn';
import type { LucideIcon } from 'lucide-react';
import { useId } from 'react';

/** Radio buttons that look like buttons, for a few short choices. */
export function RadioRow<Value extends string>({
    legend,
    quiet,
    value,
    options,
    onChange,
}: {
    legend: string;
    /** The legend is only for screen readers, where the choices say enough. */
    quiet?: boolean;
    value: Value;
    options: { value: Value; label: string; Icon?: LucideIcon }[];
    onChange: (value: Value) => void;
}) {
    const name = useId();
    return (
        <fieldset className="min-w-0">
            <legend className={quiet ? 'sr-only' : 'mb-1.5 text-sm font-semibold'}>{legend}</legend>
            <div className="flex flex-wrap gap-1.5">
                {options.map(({ value: option, label, Icon }) => (
                    <label
                        key={option}
                        className={cn(
                            'flex min-h-control cursor-pointer items-center gap-2 rounded-md border border-border-control px-3 text-sm font-medium text-foreground-soft transition-colors hover:border-border-field',
                            'has-checked:border-primary has-checked:bg-primary-soft has-checked:text-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring',
                            'forced-colors:has-checked:outline-2',
                        )}
                    >
                        <input
                            type="radio"
                            name={name}
                            value={option}
                            checked={option === value}
                            onChange={() => onChange(option)}
                            className="sr-only"
                        />
                        {Icon && <Icon aria-hidden="true" className="size-4" />}
                        {label}
                    </label>
                ))}
            </div>
        </fieldset>
    );
}
