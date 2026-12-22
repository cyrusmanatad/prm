import { useSyncExternalStore } from 'react';

/**
 * Adding a lead and starting onboarding are dialogs over the page that is open, not pages of their own. Every link to
 * such a form opens its dialog instead of leading away. Their addresses still work: they show the list with the dialog.
 */
export type Creating = { kind: 'lead' } | { kind: 'onboarding'; lead?: string };

let open: Creating | null = null;
const listeners = new Set<() => void>();
const set = (next: Creating | null) => {
    open = next;
    listeners.forEach((listener) => listener());
};

/** What a link to a form opens, if it is one of these. A Brand adds neither. */
export function creatingFor(href: string): Creating | null {
    const { pathname, searchParams } = new URL(href, window.location.origin);
    if (/^\/(partner\/leads|professional\/clients)\/new$/.test(pathname)) return { kind: 'lead' };
    if (/^\/(partner|professional)\/onboarding\/new$/.test(pathname)) {
        const lead = searchParams.get('lead');
        return lead ? { kind: 'onboarding', lead } : { kind: 'onboarding' };
    }
    return null;
}

/** After a menu has closed, so that the menu and the dialog do not both claim the focus. */
export const openCreating = (creating: Creating) => requestAnimationFrame(() => set(creating));
export const closeCreating = () => set(null);

export const useCreating = () =>
    useSyncExternalStore(
        (listener) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        () => open,
    );
