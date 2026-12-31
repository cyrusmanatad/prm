import { useEffect, useRef, useState, type FocusEvent, type RefObject } from 'react';
import { cameBackFrom } from '../../../lib/trail';

const rowIds = () => [...document.querySelectorAll<HTMLElement>('[data-row]')].map(({ dataset }) => dataset.row!);
const controlOf = (row: string, kind: string) => {
    const place = document.querySelector<HTMLElement>(`[data-row="${row}"]`);
    return place?.querySelector<HTMLElement>(kind) ?? place?.querySelector<HTMLElement>('a') ?? null;
};
/** What stands above and below the page, in pixels, can cover a lead. */
const EDGE = 80;
/** With the page following it. WebKit does not always scroll for the focus alone. */
function focusInView(target: HTMLElement | null, edge = EDGE) {
    if (!target) return;
    target.focus({ preventScroll: true });
    const { top, bottom } = target.getBoundingClientRect();
    if (top < edge || bottom > window.innerHeight - edge) target.scrollIntoView({ block: 'center' });
}
/** What a row or a card can have the focus on, besides its link. */
const CONTROLS = ['[data-grip]', '[aria-haspopup]'];

/**
 * Keeps the focus near when what had it goes away: a row that was moved out of the list or deleted, a card that went to
 * another column, or a menu when the role changes. It goes to the same control of that row or to its link, then to the
 * next row that is left, then to the heading. If the move is refused and the row comes back, the focus does too.
 * Whoever comes back from a lead finds the focus on it. Put the handler on an element around the list. `data-leaves`
 * marks a control that goes away when it is used; the heading follows it.
 */
export function useRowFocus(
    heading: RefObject<HTMLElement | null>,
    {
        isSaving,
        isReading,
        path,
    }: {
        /** A lead is on its way to another stage. */
        isSaving: boolean;
        /** The lists are being read, so a lead that was just added can still come. */
        isReading: boolean;
        /** The address of the list. The page of a lead has its id behind it. */
        path: string;
    },
) {
    const last = useRef<{ row: string | null; control: Element; kind: string } | null>(null);
    const shown = useRef<string[]>([]);
    /** What has the focus of a row that left with its move. */
    const lent = useRef<{ row: string; kind: string; to: Element } | null>(null);
    const [opened] = useState(() => {
        const from = cameBackFrom();
        return from?.startsWith(`${path}/`) ? from.slice(path.length + 1) : null;
    });
    const wanted = useRef(opened);

    useEffect(() => {
        const before = shown.current;
        shown.current = rowIds();
        const { activeElement: active, body } = document;

        if (wanted.current && shown.current.length) {
            const target = controlOf(wanted.current, 'a');
            // The page itself puts the focus on the heading, and the place it was left at counts.
            const isFree = active === body || active === heading.current;
            if (target || !isReading || !isFree) wanted.current = null;
            if (isFree) focusInView(target, 0);
        }

        const { row: owner, kind: part, to } = lent.current ?? {};
        if (owner && shown.current.includes(owner)) {
            lent.current = null;
            if (active === to) focusInView(controlOf(owner, part!));
        } else if (!isSaving) lent.current = null;

        if (!last.current || last.current.control.isConnected) return;
        const { row, kind } = last.current;
        last.current = null;
        if (active !== body) return;
        const next = row && [row, ...before.slice(before.indexOf(row) + 1)].find((id) => shown.current.includes(id));
        const target = next ? controlOf(next, next === row ? kind : 'a') : heading.current;
        // The page follows the lead, but it does not go to another one.
        if (row && next === row) focusInView(target);
        else target?.focus({ preventScroll: true });
        if (row && next !== row && isSaving && target) lent.current = { row, kind, to: target };
    });

    return ({ target }: FocusEvent) => {
        // A menu stands outside the row that it belongs to, and React still tells of its focus here.
        const menuOf = target.closest<HTMLElement>('[data-menu-of]')?.dataset.menuOf;
        const row = menuOf ? document.querySelector(`[data-row="${menuOf}"]`) : target.closest('[data-row]');
        const control = menuOf ? row?.querySelector('[aria-haspopup]') : target;
        const id = (row as HTMLElement | null)?.dataset.row ?? null;
        last.current =
            control && (id || control.matches('[data-leaves]'))
                ? { row: id, control, kind: CONTROLS.find((kind) => control.matches(kind)) ?? 'a' }
                : null;
    };
}
