import { useNavigate } from '@tanstack/react-router';
import { Button } from '@weavdash/ui/button';
import { Notice } from '@weavdash/ui/notice';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useServices } from '../../../lib/session/context';
import type { SignedIn } from '../../../lib/session/session';
import { EntryFrame } from './entry-frame';
import { FailureNotice } from './failure-notice';
import { SessionLoading } from './session-state';
import { SignOutButton, StillSignedIn, type FailedSignOut } from './sign-out-button';
import { WorkspaceList } from './workspace-list';

/**
 * Asks Laravel to enter without naming a workspace: it opens the only one there is, or the one that was promised at
 * registration. Only if that opens none does the person choose.
 */
export function WorkspaceChoice({
    state,
    signOut,
    unavailable,
}: {
    state: SignedIn;
    signOut: FailedSignOut;
    /** The page that was asked for belongs to a workspace that this person does not have. */
    unavailable: boolean;
}) {
    const { session } = useServices();
    const navigate = useNavigate();
    // Someone who asked for another page has to see why they are not there.
    const explain = unavailable && state.workspaces.length > 0;
    const [choosing, setChoosing] = useState(state.workspace !== null || state.problem !== null || explain);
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
            <StillSignedIn error={signOut.error} />
            {unavailable && <Notice kind="paused" title="The page you asked for is not available to this account." />}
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
                <SignOutButton onTry={signOut.clear} />
            </div>
        </EntryFrame>
    );
}
