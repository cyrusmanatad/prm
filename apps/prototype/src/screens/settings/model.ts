import type { Experience, Role } from '../../app/view';
import { emailError } from '../shared/email';
import type { Team } from './types';

export const ROLES: Role[] = ['owner', 'admin', 'manager', 'member', 'viewer'];
export const ROLE_NAMES: Record<Role, string> = {
    owner: 'Owner',
    admin: 'Admin',
    manager: 'Manager',
    member: 'Member',
    viewer: 'Viewer',
};

/** What the permission checks of the product allow each role today. */
export function roleText(experience: Experience): Record<Role, string> {
    if (experience === 'brand')
        return {
            owner: 'Everything, including the export of the workspace, closing it and letting support in.',
            admin: 'Partners, campaigns, rewards and setup reviews. Renames the workspace.',
            manager: 'Reads. Changes nothing.',
            member: 'Reads. Changes nothing. The same as a manager today.',
            viewer: 'Reads. Changes nothing.',
        };
    const work =
        experience === 'professional'
            ? 'clients, contacts, follow-ups, onboarding and the portfolio'
            : 'leads, contacts, follow-ups, onboarding and the media kit';
    return {
        owner: 'Everything, including money, the export of the workspace, closing it and letting support in.',
        admin: `Works on ${work}. Decides what is shared with brands. Renames the workspace.`,
        manager: `Works on ${work}.`,
        member: `Works on ${work}. The same as a manager today.`,
        viewer: 'Reads, but not money. Changes nothing.',
    };
}

/** Without an owner nobody could open the money or close the workspace. */
export const isLastOwner = ({ members }: Team, id: string) =>
    members.filter(({ role }) => role === 'owner').length === 1 &&
    members.some((member) => member.id === id && member.role === 'owner');

/** How much a role may do, for a comparison. A Brand lets the last three only read, so they are the same there. */
const rank = (experience: Experience, role: Role) =>
    experience === 'brand' && ROLES.indexOf(role) > 1
        ? 0
        : { owner: 4, admin: 3, manager: 2, member: 2, viewer: 1 }[role];
/** Whether a person can do less in the new role than before. */
export const losesRights = (experience: Experience, from: Role, to: Role) =>
    rank(experience, to) < rank(experience, from);

export function inviteError({ members, invitations }: Team, value: string): string | undefined {
    const email = value.trim().toLowerCase();
    if (members.some((member) => member.email === email)) return 'This person is in the workspace already.';
    if (invitations.some((invitation) => invitation.email === email)) return 'This address has an open invitation.';
    return emailError(email);
}
