import { createRoute, Outlet, useLocation } from '@tanstack/react-router';
import { LoadingRows, PageState } from '@weavdash/ui/page-state';
import { useEffect } from 'react';
import { MessageHost } from '../components/messages/message-host';
import { arriveAt } from '../components/messages/messages';
import { useSession } from '../lib/session/context';
import { rootRoute } from './root';

/**
 * Everything inside a workspace. The address names the workspace, so that a tab keeps its own after a reload and a
 * link opens the right one. It is a wish and no permission: the session asks Laravel to open it.
 */
export const workspaceRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/w/$workspaceId',
    component: WorkspaceFrame,
});

/** Placeholder for the shell and the guards of task 5.4. */
function WorkspaceFrame() {
    const { workspaceId } = workspaceRoute.useParams();
    const page = useLocation({ select: ({ pathname }) => pathname });
    const state = useSession();
    useEffect(() => arriveAt(page), [page]);

    if (state.status === 'loading') return <LoadingRows label="Opening the workspace" />;
    const workspace = state.status === 'signed_in' ? state.workspace : null;
    if (workspace?.id !== workspaceId) {
        return (
            <main>
                <PageState kind="error" heading="h1" title="This workspace is not open" />
            </main>
        );
    }
    return (
        <>
            <MessageHost />
            {/* A new generation is a new visit: no screen keeps anything of the one before. */}
            <main id="main" tabIndex={-1} key={`${workspace.id}:${workspace.scope.generation}`}>
                <Outlet />
            </main>
        </>
    );
}
