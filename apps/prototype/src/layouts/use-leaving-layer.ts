import { useRef } from 'react';

/**
 * A menu, sheet or dialog gives the focus back to the control that opened it. After a link inside it led to another
 * page, the focus belongs to that page instead.
 */
export function useLeavingLayer() {
    const leaving = useRef(false);
    return {
        onLeave: () => {
            leaving.current = true;
        },
        onCloseAutoFocus: (event: Event) => {
            if (leaving.current) event.preventDefault();
            leaving.current = false;
        },
    };
}
