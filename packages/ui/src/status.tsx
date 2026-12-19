'use client';

import { useEffect, useState } from 'react';

/**
 * Tells screen readers what everyone else sees: that work is running ("Saving…") and how it ended ("Saved"). It shows
 * nothing itself. Keep one in place for each part that can change, and change its text.
 *
 * The text comes a moment later, because a region that arrives together with its text is often not read out, and so that
 * work that ends at once is not announced. While a dialog or sheet is open only a `Status` inside it is heard. For a
 * failure use `Notice`.
 */
export function Status({ children = '' }: { children?: string }) {
    const [text, setText] = useState('');
    useEffect(() => {
        const timer = setTimeout(() => setText(children), 150);
        return () => clearTimeout(timer);
    }, [children]);
    return (
        <span role="status" className="sr-only">
            {text}
        </span>
    );
}
