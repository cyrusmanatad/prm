import { useRef } from 'react';

/**
 * A menu, sheet or dialog gives the focus back to the control that opened it. After something inside it led to another
 * address, the focus belongs to the new page instead. A link to the current page leads nowhere, so the control gets it.
 */
export function useLeavingLayer() {
    const from = useRef<string>(undefined);
    return {
        /** Something was chosen that may lead away. */
        onLeave: () => {
            from.current = window.location.href;
        },
        // It runs after the layer has closed, and by then the address has changed if it ever does.
        onCloseAutoFocus: (event: Event) => {
            if (from.current !== undefined && from.current !== window.location.href) event.preventDefault();
            from.current = undefined;
        },
    };
}
