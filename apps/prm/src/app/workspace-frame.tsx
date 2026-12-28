import { Outlet, useLocation, useNavigate } from '@tanstack/react-router';
import { LoadingRows } from '@weavdash/ui/page-state';
import { Fragment, useEffect, useRef, type ReactNode } from 'react';
import { MessageHost } from '../components/messages/message-host';
import { arriveAt } from '../components/messages/messages';
import { AppShell } from '../components/shell/app-shell';
import { createActionsFor, destinationsFor, placeOf } from '../components/shell/navigation';
import { useVisits } from '../components/shell/use-visits';
import type { ListedWorkspace, ShellData } from '../components/shell/types';
import {
    blocksWorkspaces,
    SessionFailed,
    SessionLoading,
    useWorkspaceOfAddress,
    WorkspaceClosed,
} from '../features/session';
import { safeReturnPath } from '../lib/session/address';
import { useSession } from '../lib/session/context';
import type { SignedIn } from '../lib/session/session';
import { BrandInVue } from './brand-in-vue';

/** The guard and the shell of everything inside a workspace. Screens are shown only while exactly theirs is open. */
export function WorkspaceFrame({ workspaceId }: { workspaceId: string }) {
    const session = useSession();
    const { href, pathname } = useLocation();
    const state = session.status === 'signed_in' ? session : null;
    const address = useWorkspaceOfAddress(workspaceId, state);
    useEffect(() => arriveAt(pathname), [pathname]);

    if (session.status === 'failed') return <SessionFailed error={session.error} workspaceId={workspaceId} />;
    // With a reason, the page is about to be loaded anew.
    if (session.status === 'loading' || (session.status === 'signed_out' && session.reason !== null))
        return <SessionLoading />;
    if (!state || blocksWorkspaces(state.next)) return <ToStart page={safeReturnPath(href) ?? undefined} />;
    if (address.status === 'closed')
        return <WorkspaceClosed id={workspaceId} workspaces={state.workspaces} {...address} />;

    const open = address.status === 'open' ? address.workspace : null;
    const listed = open ?? state.workspaces.find(({ id }) => id === workspaceId);
    if (!listed) return <SessionLoading label="Opening the workspace" />;
    return (
        <Shell state={state} workspace={listed} open={open !== null}>
            {!open ? (
                <LoadingRows label={`Opening ${listed.name}`} />
            ) : (
                // A new generation is a new visit: no screen keeps anything of the one before.
                <Fragment key={`${open.id}:${open.scope.generation}`}>
                    {open.kind === 'brand' ? (
                        <BrandInVue workspace={open} />
                    ) : (
                        <div className="mx-auto max-w-6xl px-4 has-data-wide:max-w-[96rem] py-6 sm:px-6 md:py-8 lg:px-8">
                            <Outlet />
                        </div>
                    )}
                </Fragment>
            )}
        </Shell>
    );
}

/** To sign in or to do another step first. The start page then leads back here. */
function ToStart({ page }: { page: string | undefined }) {
    const navigate = useNavigate();
    // The address changes before this is gone, and must not become the page to return to.
    const from = useRef(page);
    useEffect(() => {
        void navigate({ to: '/', search: { return: from.current }, replace: true });
    }, [navigate]);
    return <SessionLoading />;
}

function Shell({
    state: { user, workspaces },
    workspace,
    open,
    children,
}: {
    state: SignedIn;
    workspace: ListedWorkspace;
    open: boolean;
    children: ReactNode;
}) {
    const pathname = useLocation({ select: (location) => location.pathname });
    const destinations = destinationsFor(workspace);
    const data: ShellData = {
        workspace,
        workspaces,
        user,
        destinations,
        create: createActionsFor(workspace),
        place: placeOf(pathname, destinations),
    };
    useVisits(workspace.id, destinations);
    return (
        <AppShell data={data}>
            {/* While another workspace opens, the message is still about the last one. */}
            {open && <MessageHost />}
            {children}
        </AppShell>
    );
}
