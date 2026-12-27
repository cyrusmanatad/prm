import { createRootRoute } from '@tanstack/react-router';
import { PageError } from '../app/error-boundary';
import { NotFound } from '../app/not-found';
import { RootFrame } from '../app/root-frame';

export const rootRoute = createRootRoute({
    component: RootFrame,
    notFoundComponent: () => <NotFound />,
    errorComponent: PageError,
});
