import { useState, useSyncExternalStore } from 'react';

const KEY = 'weavdash.sidebar';
const WIDE = '(min-width: 80rem)';

function subscribe(onChange: () => void) {
    const query = window.matchMedia(WIDE);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
}

/** Storage can be switched off or full. The choice then lasts for this visit. */
function stored(): boolean | undefined {
    try {
        return { wide: true, narrow: false }[localStorage.getItem(KEY) ?? ''];
    } catch {
        return undefined;
    }
}

/** Names beside the icons from 1280 px on and under them below that, until the person chooses. */
export function useSidebar() {
    const roomy = useSyncExternalStore(subscribe, () => window.matchMedia(WIDE).matches);
    const [chosen, setChosen] = useState(stored);
    const expanded = chosen ?? roomy;
    function toggle() {
        setChosen(!expanded);
        try {
            localStorage.setItem(KEY, expanded ? 'narrow' : 'wide');
        } catch {
            // See above.
        }
    }
    return { expanded, toggle };
}
