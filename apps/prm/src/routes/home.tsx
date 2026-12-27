import { createRoute, lazyRouteComponent } from '@tanstack/react-router';
import { PageError } from '../app/error-boundary';
import { entrySearch } from '../features/session';
import { rootRoute } from './root';

/** Signing in, the steps after it and the choice of a workspace. The first two need no address of their own. */
export const homeRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    validateSearch: entrySearch,
    component: lazyRouteComponent(() => import('../features/session/screens/entry'), 'Entry'),
    errorComponent: PageError,
});
