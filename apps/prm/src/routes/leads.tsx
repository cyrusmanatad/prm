import { createRoute, lazyRouteComponent } from '@tanstack/react-router';
import { leadSearch } from '../features/leads';
import { workspaceRoute } from './workspace';

/** Professional workspaces use the same addresses. Only the words on the screen differ. */
export const leadsRoute = createRoute({
    getParentRoute: () => workspaceRoute,
    path: '/leads',
    validateSearch: leadSearch,
    component: lazyRouteComponent(() => import('../features/leads/screens/lead-list'), 'LeadList'),
});

export const newLeadRoute = createRoute({
    getParentRoute: () => workspaceRoute,
    path: '/leads/new',
    component: lazyRouteComponent(() => import('../features/leads/screens/new-lead'), 'NewLead'),
});

export const leadRoute = createRoute({
    getParentRoute: () => workspaceRoute,
    path: '/leads/$leadId',
    component: lazyRouteComponent(() => import('../features/leads/screens/lead-record'), 'LeadRecord'),
});
