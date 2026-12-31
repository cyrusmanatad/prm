import { useRouter } from '@tanstack/react-router';
import { useEffect } from 'react';
import { startCreating } from '../../../components/shell/creating';
import { createActionsFor } from '../../../components/shell/navigation';
import { useWorkspace } from '../../../lib/session/context';

/** An old link to the form: the list, with the dialog over it. The address becomes that of the list. */
export function NewLead() {
    const router = useRouter();
    const workspace = useWorkspace();
    const { id: workspaceId } = workspace;
    const mayAdd = createActionsFor(workspace).length > 0;
    useEffect(() => {
        const list = router.buildLocation({ to: '/w/$workspaceId/leads', params: { workspaceId } });
        void router.navigate({ to: '/w/$workspaceId/leads', params: { workspaceId }, replace: true }).then(() => {
            if (mayAdd && window.location.pathname === list.pathname) startCreating();
        });
    }, [router, workspaceId, mayAdd]);
    return null;
}
