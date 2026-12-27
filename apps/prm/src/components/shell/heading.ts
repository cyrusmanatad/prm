import { useSyncExternalStore } from 'react';

/** Every screen has one h1 inside `#main`. An error in place of a page has one too. */
export const findHeading = () => document.querySelector<HTMLElement>('#main h1');

function subscribe(onChange: () => void) {
    const observer = new MutationObserver(onChange);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
}

/**
 * The name of the page, as its heading says it. Title, page bar and recent pages use it, so that a record that loads
 * late names itself in one place. Empty while nothing is there.
 */
export const useHeading = () => useSyncExternalStore(subscribe, () => findHeading()?.textContent.trim() ?? '');
