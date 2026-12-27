import { useRouterState } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { findHeading, useHeading } from './heading';

/**
 * A new page starts at its heading, for the keyboard and for screen readers. The first page starts at the top, and a
 * page that put the focus somewhere itself keeps it. It also catches a focus that got lost, such as after "Try again".
 */
export function usePageFocus() {
    const page = useRouterState({ select: ({ resolvedLocation }) => resolvedLocation?.pathname });
    const heading = useHeading();
    const shown = useRef<string>(undefined);
    useEffect(() => {
        const target = findHeading();
        if (!target || page === undefined) return;
        const before = shown.current;
        shown.current = page;
        if (before === undefined) return;
        const { activeElement: active, body } = document;
        const lost = !active || active === body || active.id === 'main';
        if (!lost && (before === page || active.closest('#main'))) return;
        // A dialog that is open keeps the focus.
        if (active?.closest('[role$="dialog"][data-state="open"]')) return;
        if (!target.hasAttribute('tabindex')) target.tabIndex = -1;
        target.focus({ preventScroll: true });
    }, [page, heading]);
}
