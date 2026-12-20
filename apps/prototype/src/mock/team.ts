import type { Role } from '../app/view';
import type { Invitation, Member, Team, TeamDesk } from '../screens/settings/types';
import { holder } from './holder';
import { account } from './workspaces';

/*
 * A concept. The product has the table of memberships with a role, and checks that role on every request. It has no
 * page, endpoint or email to add someone, so everything here is invented.
 */
const OTHERS: Omit<Member, 'id'>[] = [
    { name: 'Tobin Ashe', email: 'tobin@linde.example', role: 'manager' },
    { name: 'Ines Corr', email: 'ines@linde.example', role: 'viewer' },
];

export interface TeamStore extends TeamDesk {
    get: () => Team;
    subscribe: (listener: () => void) => () => void;
}

/** `role` is the role in which the prototype is looked at. Someone is always the owner. */
export function createTeam(role: Role): TeamStore {
    const others =
        role === 'owner' ? OTHERS : OTHERS.map((one, index) => (index ? one : { ...one, role: 'owner' as const }));
    const state = holder<Team>({
        members: [{ ...account, role, you: true }, ...others].map((member, index) => ({
            ...member,
            id: `member-${index + 1}`,
        })),
        invitations: [{ id: 'invitation-1', email: 'print@linde.example', role: 'member' }],
    });
    let ids = 1;
    return {
        get: state.get,
        subscribe: state.subscribe,
        invite: (email, as) => {
            const invitation: Invitation = { id: `invitation-${(ids += 1)}`, email, role: as };
            state.set({ invitations: [...state.get().invitations, invitation] });
        },
        withdraw: (id) => state.set({ invitations: state.get().invitations.filter((row) => row.id !== id) }),
        change: (id, next) =>
            state.set({
                members: state.get().members.map((member) => (member.id === id ? { ...member, role: next } : member)),
            }),
        remove: (id) => state.set({ members: state.get().members.filter((member) => member.id !== id) }),
    };
}

const teams = new Map<string, TeamStore>();
export function teamOf(workspace: string, role: Role): TeamStore {
    const key = `${workspace}/${role}`;
    const found = teams.get(key) ?? createTeam(role);
    teams.set(key, found);
    return found;
}
