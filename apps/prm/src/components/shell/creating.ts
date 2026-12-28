import { useSyncExternalStore } from 'react';

/**
 * Adding a lead is a dialog over the page that is open, and no page of its own. Links to the form have an address all
 * the same: another tab, or an old link, then shows the list with the dialog over it.
 */
export interface Creating {
    /** The page that it was opened over. Another page closes it. */
    page: string;
}

let open: Creating | null = null;
const listeners = new Set<() => void>();
const change = (next: Creating | null) => {
    open = next;
    listeners.forEach((listener) => listener());
};

export const isCreating = (creating: Creating | null) => creating !== null && creating === open;

/** A dialog that is open stays as it is, with what is typed or being saved in it. */
export const startCreating = () => {
    if (!open) change({ page: window.location.pathname });
};
export const stopCreating = () => {
    if (open) change(null);
};

export const useCreating = () =>
    useSyncExternalStore(
        (listener) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        () => open,
    );
