import { useEffect } from 'react';

/*
 * The server sends a new link once, with the answer to the write that made it. Here it waits for the page that shows
 * it, and is forgotten when another page of the workspace is opened.
 */
let fresh: { id: string; link: string } | null = null;
let number = 0;

/** An address that looks like those of the product and leads nowhere. */
export function keepFreshLink(id: string, kind = 'onboarding'): string {
    number += 1;
    const token = Array.from({ length: 24 }, (_, at) => ((at * 7 + number * 11 + id.length) % 36).toString(36)).join(
        '',
    );
    fresh = { id, link: `https://weavdash.example/${kind}#token=${token}` };
    return fresh.link;
}

export const freshLinkOf = (id: string) => (fresh?.id === id ? fresh.link : undefined);

/** For the pages that a person goes on to: the link is gone then, as in the product. */
export function useForgetFreshLink() {
    useEffect(() => {
        fresh = null;
    }, []);
}
