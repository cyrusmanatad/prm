import { useRouter } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { leadSearch } from '../lib/search';

const PAUSE = 250;

/**
 * The text of the search field. The address follows after a pause, without the spaces around the text. Any other
 * change of the address, such as Back or "Clear", cancels a search that still waits and restores the text.
 */
export function useSearchText(value: string, onSearch: (q: string) => void) {
    const { history, options } = useRouter();
    const [text, setText] = useState(value);
    /** The search in the address, known before the page is drawn for it. */
    const address = useRef(value);
    /** Given to the address, but not in it yet. */
    const sent = useRef<string[]>([]);
    const latest = useRef(onSearch);
    useEffect(() => {
        latest.current = onSearch;
    });

    useEffect(() => {
        const page = history.location.pathname;
        return history.subscribe(({ location }) => {
            if (location.pathname === page) {
                const q = leadSearch.parse(options.parseSearch?.(location.search) ?? {}).q ?? '';
                const own = sent.current.indexOf(q);
                const isOwn = own >= 0 && q !== address.current;
                address.current = q;
                sent.current = isOwn ? sent.current.slice(own + 1) : [];
                // What comes from here must not undo what was typed since.
                if (isOwn) return;
            }
            setText(address.current);
        });
    }, [history, options]);

    useEffect(() => {
        const timer = setTimeout(() => {
            const q = text.trim();
            if (q === address.current) return;
            sent.current.push(q);
            latest.current(q);
        }, PAUSE);
        return () => clearTimeout(timer);
    }, [text]);

    return [text, setText] as const;
}
