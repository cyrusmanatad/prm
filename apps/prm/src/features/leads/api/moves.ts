import { useMutationState, type QueryClient } from '@tanstack/react-query';
import { workspaceKey } from '../../../lib/http/queries';
import type { WorkspaceScope } from '../../../lib/http/scope';
import { useWorkspace } from '../../../lib/session/context';
import { withLead, type LeadPages } from './known-lead';
import type { Lead, LeadStage } from './schemas.ts';

/** A lead as it is shown, and the stage it goes to. */
export interface Move {
    lead: Lead;
    stage: LeadStage;
}

/** Marks the writes that move a lead. A workspace that is opened anew knows nothing of earlier ones. */
export const moveKey = (scope: WorkspaceScope) => workspaceKey(scope, 'leads', 'move', scope.generation);

/**
 * The moves that are not settled yet. Screens show them on top of what Laravel said last. The cache does not know them,
 * so there is nothing to restore when one is refused.
 */
export function useMoves(): Move[] {
    const { scope } = useWorkspace();
    return useMutationState({
        filters: { mutationKey: moveKey(scope), status: 'pending' },
        select: ({ state }) => state.variables as Move,
    });
}

export const moved = ({ lead, stage }: Move): Lead => ({ ...lead, stage });
/** The list as it is once the move is done. */
export const withMove = (list: LeadPages, move: Move) => withLead(list, moved(move), move.lead);

/**
 * Reads a page of a list while no lead is being moved, and again if a move began in the meantime. Otherwise the numbers
 * could already have a move that the rows of an earlier page do not have, and it would be counted twice.
 */
export async function betweenMoves<T>(client: QueryClient, scope: WorkspaceScope, read: () => Promise<T>): Promise<T> {
    const moves = client.getMutationCache();
    const filters = { mutationKey: moveKey(scope) };
    const latest = () => moves.findAll(filters).at(-1)?.mutationId;
    for (;;) {
        await new Promise<void>((resolve) => {
            const check = () => client.isMutating(filters) === 0 && (stop(), resolve());
            const stop = moves.subscribe(check);
            check();
        });
        const before = latest();
        const answer = await read();
        if (latest() === before) return answer;
    }
}
