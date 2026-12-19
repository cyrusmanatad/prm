'use client';

import * as Primitive from '@radix-ui/react-checkbox';
import { Check, Minus } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from './cn';

/**
 * On or off, or `"indeterminate"` when it stands for several of which only some are on. Use `CheckboxField` for one with
 * a visible label, and `aria-label` where there is no room for one, such as in a row of a table.
 *
 * The whole square reacts, not only the box that is drawn.
 */
export function Checkbox({ className, ...props }: ComponentProps<typeof Primitive.Root>) {
    return (
        <Primitive.Root
            className={cn('group/checkbox grid size-control shrink-0 place-items-center rounded-md', className)}
            {...props}
        >
            <span
                className={cn(
                    'grid size-5 place-items-center rounded-sm border border-border-field bg-surface text-primary-foreground transition-colors',
                    'group-hover/checkbox:border-foreground-muted group-aria-invalid/checkbox:border-danger-border',
                    'group-data-[state=checked]/checkbox:border-primary group-data-[state=checked]/checkbox:bg-primary',
                    'group-data-[state=indeterminate]/checkbox:border-primary group-data-[state=indeterminate]/checkbox:bg-primary',
                    'group-data-disabled/checkbox:border-border-control! group-data-disabled/checkbox:bg-sunken! group-data-disabled/checkbox:text-foreground-muted',
                )}
            >
                <Primitive.Indicator className="group/mark">
                    <Check
                        aria-hidden="true"
                        strokeWidth={3}
                        className="size-3.5 group-data-[state=indeterminate]/mark:hidden"
                    />
                    <Minus
                        aria-hidden="true"
                        strokeWidth={3}
                        className="hidden size-3.5 group-data-[state=indeterminate]/mark:block"
                    />
                </Primitive.Indicator>
            </span>
        </Primitive.Root>
    );
}
