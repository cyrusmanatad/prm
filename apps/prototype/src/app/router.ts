import { createRouter } from '@tanstack/react-router';
import { componentsRoute } from '../routes/components';
import { homeRoute } from '../routes/home';
import { rootRoute } from '../routes/root';

export const router = createRouter({ routeTree: rootRoute.addChildren([homeRoute, componentsRoute]) });

declare module '@tanstack/react-router' {
    interface Register {
        router: typeof router;
    }
}
