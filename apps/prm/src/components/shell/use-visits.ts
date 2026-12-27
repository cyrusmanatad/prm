import { useRouterState } from '@tanstack/react-router';
import { useEffect } from 'react';
import { findHeading, useHeading } from './heading';
import { placeOf, type Destination } from './navigation';
import { rememberVisit } from './recent';

/** Remembers the pages of a workspace for the command menu and for the way back to a list. */
export function useVisits(workspaceId: string, destinations: Destination[]) {
    // Not the current address: that one changes before its page is shown.
    const shown = useRouterState({ select: ({ resolvedLocation }) => resolvedLocation });
    const heading = useHeading();
    const { current, inside } = placeOf(shown?.pathname ?? '', destinations);
    const area = current?.label;
    useEffect(() => {
        // An error in place of a page is no page to go back to. Its heading is in an alert.
        if (!heading || !shown || !area || findHeading()?.closest('[role="alert"]')) return;
        const { pathname: path, href, search } = shown;
        if (!path.startsWith(`/w/${workspaceId}/`)) return;
        rememberVisit(workspaceId, { path, href, search, label: heading, note: inside ? area : undefined });
    }, [workspaceId, shown, heading, area, inside]);
}
