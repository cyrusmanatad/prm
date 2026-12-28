import { useEffect, useRef, type FocusEvent, type RefObject } from 'react';

const rowIds = () => [...document.querySelectorAll<HTMLElement>('[data-row]')].map(({ dataset }) => dataset.row!);

/**
 * Keeps the focus near when what had it goes away: a row that was moved out of the list or deleted, or its menu when
 * the role changes. It goes to the link of that row, then to the next row that is left, then to the heading. Put the
 * handler on an element around the list.
 */
export function useRowFocus(heading: RefObject<HTMLElement | null>) {
    const last = useRef<{ row: string; control: Element } | null>(null);
    const shown = useRef<string[]>([]);

    useEffect(() => {
        const before = shown.current;
        shown.current = rowIds();
        if (!last.current || last.current.control.isConnected) return;
        const { row } = last.current;
        last.current = null;
        if (document.activeElement !== document.body) return;
        const next = [row, ...before.slice(before.indexOf(row) + 1)].find((id) => shown.current.includes(id));
        const target = next ? document.querySelector<HTMLElement>(`[data-row="${next}"] a`) : heading.current;
        target?.focus({ preventScroll: true });
    });

    return ({ target }: FocusEvent) => {
        // A menu stands outside the row that it belongs to, and React still tells of its focus here.
        const menuOf = target.closest<HTMLElement>('[data-menu-of]')?.dataset.menuOf;
        const row = menuOf ? document.querySelector(`[data-row="${menuOf}"]`) : target.closest('[data-row]');
        const control = menuOf ? row?.querySelector('[aria-haspopup]') : target;
        const id = (row as HTMLElement | null)?.dataset.row;
        last.current = id && control ? { row: id, control } : null;
    };
}
