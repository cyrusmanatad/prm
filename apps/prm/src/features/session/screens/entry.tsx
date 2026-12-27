import { getRouteApi, useLocation, useRouter } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { workspaceInAddress } from '../../../lib/session/address';
import { useSession } from '../../../lib/session/context';
import { useSignOut } from '../../../lib/session/sign-out';
import { AuthenticatorForm } from '../components/authenticator-form';
import { SessionFailed, SessionLoading } from '../components/session-state';
import { SignInForm } from '../components/sign-in-form';
import { VueStep } from '../components/vue-step';
import { WorkspaceChoice } from '../components/workspace-choice';
import { VUE_STEPS } from '../lib/steps';

const route = getRouteApi('/');

/**
 * Everything before a workspace, on one address: what it shows follows from the session, so there is no step that an
 * address could skip or repeat. When nothing is left to do, it goes on to the page that was asked for.
 */
export function Entry() {
    const { return: wanted, ended } = route.useSearch();
    const visit = useLocation({ select: ({ state }) => state.signOut });
    const state = useSession();
    const signOut = useSignOut(visit);
    const [skipped, setSkipped] = useState<string | null>(null);

    if (signOut.pending) return <SessionLoading label="Signing out" />;
    if (state.status === 'loading') return <SessionLoading />;
    if (state.status === 'failed') return <SessionFailed error={state.error} />;
    if (state.status === 'signed_out') {
        // With a reason, this page is about to be loaded anew.
        return state.reason === null ? <SignInForm ended={ended} /> : <SessionLoading />;
    }
    if (state.next === 'authenticator_check') return <AuthenticatorForm signOut={signOut} />;
    const step = VUE_STEPS[state.next];
    if (step && skipped !== state.next) {
        return <VueStep step={step} onSkip={() => setSkipped(state.next)} signOut={signOut} />;
    }
    // Someone else may have signed in than the person whose page it was.
    const workspaceId = wanted && workspaceInAddress(wanted);
    if (workspaceId && state.workspaces.some(({ id }) => id === workspaceId)) return <GoOn to={wanted} />;
    return <WorkspaceChoice state={state} signOut={signOut} unavailable={Boolean(workspaceId)} />;
}

/** `to` has been checked: it is a page inside a workspace of this app. */
function GoOn({ to }: { to: string }) {
    const { history } = useRouter();
    useEffect(() => history.replace(to), [history, to]);
    return <SessionLoading />;
}
