import type { Role } from '../../app/view';

/*
 * Concept only. App\Enums\WorkspaceRole and the memberships exist, and Laravel checks the role on every request. What
 * does not exist: a list of members, invitations, changing or ending a membership, handing over the workspace, and a
 * record of who did any of this.
 */
export interface Member {
    id: string;
    name: string;
    email: string;
    role: Role;
    you?: boolean;
}
export interface Invitation {
    id: string;
    email: string;
    role: Role;
}
export interface Team {
    members: Member[];
    invitations: Invitation[];
}
export interface TeamDesk {
    invite: (email: string, role: Role) => void;
    withdraw: (id: string) => void;
    change: (id: string, role: Role) => void;
    remove: (id: string) => void;
}
