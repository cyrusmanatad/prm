import { useCallback, useState } from 'react';

/** Whether an element is at least this wide, in rem, so that larger text counts as less room. */
export function useWide(rem: number) {
    const [wide, setWide] = useState(() => window.matchMedia('(min-width: 48rem)').matches);
    const ref = useCallback(
        (element: HTMLElement | null) => {
            if (!element) return;
            const measure = () => {
                const size = parseFloat(getComputedStyle(document.documentElement).fontSize);
                setWide(element.clientWidth >= rem * size);
            };
            measure();
            const observer = new ResizeObserver(measure);
            observer.observe(element);
            return () => observer.disconnect();
        },
        [rem],
    );
    return [ref, wide] as const;
}
