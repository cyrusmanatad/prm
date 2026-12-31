'use client';

import * as Primitive from '@radix-ui/react-dialog';
import type { ComponentProps } from 'react';
import { cn } from './cn';
import { LayerContent, Scrim } from './layer';

export const Dialog = Primitive.Root;
export const DialogTrigger = Primitive.Trigger;
export const DialogClose = Primitive.Close;

/**
 * For a decision. It needs a `DialogTitle`. Escape, the scrim and Close dismiss it. Put content that may be long in a
 * `DialogBody`. To confirm something that destroys a record or ends access, use `ConfirmDialog`.
 *
 * The focus then returns to the control that opened it, also without a `DialogTrigger` and from a menu item, where it
 * goes to the button of the menu. If that control is gone, such as after deleting its row, or should not get the focus,
 * move the focus yourself in `onCloseAutoFocus` and call `event.preventDefault()`.
 */
export function DialogContent({
    className,
    children,
    ...props
}: ComponentProps<typeof Primitive.Content> & {
    /** Set it to false only if another button does the same, such as Cancel. */
    closeButton?: boolean;
    /** Close is shown, and does nothing, while a save runs. Keep the dialog open in `onOpenChange` as well. */
    closeDisabled?: boolean;
}) {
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
    return <div className={cn('flex shrink-0 flex-col gap-2 pr-12 wrap-anywhere', className)} {...props} />;
}

export function DialogTitle(props: ComponentProps<typeof Primitive.Title>) {
    return <Primitive.Title {...props} />;
}

export function DialogDescription({ className, ...props }: ComponentProps<typeof Primitive.Description>) {
    return <Primitive.Description className={cn('text-sm text-foreground-soft', className)} {...props} />;
}

/**
 * The part that scrolls when the dialog is higher than the screen; the title, Close and the actions stay in place. On
 * a very low screen, where too little of it would be left, the whole dialog scrolls instead.
 *
 * If it holds only text, give it `tabIndex={0}`, `role="region"` and a name, so that the arrow keys scroll it.
 */
export function DialogBody({ className, ...props }: ComponentProps<'div'>) {
    return (
        <div
            className={cn(
                'scroll-lines -mx-6 min-h-32 overflow-y-auto overscroll-contain px-6 py-1 -outline-offset-2',
                className,
            )}
            {...props}
        />
    );
}

/** Actions. They are side by side, and stacked at full width on a phone. */
export function DialogFooter({ className, ...props }: ComponentProps<'div'>) {
    return (
        <div
            className={cn('flex shrink-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end', className)}
            {...props}
        />
    );
}
