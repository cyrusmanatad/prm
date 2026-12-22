import { useNavigate, useRouterState } from '@tanstack/react-router';
import { Dialog, DialogContent } from '@weavdash/ui/dialog';
import { useEffect, useRef } from 'react';
import { AddLead } from '../screens/leads/form';
import { closeAddLead, useAddLeadOpen } from './add-lead';
import { createActions } from './navigation';
import { showMessage } from './messages';
import { useLeads } from './use-leads';
import { usePlace } from './use-place';

/** The dialog for a new lead, over whatever page is open. Only for those who may add one. */
export function AddLeadHost() {
    const { experience, view, canWrite } = usePlace();
    const open = useAddLeadOpen();
    const pathname = useRouterState({ select: ({ location }) => location.pathname });
    const opened = useRef(pathname);
    const mayAdd =
        canWrite && createActions(experience, view.role).some(({ area }) => area === 'leads' || area === 'clients');

    // Another page closes it, such as Back or a link inside it.
    useEffect(() => {
        if (open && opened.current !== pathname) closeAddLead();
        opened.current = pathname;
    }, [open, pathname]);

    return (
        <Dialog open={open && mayAdd} onOpenChange={(next) => !next && closeAddLead()}>
            {open && mayAdd && <AddLeadContent />}
        </Dialog>
    );
}

function AddLeadContent() {
    const { words, leads, records, plan, view, workspace, href, actions } = useLeads();
    const navigate = useNavigate();
    const added = useRef(false);
    const recordHref = (id: string) => href(`${words.page}/${id}`);
    return (
        <DialogContent
            aria-describedby={undefined}
            className="max-w-xl"
            onCloseAutoFocus={(event) => {
                // The new record takes the focus with its page.
                if (added.current) event.preventDefault();
            }}
        >
            <AddLead
                draftKey={`${workspace.id}/${view.data}`}
                words={words}
                leads={leads}
                // Laravel lets only owners and admins register a lead with a Brand.
                brands={view.role === 'owner' || view.role === 'admin' ? records.brands : []}
                plan={plan}
                recordHref={recordHref}
                onSave={actions.create}
                onAdded={(id, name) => {
                    added.current = true;
                    closeAddLead();
                    showMessage(
                        { kind: 'done', title: `${name} is added.`, text: 'Plan what comes next.' },
                        { stays: true },
                    );
                    void navigate({ href: recordHref(id) });
                }}
                onClose={closeAddLead}
            />
        </DialogContent>
    );
}
