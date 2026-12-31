import { useRef } from 'react';

/**
 * A menu, sheet or dialog gives the focus back to the control that opened it. After something inside it led to another
 * address, the focus belongs to the new page instead. A link to the current page leads nowhere, so the control gets it.
 */
export function useLeavingLayer() {
    const from = useRef<string>(undefined);
    const next = useRef<{ open: () => void; trigger?: HTMLElement | null }>(undefined);
    return {
        /** Something was chosen that may lead away. */
        onLeave: () => {
            from.current = window.location.href;
        },
        /**
         * Opens another layer after this one. It waits until the control has the focus, to give it back there too. A menu
         * names its `trigger`: Radix would scroll the page to it.
         */
        openNext: (open: () => void, trigger?: HTMLElement | null) => {
            next.current = { open, trigger };
        },
        // It runs after the layer has closed, and by then the address has changed if it ever does.
        onCloseAutoFocus: (event: Event) => {
            if (from.current !== undefined && from.current !== window.location.href) event.preventDefault();
            from.current = undefined;
            if (!next.current) return;
            const { open, trigger } = next.current;
            next.current = undefined;
            if (trigger) {
                event.preventDefault();
                trigger.focus({ preventScroll: true });
            }
            requestAnimationFrame(open);
        },
    };
}
