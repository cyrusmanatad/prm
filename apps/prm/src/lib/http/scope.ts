/**
 * The account, and for workspace data the workspace, that a request belongs to. It is taken when a screen or an action
 * starts and never looked up later. Both counters rise when their owner changes, so going from A to B and back to A
 * gives a new scope.
 */
export interface AccountScope {
    readonly workspaceId: null;
    readonly identity: number;
}

export interface WorkspaceScope {
    readonly workspaceId: string;
    readonly identity: number;
    readonly generation: number;
}

export type Scope = AccountScope | WorkspaceScope;
