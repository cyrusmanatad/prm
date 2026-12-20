import { useEffect } from 'react';

/**
 * Lets the browser ask before the tab is closed or loaded again while something typed is not saved. Another page of the
 * app needs no question: what was typed waits there.
 */
export function useUnsaved(unsaved: boolean) {
    useEffect(() => {
        if (!unsaved) return;
        const ask = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener('beforeunload', ask);
        return () => window.removeEventListener('beforeunload', ask);
    }, [unsaved]);
}
