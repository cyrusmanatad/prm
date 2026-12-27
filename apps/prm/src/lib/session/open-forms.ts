import { useLayoutEffect } from 'react';

const open = new Set<symbol>();

/**
 * Keeps the page of an open form when only the role changes, so that what was typed is not lost. Everything else of the
 * old role is gone: the page has to read its data again, and until then the form must not be saved. Use it only on a
 * page that can wait for its data while the form stays.
 */
export function useKeepForm(isOpen: boolean): void {
    useLayoutEffect(() => {
        if (!isOpen) return;
        const form = Symbol();
        open.add(form);
        return () => void open.delete(form);
    }, [isOpen]);
}

export const hasOpenForm = () => open.size > 0;
