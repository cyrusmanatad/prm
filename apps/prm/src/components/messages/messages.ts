import { useSyncExternalStore } from 'react';

export interface Action {
    label: string;
    /** What it is about, for screen readers. The message itself says it to the others. */
    about?: string;
    run: () => void;
}

/** What became of the last action. It floats above the page until it is dismissed or the page is left. */
export interface Message {
    kind: 'done' | 'error' | 'conflict';
    title: string;
    text?: string;
    /** A step that follows, such as Undo. The message goes away first. */
    action?: Action;
}

let current: { message: Message & { id: number }; page: string | null } | null = null;
let last = 0;
let page = '';
const listeners = new Set<() => void>();
const change = (next: typeof current) => {
    current = next;
    listeners.forEach((listener) => listener());
};

/** `stays` keeps the message over the next change of the page, for an action that leads to another one. */
export const showMessage = (message: Message, { stays = false } = {}) =>
    // The same result twice is two messages: each is drawn and read out.
    change({ message: { ...message, id: (last += 1) }, page: stays ? null : page });
export const clearMessage = () => {
    if (current) change(null);
};

/** The frame calls it when another page is shown. */
export function arriveAt(next: string) {
    if (next === page) return;
    page = next;
    if (!current) return;
    change(current.page === null ? { ...current, page: next } : null);
}

export const currentMessage = () => current?.message ?? null;

export const useMessage = () =>
    useSyncExternalStore((listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
    }, currentMessage);
