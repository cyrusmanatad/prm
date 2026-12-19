import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps, MouseEvent } from 'react';
import { cn } from './cn';

export const buttonVariants = cva(
    [
        'relative inline-flex min-h-control shrink-0 items-center justify-center gap-2 rounded-md border text-sm font-semibold select-none',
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
                ghost: 'border-transparent text-foreground-soft hover:bg-primary-wash hover:text-primary active:bg-primary-soft disabled:bg-transparent',
                /** Destroys something or ends access. Ask for confirmation. */
                danger: 'border-transparent bg-danger text-danger-foreground hover:bg-danger-hover active:translate-y-px active:bg-danger-hover',
            },
            size: {
                text: 'px-4 py-1.5',
                /** A square for one icon. Give the button an aria-label. */
                icon: 'size-control',
            },
        },
        defaultVariants: { variant: 'primary', size: 'text' },
    },
);

type ButtonProps = ComponentProps<'button'> &
    Pick<VariantProps<typeof buttonVariants>, 'variant' | 'size'> &
    (
        | {
              /** Gives the look to the single child, such as a link, instead of rendering a button. */
              asChild: true;
              pending?: never;
          }
        | {
              asChild?: false;
              /** Work is running: shows a spinner, keeps the focus and ignores further clicks. */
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
                <span
                    aria-hidden="true"
                    className="size-4 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent"
                />
            )}
            {children}
        </button>
    );
}
