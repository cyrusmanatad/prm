import { useNavigate } from '@tanstack/react-router';
import { Button } from '@weavdash/ui/button';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useServices } from '../../../lib/session/context';
import type { SignedIn } from '../../../lib/session/session';
import { EntryFrame } from './entry-frame';
import { FailureNotice } from './failure-notice';
import { SessionLoading } from './session-state';
import { SignOutButton } from './sign-out-button';
import { WorkspaceList } from './workspace-list';

/**
 * Asks Laravel to enter without naming a workspace: it opens the only one there is, or the one that was promised at
 * registration. Only if that opens none does the person choose.
 */
export function WorkspaceChoice({ state, signOutError }: { state: SignedIn; signOutError: unknown }) {
    const { session } = useServices();
    const navigate = useNavigate();
    const [choosing, setChoosing] = useState(state.workspace !== null || state.problem !== null);
    const [error, setError] = useState<unknown>(null);

    const enter = useCallback(async () => {
        try {
            await session.enter();
        } catch (failure) {
            setError(failure);
        }
        const now = session.getState();
        const opened = now.status === 'signed_in' ? now.workspace : null;
        if (opened) await navigate({ to: '/w/$workspaceId', params: { workspaceId: opened.id }, replace: true });
        else setChoosing(true);
    }, [session, navigate]);

    const started = useRef(false);
    useEffect(() => {
        if (choosing || started.current) return;
        started.current = true;
        void enter();
    }, [choosing, enter]);

    if (!choosing) return <SessionLoading label="Opening your workspace" />;
    const none = state.workspaces.length === 0;
    return (
        <EntryFrame
            title={none ? 'You have no workspace yet' : 'Choose a workspace'}
            intro={
                none
                    ? 'You can create one in the current WeavDash, or ask someone for an invitation.'
                    : `Signed in as ${state.user.email}`
            }
        >
            {Boolean(signOutError) && <FailureNotice title="You are still signed in" error={signOutError} />}
            {Boolean(error) && (
                <FailureNotice
                    error={error}
                    actions={
                        <Button
                            variant="secondary"
                            onClick={() => {
                                started.current = false;
                                setError(null);
                                setChoosing(false);
                            }}
                        >
                            Try again
                        </Button>
                    }
                />
            )}
            {!none && <WorkspaceList workspaces={state.workspaces} />}
            <div className="flex flex-wrap gap-2">
                {none && (
                    <Button asChild>
                        <a href="/workspaces">Create a workspace</a>
                    </Button>
                )}
                <SignOutButton />
            </div>
        </EntryFrame>
    );
}
