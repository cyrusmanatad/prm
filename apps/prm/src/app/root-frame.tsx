import { Outlet, useLocation } from '@tanstack/react-router';
import { useEffect, useLayoutEffect } from 'react';
import { useHeading } from '../components/shell/heading';
import { usePageFocus } from '../components/shell/use-page-focus';
import { workspaceInAddress } from '../lib/session/address';
import { useSession } from '../lib/session/context';

/** Keeps title, focus and accent of the document in step with the page and the person. */
export function RootFrame() {
    const session = useSession();
    const { user, workspaces } = session.status === 'signed_in' ? session : { user: null, workspaces: [] };
    // The one of the address: during a switch, and after a refused one, the session still has another.
    const id = useLocation({ select: ({ pathname }) => workspaceInAddress(pathname) });
    const workspace = workspaces.find((listed) => listed.id === id);
    const heading = useHeading();
    usePageFocus();

    const title = [heading, workspace?.name, 'WeavDash'].filter(Boolean).join(' · ');
    useEffect(() => {
        document.title = title;
    }, [title]);

    const appearance = user?.appearance;
    useLayoutEffect(() => {
        if (appearance) document.documentElement.dataset.appearance = appearance;
        else delete document.documentElement.dataset.appearance;
    }, [appearance]);
    return <Outlet />;
}
