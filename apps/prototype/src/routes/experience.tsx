import { createRoute, lazyRouteComponent, notFound, redirect } from '@tanstack/react-router';
import { findArea } from '../app/navigation';
import { isExperience, parseSearch } from '../app/view';
import { listSearch } from '../screens/leads/model';
import { partSearch } from '../screens/programme/model';
import { rootRoute } from './root';

/** The shell stays in place while the pages inside it change. The view is part of every address. */
export const experienceRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/$experience',
    validateSearch: parseSearch,
    beforeLoad: ({ params }) => {
        if (!isExperience(params.experience)) notFound({ throw: true });
    },
    component: lazyRouteComponent(() => import('../app/experience-frame'), 'ExperienceFrame'),
});

export const experienceIndexRoute = createRoute({
    getParentRoute: () => experienceRoute,
    path: '/',
    beforeLoad: ({ params, search }) => {
        redirect({ throw: true, to: '/$experience/$area', params: { ...params, area: 'home' }, search, replace: true });
    },
});

const page = lazyRouteComponent(() => import('../app/page'), 'Page');

const knownArea = ({ params }: { params: { experience: string; area: string } }) => {
    if (!isExperience(params.experience) || !findArea(params.experience, params.area)) notFound({ throw: true });
};

/** The lead that a page was opened for, such as to start its onboarding. */
const aboutLead = ({ lead }: Record<string, unknown>): { lead?: string } =>
    typeof lead === 'string' && lead ? { lead } : {};

export const areaRoute = createRoute({
    getParentRoute: () => experienceRoute,
    path: '/$area',
    // The filters of a list, so that a filtered list can be shared and returned to.
    validateSearch: (search: Record<string, unknown>) => ({
        ...listSearch(search),
        ...partSearch(search),
        ...aboutLead(search),
    }),
    beforeLoad: knownArea,
    component: page,
});

/** A record, or `new` for a form. */
export const recordRoute = createRoute({
    getParentRoute: () => experienceRoute,
    path: '/$area/$record',
    validateSearch: (search: Record<string, unknown>) => ({ ...partSearch(search), ...aboutLead(search) }),
    beforeLoad: knownArea,
    component: page,
});
