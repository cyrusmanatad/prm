import { createRouter } from '@tanstack/react-router';
import { homeRoute } from '../routes/home';
import { leadRoute, leadsRoute, newLeadRoute } from '../routes/leads';
import { rootRoute } from '../routes/root';
import { workspaceRoute } from '../routes/workspace';
import { RouteError } from './error-boundary';

export const router = createRouter({
    routeTree: rootRoute.addChildren([homeRoute, workspaceRoute.addChildren([leadsRoute, newLeadRoute, leadRoute])]),
    defaultErrorComponent: RouteError,
    // The router's own outer boundary shows the error text. Without it, AppErrorBoundary takes over.
    disableGlobalCatchBoundary: true,
});

declare module '@tanstack/react-router' {
    interface Register {
        router: typeof router;
    }
}
