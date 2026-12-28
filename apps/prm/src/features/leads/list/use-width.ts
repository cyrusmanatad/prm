import { useCallback, useState } from 'react';

/**
 * How wide an element is in whole rem, so that larger text counts as less room. Null until it is measured, which is
 * before anything is shown.
 */
export function useWidth() {
    const [width, setWidth] = useState<number | null>(null);
    const ref = useCallback((element: HTMLElement | null) => {
        if (!element) return;
        const measure = () => {
            const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
            setWidth(Math.floor(element.clientWidth / rem));
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        return () => observer.disconnect();
    }, []);
    return [ref, width] as const;
}
