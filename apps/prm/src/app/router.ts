import { createRouter } from '@tanstack/react-router';
import { homeRoute } from '../routes/home';
import { leadRoute, leadsRoute, newLeadRoute } from '../routes/leads';
import { rootRoute } from '../routes/root';
import { workspaceIndexRoute, workspaceRoute } from '../routes/workspace';
import { RouteError } from './error-boundary';

export const router = createRouter({
    routeTree: rootRoute.addChildren([
        homeRoute,
        workspaceRoute.addChildren([workspaceIndexRoute, leadsRoute, newLeadRoute, leadRoute]),
    ]),
    // A list that is returned to stands where it was left. Session storage keeps the positions under random keys only.
    scrollRestoration: true,
    getScrollRestorationKey: ({ state }) => state.__TSR_key ?? 'first',
    defaultErrorComponent: RouteError,
    // The router's own outer boundary shows the error text. Without it, AppErrorBoundary takes over.
    disableGlobalCatchBoundary: true,
});

declare module '@tanstack/react-router' {
    interface Register {
        router: typeof router;
    }
}
