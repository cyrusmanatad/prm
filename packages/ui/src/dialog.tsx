'use client';

import * as Primitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ComponentProps } from 'react';
import { buttonVariants } from './button';
import { cn } from './cn';

export const Dialog = Primitive.Root;
export const DialogTrigger = Primitive.Trigger;
export const DialogClose = Primitive.Close;

/** Dims the page behind a dialog or a sheet. */
export function Scrim() {
    return (
        <Primitive.Overlay className="fixed inset-0 z-50 bg-foreground/45 data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in" />
    );
}

/** Comes last in its layer, so that the first control of the content gets the focus on opening. */
export function CloseButton() {
    return (
        <Primitive.Close
            aria-label="Close"
            className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'absolute top-4 right-4')}
        >
            <X aria-hidden="true" />
        </Primitive.Close>
    );
}

/**
 * For a decision. It needs a `DialogTitle`. Escape, the scrim and Close dismiss it, and the focus returns to the
 * control that opened it. In a confirmation, put Cancel first so that it gets the focus.
 */
export function DialogContent({ className, children, ...props }: ComponentProps<typeof Primitive.Content>) {
    return (
        <Primitive.Portal>
            <Scrim />
            <Primitive.Content
                className={cn(
                    'fixed inset-0 z-50 m-auto flex h-fit max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg flex-col gap-6 overflow-y-auto overscroll-contain',
                    'rounded-lg border border-border bg-surface p-6 text-foreground shadow-float',
                    'data-[state=closed]:animate-fade-out data-[state=open]:animate-rise-in',
                    className,
                )}
                {...props}
            >
                {children}
                <CloseButton />
            </Primitive.Content>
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
    return <div className={cn('flex flex-col gap-2 sm:flex-row sm:justify-end', className)} {...props} />;
}
