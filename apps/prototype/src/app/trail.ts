/*
 * The addresses of this visit by their place in the history. A record uses it to go back to the list it was opened
 * from: the same entry of the history, so that filters and scroll position return as well.
 */
const trail: string[] = [];

export function arriveInTrail(index: number, href: string) {
    trail[index] = href;
}

/** The nearest entry before `here` that `fits`, and how many steps back it is. */
export function backTo(here: number, fits: (href: string) => boolean): { href: string; steps: number } | null {
    for (let index = here - 1; index >= 0; index -= 1) {
        const href = trail[index];
        if (href && fits(href)) return { href, steps: here - index };
    }
    return null;
}
