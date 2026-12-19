'use client';

import * as Primitive from '@radix-ui/react-dialog';
import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from './cn';
import { LayerContent, Scrim } from './layer';

export const Sheet = Primitive.Root;
export const SheetTrigger = Primitive.Trigger;
export const SheetClose = Primitive.Close;

const sheetVariants = cva(
    [
        // The body scrolls. If the screen is too low to leave it some room, the whole sheet scrolls instead.
        'fixed z-50 flex flex-col overflow-y-auto overscroll-contain border-border bg-surface text-foreground shadow-float',
        'data-[state=closed]:animate-slide-out data-[state=open]:animate-slide-in',
    ],
    {
        variants: {
            side: {
                /** A record beside its list. Full width on a phone. */
                right: 'inset-y-0 right-0 w-full max-w-md [--sheet-x:100%] [--sheet-body:10rem] sm:border-l',
                /** Navigation. */
                left: 'inset-y-0 left-0 w-[calc(100%-3.5rem)] max-w-xs border-r [--sheet-body:10rem] [--sheet-x:-100%]',
                /** A short choice on a phone. */
                bottom: 'inset-x-0 bottom-0 mx-auto max-h-[85dvh] max-w-lg rounded-t-lg border border-b-0 [--sheet-body:4rem] [--sheet-y:100%]',
            },
        },
        defaultVariants: { side: 'right' },
    },
);

/** For a short edit or a quick look without leaving the page. It needs a `SheetTitle`. Focus: see `DialogContent`. */
export function SheetContent({
    side,
    className,
    children,
    ...props
}: ComponentProps<typeof Primitive.Content> & VariantProps<typeof sheetVariants>) {
    return (
        <Primitive.Portal>
            <Scrim />
            <LayerContent className={cn(sheetVariants({ side }), className)} {...props}>
                {children}
            </LayerContent>
        </Primitive.Portal>
    );
}

export function SheetHeader({ className, ...props }: ComponentProps<'div'>) {
    return (
        <div
            className={cn(
                'flex min-h-17 shrink-0 flex-col justify-center gap-1 border-b border-border py-4 pr-18 pl-6 wrap-anywhere',
                className,
            )}
            {...props}
        />
    );
}

export function SheetTitle(props: ComponentProps<typeof Primitive.Title>) {
    return <Primitive.Title {...props} />;
}

export function SheetDescription({ className, ...props }: ComponentProps<typeof Primitive.Description>) {
    return <Primitive.Description className={cn('text-sm text-foreground-soft', className)} {...props} />;
}

/** The part that scrolls. */
export function SheetBody({ className, ...props }: ComponentProps<'div'>) {
    return (
        <div
            className={cn('min-h-(--sheet-body) flex-1 overflow-y-auto overscroll-contain p-6', className)}
            {...props}
        />
    );
}

export function SheetFooter({ className, ...props }: ComponentProps<'div'>) {
    return (
        <div
            className={cn('flex shrink-0 flex-wrap justify-end gap-2 border-t border-border px-6 py-4', className)}
            {...props}
        />
    );
}
