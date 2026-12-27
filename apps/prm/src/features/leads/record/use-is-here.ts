import { useRouter } from '@tanstack/react-router';
import { useCallback, useEffect, useRef } from 'react';

/**
 * Tells whether the person still has this form in front of them, for an answer that comes late. The address counts too:
 * it changes at once, but the old page stays until the code of the next one has loaded.
 */
export function useIsHere(open = true): () => boolean {
    const { history } = useRouter();
    const page = useRef<string | null>(null);
    useEffect(() => {
        page.current = open ? history.location.pathname : null;
        return () => {
            page.current = null;
        };
    }, [open, history]);
    return useCallback(() => page.current === history.location.pathname, [history]);
}
