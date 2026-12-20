import { createRouter } from '@tanstack/react-router';
import { clientRoute, kitContactRoute, kitRoute, leadLinkRoute } from '../routes/client';
import { componentsRoute } from '../routes/components';
import { areaRoute, experienceIndexRoute, experienceRoute, recordRoute } from '../routes/experience';
import { homeRoute } from '../routes/home';
import { rootRoute } from '../routes/root';

export const router = createRouter({
    routeTree: rootRoute.addChildren([
        homeRoute,
        componentsRoute,
        clientRoute,
        kitRoute,
        kitContactRoute,
        leadLinkRoute,
        experienceRoute.addChildren([experienceIndexRoute, areaRoute, recordRoute]),
    ]),
    scrollRestoration: true,
});

declare module '@tanstack/react-router' {
    interface Register {
        router: typeof router;
    }
}
