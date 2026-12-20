import { createRoute, lazyRouteComponent, notFound } from '@tanstack/react-router';
import { parseSearch } from '../app/view';
import { rootRoute } from './root';

/** Only creators send something to people without an account. */
const creatorsOnly = ({ params }: { params: { experience: string } }) => {
    if (params.experience !== 'partner' && params.experience !== 'professional') notFound({ throw: true });
};

/** The onboarding form as an invited client sees it. The product has it at /onboarding/form/{id}. */
export const clientRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/client/$experience/$request',
    validateSearch: parseSearch,
    beforeLoad: creatorsOnly,
    component: lazyRouteComponent(() => import('../app/client-page'), 'ClientFormPage'),
});
