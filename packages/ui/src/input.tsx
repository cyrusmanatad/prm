import type { ComponentProps } from 'react';
import { cn } from './cn';

/** A text field. Link a label to it, and set `aria-invalid` and `aria-describedby` when its value is refused. */
export function Input({ className, type = 'text', ...props }: ComponentProps<'input'>) {
    return (
        <input
            type={type}
            className={cn(
                // 16px on touch screens, because iOS zooms into smaller fields.
                'block h-control w-full min-w-0 rounded-md border border-border-field bg-surface px-3 text-base text-foreground pointer-fine:text-sm',
                'transition-[border-color,box-shadow] placeholder:text-foreground-muted hover:border-foreground-muted',
                'focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary-soft focus-visible:outline-1 focus-visible:-outline-offset-2 focus-visible:outline-primary',
                'aria-invalid:border-danger-border aria-invalid:focus-visible:ring-danger-soft aria-invalid:focus-visible:outline-danger-border',
                'read-only:border-border-control read-only:bg-background',
                'disabled:cursor-not-allowed disabled:border-border-control disabled:bg-sunken disabled:text-foreground-muted',
                className,
            )}
            {...props}
        />
    );
}
