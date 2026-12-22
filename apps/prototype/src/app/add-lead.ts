import { useSyncExternalStore } from 'react';

/**
 * Adding a lead is a dialog over the page that is open, not a page of its own. Every link to the form of a new lead
 * opens it instead of leading away, and `/leads/new` still works as an address: it shows the list with the dialog.
 */
let open = false;
const listeners = new Set<() => void>();
const set = (next: boolean) => {
    open = next;
    listeners.forEach((listener) => listener());
};

/** The address of the form for a new lead or client. A Brand adds no leads. */
export const isAddLead = (href: string) =>
    /^\/(partner\/leads|professional\/clients)\/new$/.test(new URL(href, window.location.origin).pathname);

/** After a menu has closed, so that the menu and the dialog do not both claim the focus. */
export const openAddLead = () => requestAnimationFrame(() => set(true));
export const closeAddLead = () => set(false);

export const useAddLeadOpen = () =>
    useSyncExternalStore(
        (listener) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        () => open,
    );
