import { createRoute, Navigate } from '@tanstack/react-router';
import { PageError } from '../app/error-boundary';
import { NotFound } from '../app/not-found';
import { WorkspaceFrame } from '../app/workspace-frame';
import { rootRoute } from './root';

/**
 * Everything inside a workspace. The address names the workspace, so that a tab keeps its own after a reload and a
 * link opens the right one. It is a wish and no permission: the session asks Laravel to open it.
 */
export const workspaceRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/w/$workspaceId',
    component: () => <WorkspaceFrame workspaceId={workspaceRoute.useParams().workspaceId} />,
    notFoundComponent: () => <NotFound inWorkspace />,
    errorComponent: PageError,
});

/** Home comes with a later wave. Until then the leads are the first page. */
export const workspaceIndexRoute = createRoute({
    getParentRoute: () => workspaceRoute,
    path: '/',
    component: () => <Navigate to="/w/$workspaceId/leads" params={workspaceIndexRoute.useParams()} replace />,
});
