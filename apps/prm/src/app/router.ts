import { createRouter } from '@tanstack/react-router';
import { homeRoute } from '../routes/home';
import { rootRoute } from '../routes/root';
import { RouteError } from './error-boundary';

export const router = createRouter({
    routeTree: rootRoute.addChildren([homeRoute]),
    defaultErrorComponent: RouteError,
    // The router's own outer boundary shows the error text. Without it, AppErrorBoundary takes over.
    disableGlobalCatchBoundary: true,
});

declare module '@tanstack/react-router' {
    interface Register {
        router: typeof router;
    }
}
