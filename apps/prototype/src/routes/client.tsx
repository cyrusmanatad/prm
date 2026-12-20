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

const enquiryPage = lazyRouteComponent(() => import('../app/kit-pages'), 'EnquiryPage');

/** The media kit as everyone with the address sees it. The product has it at /kits/{id}. */
export const kitRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/kit/$experience',
    validateSearch: parseSearch,
    beforeLoad: creatorsOnly,
    component: lazyRouteComponent(() => import('../app/kit-pages'), 'PublicKitPage'),
});
/** Its contact form. The product has it at /kits/{id}/contact. */
export const kitContactRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/kit/$experience/contact',
    validateSearch: parseSearch,
    beforeLoad: creatorsOnly,
    component: enquiryPage,
});
/** The form behind a lead link. The product has it at /lead#token=. */
export const leadLinkRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/lead-link/$experience/$link',
    validateSearch: parseSearch,
    beforeLoad: creatorsOnly,
    component: enquiryPage,
});
