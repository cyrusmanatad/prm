import { useRouter } from '@tanstack/react-router';
import type { ComponentProps } from 'react';

/** A link inside the prototype. The address already carries the view, so it goes to the history as it is. */
export function AppLink({ href, onClick, ...props }: ComponentProps<'a'> & { href: string }) {
    const { history } = useRouter();
    return (
        <a
            href={href}
            onClick={(event) => {
                onClick?.(event);
                const opensElsewhere =
                    event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
                if (event.defaultPrevented || opensElsewhere) return;
                event.preventDefault();
                history.push(href);
            }}
            {...props}
        />
    );
}
