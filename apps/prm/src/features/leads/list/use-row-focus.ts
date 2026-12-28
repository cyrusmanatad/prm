import { useEffect, useRef, type FocusEvent, type RefObject } from 'react';

const rowIds = () => [...document.querySelectorAll<HTMLElement>('[data-row]')].map(({ dataset }) => dataset.row!);
/** What a row or a card can have the focus on, besides its link. */
const CONTROLS = ['[data-grip]', '[aria-haspopup]'];

/**
 * Keeps the focus near when what had it goes away: a row that was moved out of the list or deleted, a card that went to
 * another column, or a menu when the role changes. It goes to the same control of that row or to its link, then to the
 * next row that is left, then to the heading. Put the handler on an element around the list. `data-leaves` marks a
 * control that goes away when it is used; the heading follows it.
 */
export function useRowFocus(heading: RefObject<HTMLElement | null>) {
    const last = useRef<{ row: string | null; control: Element; kind: string; isSeen: boolean } | null>(null);
    const shown = useRef<string[]>([]);

    useEffect(() => {
        const before = shown.current;
        shown.current = rowIds();
        if (!last.current || last.current.control.isConnected) return;
        const { row, kind, isSeen } = last.current;
        last.current = null;
        if (document.activeElement !== document.body) return;
        const next = row && [row, ...before.slice(before.indexOf(row) + 1)].find((id) => shown.current.includes(id));
        const place = next ? document.querySelector<HTMLElement>(`[data-row="${next}"]`) : null;
        const same = next === row ? place?.querySelector<HTMLElement>(kind) : null;
        const target = place ? (same ?? place.querySelector<HTMLElement>('a')) : heading.current;
        // Whoever uses the keyboard has to see the card in its new column. For the mouse the page stays where it is.
        target?.focus({ preventScroll: next !== row || !isSeen });
    });

    return ({ target }: FocusEvent) => {
        // A menu stands outside the row that it belongs to, and React still tells of its focus here.
        const menuOf = target.closest<HTMLElement>('[data-menu-of]')?.dataset.menuOf;
        const row = menuOf ? document.querySelector(`[data-row="${menuOf}"]`) : target.closest('[data-row]');
        const control = menuOf ? row?.querySelector('[aria-haspopup]') : target;
        const id = (row as HTMLElement | null)?.dataset.row ?? null;
        last.current =
            control && (id || control.matches('[data-leaves]'))
                ? {
                      row: id,
                      control,
                      kind: CONTROLS.find((kind) => control.matches(kind)) ?? 'a',
                      isSeen: target.matches(':focus-visible'),
                  }
                : null;
    };
}
