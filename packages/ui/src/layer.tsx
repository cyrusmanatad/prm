'use client';

import * as Primitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { useRef, type ComponentProps } from 'react';
import { buttonVariants } from './button';
import { cn } from './cn';

/** What a dialog and a sheet share. Not exported from the package. */

/**
 * Dims the page behind a layer. It passes on the ref that the portal gives to its children: without it the portal
 * cannot see the closing animation and removes the element at once.
 *
 * A press on it does not take the focus out of a layer that stays open.
 */
export function Scrim(props: ComponentProps<typeof Primitive.Overlay>) {
    return (
        <Primitive.Overlay
            {...props}
            onMouseDown={(event) => event.preventDefault()}
            className="fixed inset-0 z-50 bg-foreground/45 data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in"
        />
    );
}

/** The control to go back to. A menu item is gone by then, so its place is taken by the button of the menu. */
function returnTarget(element: Element | null): HTMLElement | null {
    const menu = element?.closest('[role="menu"]');
    if (menu) return returnTarget(document.getElementById(menu.getAttribute('aria-labelledby') ?? ''));
    return element instanceof HTMLElement ? element : null;
}

/**
 * The box of a layer, with its close button last, so that the first control of the content gets the focus on opening.
 *
 * Radix returns the focus only to a `DialogTrigger`. A layer opened by state has none, so this remembers what had the
 * focus before. The portal mounts it anew each time the layer opens, so nothing is kept from the last time.
 */
export function LayerContent({
    closeButton = true,
    closeDisabled = false,
    children,
    onFocusCapture,
    onCloseAutoFocus,
    ...props
}: ComponentProps<typeof Primitive.Content> & { closeButton?: boolean; closeDisabled?: boolean }) {
    const entered = useRef(false);
    const opener = useRef<HTMLElement | null>(null);
    return (
        <Primitive.Content
            {...props}
            onFocusCapture={(event) => {
                onFocusCapture?.(event);
                if (entered.current) return;
                entered.current = true;
                opener.current = returnTarget(event.relatedTarget);
            }}
            onCloseAutoFocus={(event) => {
                onCloseAutoFocus?.(event);
                // Otherwise Radix goes on and tries the trigger.
                if (event.defaultPrevented || !opener.current?.isConnected) return;
                event.preventDefault();
                // As Radix does it. A control in a header that stays would otherwise scroll the page behind to the top.
                opener.current.focus({ preventScroll: true });
            }}
        >
            {children}
            {closeButton && (
                <Primitive.Close
                    aria-label="Close"
                    // It keeps the focus, which a disabled button would lose.
                    {...(closeDisabled && { 'aria-disabled': true, onClick: (event) => event.preventDefault() })}
                    className={cn(
                        buttonVariants({ variant: 'ghost', size: 'icon' }),
                        'absolute top-4 right-4',
                        'aria-disabled:cursor-not-allowed aria-disabled:bg-transparent aria-disabled:text-foreground-muted/70',
                    )}
                >
                    <X aria-hidden="true" />
                </Primitive.Close>
            )}
        </Primitive.Content>
    );
}
