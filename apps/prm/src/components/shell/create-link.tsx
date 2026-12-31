import { Link } from '@tanstack/react-router';
import type { ComponentProps, MouseEvent } from 'react';
import { startCreating } from './creating';

/** Leads to the form that adds a lead: a dialog over this page. In another tab it opens over the list. */
export function CreateLink({
    workspaceId,
    start = startCreating,
    ...props
}: Omit<ComponentProps<'a'>, 'href'> & {
    workspaceId: string;
    /** Opens the dialog. A menu does it once it is closed. */
    start?: () => void;
}) {
    return (
        <Link
            {...props}
            to="/w/$workspaceId/leads/new"
            params={{ workspaceId }}
            onClick={(event: MouseEvent<HTMLAnchorElement>) => {
                props.onClick?.(event);
                if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                start();
            }}
        />
    );
}
