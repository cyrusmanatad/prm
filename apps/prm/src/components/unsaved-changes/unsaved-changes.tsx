import { useBlocker } from '@tanstack/react-router';
import { ConfirmDialog } from '@weavdash/ui/confirm-dialog';
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useServices } from '../../lib/session/context';

/**
 * Asks before something typed is lost: by going to another page or workspace, by Back, and by closing the tab. For a
 * form in a layer, close the layer through `leave`, which asks as well. Draw `dialog` beside the form, not inside it.
 *
 * It does not ask when the session has ended, because nothing could be saved any more.
 */
export function useUnsavedChanges({
    unsaved,
    title,
    text,
}: {
    /** Set it to false as soon as the changes are saved. */
    unsaved: boolean;
    /** A question: "Discard your changes?" */
    title: string;
    /** What is lost and what is not. */
    text: string;
}): { leave: (then: () => void) => void; dialog: ReactNode } {
    const { session } = useServices();
    const current = useRef(unsaved);
    useLayoutEffect(() => {
        current.current = unsaved;
    }, [unsaved]);
    // The session ends before the next drawing, so it is read at the moment of leaving.
    const holds = useCallback(() => current.current && session.getState().status === 'signed_in', [session]);
    const shouldBlockFn = useCallback(
        ({ current: from, next: to }: { current: { pathname: string }; next: { pathname: string } }) =>
            from.pathname !== to.pathname && holds(),
        [holds],
    );
    const blocker = useBlocker({ shouldBlockFn, enableBeforeUnload: holds, withResolver: true });
    const [waiting, setWaiting] = useState<{ run: () => void } | null>(null);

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
                description={text}
                action="Discard changes"
                onConfirm={() => {
                    waiting?.run();
                    blocker.proceed?.();
                    return Promise.resolve();
                }}
            />
        ),
    };
}
