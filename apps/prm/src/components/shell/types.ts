import type { SessionContext } from '../../lib/contracts/session.ts';
import type { CreateAction, Destination, placeOf } from './navigation';

export type ListedWorkspace = SessionContext['workspaces'][number];
export type Place = ReturnType<typeof placeOf>;

/** What every part of the shell gets from the frame. */
export interface ShellData {
    workspace: ListedWorkspace;
    workspaces: ListedWorkspace[];
    user: Pick<SessionContext['user'], 'name' | 'email'>;
    destinations: Destination[];
    create: CreateAction[];
    place: Place;
}
