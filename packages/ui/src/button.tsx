import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps, MouseEvent } from 'react';
import { cn } from './cn';

export const buttonVariants = cva(
    [
        'relative inline-flex min-h-control max-w-full shrink-0 items-center justify-center gap-2 rounded-md border text-center text-sm font-semibold select-none',
        'transition-colors aria-busy:cursor-progress',
        'disabled:translate-y-0 disabled:cursor-not-allowed disabled:border-transparent disabled:bg-sunken disabled:text-foreground-muted',
        '[&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
    ],
    {
        variants: {
            variant: {
                /** The one main action of a view. */
                primary:
                    'border-transparent bg-primary text-primary-foreground hover:bg-primary-hover active:translate-y-px active:bg-primary-hover',
                /** Any other action. */
                secondary:
                    'border-border-control bg-surface text-foreground hover:border-border-field hover:bg-background active:bg-sunken',
                /** Repeated or minor actions, such as those in a row. */
                ghost: 'border-transparent text-foreground-soft hover:bg-primary-wash hover:text-primary active:bg-primary-soft disabled:bg-transparent disabled:text-foreground-muted/70',
                /** Destroys something or ends access. Ask for confirmation. */
                danger: 'border-transparent bg-danger text-danger-foreground hover:bg-danger-hover active:translate-y-px active:bg-danger-hover',
            },
            size: {
                text: 'px-4 py-1.5',
                /** A square for one icon. */
                icon: 'size-control',
            },
        },
        defaultVariants: { variant: 'primary', size: 'text' },
    },
);

type ButtonProps = ComponentProps<'button'> &
    Pick<VariantProps<typeof buttonVariants>, 'variant'> &
    (
        | { size?: 'text' }
        // An icon alone says nothing to a screen reader.
        | { size: 'icon'; 'aria-label': string }
        | { size: 'icon'; 'aria-labelledby': string }
    ) &
    (
        | {
              /** Gives the look to the single child, such as a link, instead of rendering a button. */
              asChild: true;
              pending?: never;
          }
        | {
              asChild?: false;
              /** Work is running: shows a spinner, in place of a lone icon, keeps the focus and ignores further clicks. */
              pending?: boolean;
          }
    );

const ignore = (event: MouseEvent) => event.preventDefault();

export function Button({ asChild, pending, variant, size, className, children, onClick, type, ...props }: ButtonProps) {
    const classes = cn(buttonVariants({ variant, size }), className);
    if (asChild) {
        return (
            <Slot className={classes} onClick={onClick} {...props}>
                {children}
            </Slot>
        );
    }
    return (
        <button
            type={type ?? 'button'}
            className={classes}
            onClick={pending ? ignore : onClick}
            {...(pending && { 'aria-busy': true, 'aria-disabled': true })}
            {...props}
        >
            {pending && (
                // Drawn, not made of borders: forced colours would close the gap in a ring of borders.
                <svg viewBox="0 0 16 16" aria-hidden="true" className="animate-spin" fill="none">
                    <path d="M8 2a6 6 0 1 0 6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
            )}
            {!(pending && size === 'icon') && children}
        </button>
    );
}
