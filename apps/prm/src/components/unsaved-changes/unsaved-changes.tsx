import { useBlocker } from '@tanstack/react-router';
import { ConfirmDialog } from '@weavdash/ui/confirm-dialog';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { workspaceInAddress } from '../../lib/session/address';
import { useServices } from '../../lib/session/context';

const isSameWorkspace = (a: { pathname: string }, b: { pathname: string }) =>
    workspaceInAddress(a.pathname) === workspaceInAddress(b.pathname);

/**
 * Asks before something typed is lost: by going to another page or workspace, by Back, and by closing the tab. For a
 * form in a layer, close the layer through `leave`, which asks as well. Draw `dialog` beside the form, not inside it.
 *
 * It does not ask when the session has ended, because nothing could be saved any more.
 */
export function useUnsavedChanges({
    unsaved,
    saving,
    focusResult,
    title,
    text,
    textOutside = text,
    waits = false,
}: {
    /** Set it to false as soon as the changes are saved. */
    unsaved: boolean;
    /** Leaving cannot take back a save that is running, so the button says so. The question ends with the save. */
    saving: boolean;
    /** Moves the focus to what went wrong with a save, if anything. An open question held the focus until then. */
    focusResult: () => unknown;
    /** A question: "Discard your changes?" */
    title: string;
    /** What is lost and what is not. */
    text: string;
    /** Instead of `text` on the way out of the workspace. Messages stay behind there, so none may be promised. */
    textOutside?: string;
    /** What was typed waits inside the workspace, so only the way out of it asks. */
    waits?: boolean;
}): { leave: (then: () => void) => void; dialog: ReactNode } {
    const { session } = useServices();
    const current = useRef({ unsaved, waits });
    useLayoutEffect(() => {
        current.current = { unsaved, waits };
    }, [unsaved, waits]);
    // The session ends before the next drawing, so it is read at the moment of leaving.
    const holds = useCallback(() => current.current.unsaved && session.getState().status === 'signed_in', [session]);
    const shouldBlockFn = useCallback(
        ({ current: from, next: to }: { current: { pathname: string }; next: { pathname: string } }) =>
            from.pathname !== to.pathname && !(current.current.waits && isSameWorkspace(from, to)) && holds(),
        [holds],
    );
    const blocker = useBlocker({ shouldBlockFn, enableBeforeUnload: holds, withResolver: true });
    const [waiting, setWaiting] = useState<{ run: () => void } | null>(null);
    const goesOutside = blocker.status === 'blocked' && !isSameWorkspace(blocker.next, blocker.current);
    const isSaving = unsaved && saving;
    const wasSaving = useRef(false);
    const endedBySave = useRef(false);
    useEffect(() => {
        const ended = wasSaving.current && !isSaving;
        wasSaving.current = isSaving;
        if (!ended || blocker.status !== 'blocked') return;
        endedBySave.current = true;
        blocker.reset();
    }, [isSaving, blocker]);

    return {
        leave: (then) => (holds() ? setWaiting({ run: then }) : then()),
        dialog: (
            <ConfirmDialog
                open={waiting !== null || blocker.status === 'blocked'}
                onOpenChange={(open) => {
                    if (open) return;
                    setWaiting(null);
                    blocker.reset?.();
                }}
                title={title}
                description={goesOutside ? textOutside : text}
                action={saving ? 'Leave page' : 'Discard changes'}
                onCloseAutoFocus={(event) => {
                    if (!endedBySave.current) return;
                    endedBySave.current = false;
                    event.preventDefault();
                    focusResult();
                }}
                onConfirm={() => {
                    waiting?.run();
                    blocker.proceed?.();
                    return Promise.resolve();
                }}
            />
        ),
    };
}
