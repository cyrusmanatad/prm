import { useRouterState } from '@tanstack/react-router';
import { useEffect } from 'react';
import { findHeading, useHeading } from './heading';
import { placeOf, type Destination } from './navigation';
import { rememberVisit } from './recent';

/** Remembers the pages of a workspace for the command menu and for the way back to a list. */
export function useVisits(workspaceId: string, destinations: Destination[]) {
    // The current address changes before its page is shown, and on the way through an old link the page is shown first.
    const shown = useRouterState({
        select: ({ location, resolvedLocation }) =>
            location.pathname === resolvedLocation?.pathname ? resolvedLocation : undefined,
    });
    const heading = useHeading();
    const { current, inside } = placeOf(shown?.pathname ?? '', destinations);
    const area = current?.label;
    useEffect(() => {
        // An error in place of a page is no page to go back to. Its heading is in an alert.
        if (!heading || !shown || !area || findHeading()?.closest('[role="alert"]')) return;
        const { pathname: path, href, search } = shown;
        // An old link to the form only leads on to the list.
        if (!path.startsWith(`/w/${workspaceId}/`) || path.endsWith('/new')) return;
        rememberVisit(workspaceId, { path, href, search, label: heading, note: inside ? area : undefined });
    }, [workspaceId, shown, heading, area, inside]);
}
