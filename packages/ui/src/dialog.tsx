'use client';

import * as Primitive from '@radix-ui/react-dialog';
import type { ComponentProps } from 'react';
import { cn } from './cn';
import { LayerContent, Scrim } from './layer';

export const Dialog = Primitive.Root;
export const DialogTrigger = Primitive.Trigger;
export const DialogClose = Primitive.Close;

/**
 * For a decision. It needs a `DialogTitle`. Escape, the scrim and Close dismiss it. In a confirmation, put Cancel first
 * so that it gets the focus.
 *
 * The focus then returns to the control that opened it, also without a `DialogTrigger` and from a menu item, where it
 * goes to the button of the menu. If that control is gone, such as after deleting its row, or should not get the focus,
 * move the focus yourself in `onCloseAutoFocus` and call `event.preventDefault()`.
 */
export function DialogContent({ className, children, ...props }: ComponentProps<typeof Primitive.Content>) {
    return (
        <Primitive.Portal>
            <Scrim />
            <LayerContent
                className={cn(
                    'fixed inset-0 z-50 m-auto flex h-fit max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg flex-col gap-6 overflow-y-auto overscroll-contain',
                    'rounded-lg border border-border bg-surface p-6 text-foreground shadow-float',
                    'data-[state=closed]:animate-fade-out data-[state=open]:animate-rise-in',
                    className,
                )}
                {...props}
            >
                {children}
            </LayerContent>
        </Primitive.Portal>
    );
}

export function DialogHeader({ className, ...props }: ComponentProps<'div'>) {
    return <div className={cn('flex flex-col gap-2 pr-12', className)} {...props} />;
}

export function DialogTitle(props: ComponentProps<typeof Primitive.Title>) {
    return <Primitive.Title {...props} />;
}

export function DialogDescription({ className, ...props }: ComponentProps<typeof Primitive.Description>) {
    return <Primitive.Description className={cn('text-sm text-foreground-soft', className)} {...props} />;
}

/** Actions. They are side by side, and stacked at full width on a phone. */
export function DialogFooter({ className, ...props }: ComponentProps<'div'>) {
    return <div className={cn('flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end', className)} {...props} />;
}
