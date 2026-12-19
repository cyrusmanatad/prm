import { createRoute, lazyRouteComponent } from '@tanstack/react-router';
import { rootRoute } from './root';

export type Accent = 'purple' | 'burgundy';

/** `?accent=burgundy` shows the page in the second accent. */
export const componentsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/components',
    validateSearch: (search: Record<string, unknown>): { accent?: Accent } =>
        search.accent === 'burgundy' ? { accent: 'burgundy' } : {},
    component: lazyRouteComponent(() => import('../components-page/components-page'), 'ComponentsPage'),
});
