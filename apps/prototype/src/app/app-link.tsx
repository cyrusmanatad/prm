import { useRouter } from '@tanstack/react-router';
import type { ComponentProps } from 'react';
import { creatingFor, openCreating } from './create-dialog';
import { backTo } from './trail';

/**
 * A link inside the prototype. The address already carries the view, so it goes to the history as it is. `back` makes
 * it return to an earlier visit of the same address, if there was one, with its scroll position.
 */
export function AppLink({ href, back, onClick, ...props }: ComponentProps<'a'> & { href: string; back?: boolean }) {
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
                const creating = creatingFor(href);
                if (creating) {
                    openCreating(creating);
                    return;
                }
                const earlier = back ? backTo(history.location.state.__TSR_index, (visited) => visited === href) : null;
                if (earlier) history.go(-earlier.steps);
                else history.push(href);
            }}
            {...props}
        />
    );
}
