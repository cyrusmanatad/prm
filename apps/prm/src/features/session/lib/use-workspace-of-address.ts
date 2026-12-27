import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../../../lib/errors/api-error';
import { isWorkspaceId } from '../../../lib/session/address';
import { useServices } from '../../../lib/session/context';
import type { OpenWorkspace, SignedIn, WorkspaceProblem } from '../../../lib/session/session';
import { blocksWorkspaces } from './steps';

export type WorkspaceOfAddress =
    | { status: 'opening' }
    | { status: 'open'; workspace: OpenWorkspace }
    /** `error` is set when Laravel could not be asked. */
    | { status: 'closed'; problem: WorkspaceProblem | null; error?: unknown; retry?: () => void };

/**
 * Opens the workspace that the address names. Every way to another workspace is a change of the address, so Back, a link
 * and the switcher all end here. A workspace that was refused or lost is not asked for again until the person does.
 */
export function useWorkspaceOfAddress(id: string, state: SignedIn | null): WorkspaceOfAddress {
    const { session } = useServices();
    const [failure, setFailure] = useState<{ id: string; error: unknown } | null>(null);
    // Coming back to an address asks again.
    if (failure && failure.id !== id) setFailure(null);
    const running = useRef<string | null>(null);
    const [retrying, setRetrying] = useState<string | null>(null);

    const enter = useCallback(() => {
        if (running.current === id) return;
        running.current = id;
        session
            .enter(id)
            .catch((error: unknown) => {
                if (running.current === id) setFailure({ id, error });
            })
            .finally(() => {
                if (running.current === id) running.current = null;
                setRetrying(null);
            });
    }, [session, id]);
    const retry = () => {
        setFailure(null);
        setRetrying(id);
        enter();
    };

    const valid = isWorkspaceId(id);
    const open = state?.workspace?.id === id ? state.workspace : null;
    const lost = state?.problemWorkspaceId === id ? state.problem : null;
    const failed = failure?.id === id ? failure.error : null;
    const wanted = state !== null && !blocksWorkspaces(state.next) && valid && !open && !lost && !failed;
    useEffect(() => {
        if (wanted) enter();
    }, [wanted, enter]);

    // Still open, but about to be closed by a switch that the person has left with Back.
    if (open && state?.entering && state.entering !== id) return { status: 'opening' };
    if (open) return { status: 'open', workspace: open };
    if (!valid) return { status: 'closed', problem: 'membership_revoked' };
    if (retrying === id) return { status: 'opening' };
    if (failed) {
        const refused = failed instanceof ApiError && failed.reaction === 'leave_workspace';
        return refused
            ? { status: 'closed', problem: failed.code as WorkspaceProblem, retry }
            : { status: 'closed', problem: null, error: failed, retry };
    }
    if (lost) return { status: 'closed', problem: lost, retry };
    return { status: 'opening' };
}
