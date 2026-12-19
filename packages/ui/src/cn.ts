import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/** tailwind-merge has to know the names that tokens.css adds to Tailwind's own. */
const merge = extendTailwindMerge({
    extend: { theme: { spacing: ['control'], shadow: ['float'], animate: ['fade-in', 'rise-in', 'slide-in'] } },
});

/** Joins class names. Of two that set the same property, the later one stays. */
export function cn(...classes: ClassValue[]) {
    return merge(clsx(classes));
}
