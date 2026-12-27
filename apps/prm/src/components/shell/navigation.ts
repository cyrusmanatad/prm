import { SquareKanban, type LucideIcon } from 'lucide-react';
import type { Workspace } from '../../lib/contracts/session.ts';

/** A page of the workspace that the navigation offers. */
export interface Destination {
    id: string;
    label: string;
    icon: LucideIcon;
    to: '/w/$workspaceId/leads';
}

export interface CreateAction {
    id: string;
    label: string;
    icon: LucideIcon;
    to: '/w/$workspaceId/leads/new';
}

type Access = Pick<Workspace, 'kind' | 'experience' | 'role'>;

/**
 * Only what this application really has: a destination joins the list together with its screens (design D2 has the full
 * list and its order). Brand workspaces have none yet.
 */
export function destinationsFor({ kind, experience }: Access): Destination[] {
    if (kind === 'brand') return [];
    const label = experience === 'professional' ? 'Clients' : 'Leads';
    return [{ id: 'leads', label, icon: SquareKanban, to: '/w/$workspaceId/leads' }];
}

/** Offers nothing that the role cannot do. It protects nothing: Laravel decides on every request. */
export function createActionsFor({ kind, experience, role }: Access): CreateAction[] {
    if (kind === 'brand' || role === 'viewer') return [];
    const label = experience === 'professional' ? 'Add a client' : 'Add a lead';
    return [{ id: 'lead', label, icon: SquareKanban, to: '/w/$workspaceId/leads/new' }];
}

/** The bottom bar of a phone holds the first four. "More" has the rest. */
export const PHONE_TABS = 4;

/** The destination that a page belongs to, and whether it is the destination itself. */
export function placeOf(pathname: string, destinations: Destination[]) {
    const [, , , area, ...inside] = pathname.split('/');
    const current = destinations.find(({ to }) => to.endsWith(`/${area}`));
    return { current, inside: inside.some(Boolean) };
}
