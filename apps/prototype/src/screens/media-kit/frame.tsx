import { cn } from '@weavdash/ui/cn';
import { useCallback, useState, type ComponentProps } from 'react';
import { KitView } from './view';

/** The page drawn as wide as on a computer and made smaller to fit, so that it is laid out as a visitor gets it. */
export function ScaledKit({
    width,
    height,
    className,
    ...view
}: ComponentProps<typeof KitView> & {
    /** The width of the screen that is shown, in pixels. */
    width: number;
    /** Cuts the page off, for a small picture of it. */
    height?: string;
    className?: string;
}) {
    const [scale, setScale] = useState(0);
    const ref = useCallback(
        (element: HTMLElement | null) => {
            if (!element) return;
            const observer = new ResizeObserver(() => setScale(Math.min(1, element.clientWidth / width)));
            observer.observe(element);
            return () => observer.disconnect();
        },
        [width],
    );
    return (
        <div ref={ref} className={cn('overflow-hidden', className)} style={{ height }}>
            {scale > 0 && (
                <div style={{ width, zoom: scale }} className="mx-auto">
                    <KitView {...view} />
                </div>
            )}
        </div>
    );
}
