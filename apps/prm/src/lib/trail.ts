import type { RouterHistory } from '@tanstack/react-router';

/*
 * The addresses of this visit by their place in the history. A page uses it to go back to the one it was opened from:
 * the same entry, so that filters and scroll position return as well. It is only in memory.
 */
const trail: string[] = [];
let here = 0;
/** The page that was left for an earlier one. */
let left: string | null = null;

export function followTrail(history: RouterHistory): void {
    const arrive = () => {
        const { href, state } = history.location;
        const index = state.__TSR_index;
        left = index < here ? (trail[here] ?? null) : null;
        here = index;
        trail[index] = href;
    };
    arrive();
    history.subscribe(arrive);
}

/** The nearest visit of this path before the page that is shown, and how many steps back it is. */
export function visitBefore(path: string): { search: string; steps: number } | null {
    for (let index = here - 1; index >= 0; index -= 1) {
        const [visited, search = ''] = trail[index]?.split('?') ?? [];
        if (visited === path) return { search, steps: here - index };
    }
    return null;
}

/** The path of the page from which the person came back to this one. Null after any other way here. */
export const cameBackFrom = () => left?.split('?')[0] ?? null;
