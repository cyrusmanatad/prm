import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from './cn';

const badgeVariants = cva(
    'inline-flex max-w-full items-center gap-1.5 rounded-sm px-2 py-0.5 text-xs font-semibold [&_svg]:size-3 [&_svg]:shrink-0',
    {
        variants: {
            variant: {
                neutral: 'bg-sunken text-foreground-soft',
                accent: 'bg-primary-soft text-primary',
                success: 'bg-success-soft text-success',
                warning: 'bg-warning-soft text-warning',
                danger: 'bg-danger-soft text-danger',
            },
        },
        defaultVariants: { variant: 'neutral' },
    },
);

/** A short state, in words. For the stage of a lead, use `Stage`. */
export function Badge({ variant, className, ...props }: ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
    return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
