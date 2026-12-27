import { useEffect, useState } from 'react';

/** True once `active` has lasted a moment, so that quick work does not flicker. */
export function useLate(active: boolean, delay = 150): boolean {
    const [late, setLate] = useState(false);
    useEffect(() => {
        if (!active) return;
        const timer = setTimeout(() => setLate(true), delay);
        return () => {
            clearTimeout(timer);
            setLate(false);
        };
    }, [active, delay]);
    return active && late;
}
