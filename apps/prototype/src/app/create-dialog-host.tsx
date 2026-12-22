import { useNavigate, useRouterState } from '@tanstack/react-router';
import { Dialog, DialogContent } from '@weavdash/ui/dialog';
import { useEffect, useRef, type RefObject } from 'react';
import { AddLead } from '../screens/leads/form';
import { StartOnboarding } from '../screens/onboarding/start';
import { wordsFor } from '../screens/shared/words';
import { closeCreating, useCreating, type Creating } from './create-dialog';
import { keepFreshLink } from './fresh-link';
import { createActions } from './navigation';
import { showMessage } from './messages';
import { useAreas } from './use-areas';
import { useDesk } from './use-desk';
import { useLeads } from './use-leads';
import { usePlace } from './use-place';

/** The dialogs that create something, over whatever page is open. Only for those who may create it. */
export function CreateDialogHost() {
    const { experience, view, canWrite } = usePlace();
    const creating = useCreating();
    const pathname = useRouterState({ select: ({ location }) => location.pathname });
    const opened = useRef(pathname);
    const areas = canWrite ? createActions(experience, view.role).map(({ area }) => area) : [];
    const allowed =
        creating?.kind === 'lead'
            ? areas.includes('leads') || areas.includes('clients')
            : creating?.kind === 'onboarding' && areas.includes('onboarding');
    /** Set when the dialog leads to what it created, which then takes the focus with its page. */
    const createdRef = useRef(false);

    // Another page closes it, such as Back or a link inside it.
    useEffect(() => {
        if (creating && opened.current !== pathname) closeCreating();
        opened.current = pathname;
    }, [creating, pathname]);

    const open = !!creating && allowed;
    return (
        <Dialog open={open} onOpenChange={(next) => !next && closeCreating()}>
            {open && (
                <DialogContent
                    aria-describedby={undefined}
                    className="max-w-xl"
                    onOpenAutoFocus={() => {
                        createdRef.current = false;
                    }}
                    onCloseAutoFocus={(event) => {
                        if (createdRef.current) event.preventDefault();
                    }}
                >
                    {creating.kind === 'lead' ? (
                        <NewLead createdRef={createdRef} />
                    ) : (
                        <NewOnboarding createdRef={createdRef} creating={creating} />
                    )}
                </DialogContent>
            )}
        </Dialog>
    );
}

interface Created {
    createdRef: RefObject<boolean>;
}

function NewLead({ createdRef }: Created) {
    const { words, leads, records, plan, view, workspace, href, actions } = useLeads();
    const navigate = useNavigate();
    const recordHref = (id: string) => href(`${words.page}/${id}`);
    return (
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
                createdRef.current = true;
                closeCreating();
                showMessage(
                    { kind: 'done', title: `${name} is added.`, text: 'Plan what comes next.' },
                    { stays: true },
                );
                void navigate({ href: recordHref(id) });
            }}
            onClose={closeCreating}
        />
    );
}

function NewOnboarding({ createdRef, creating }: Created & { creating: Extract<Creating, { kind: 'onboarding' }> }) {
    const { workspace, experience, href } = usePlace();
    const { onboarding } = useAreas();
    const { records } = useDesk();
    const navigate = useNavigate();
    const words = wordsFor(experience === 'professional');
    const recordHref = (id: string) => href(`onboarding/${id}`);
    return (
        <StartOnboarding
            leads={records.leads}
            chosen={records.leads.some(({ id }) => id === creating.lead) ? creating.lead : undefined}
            workspace={workspace.name}
            words={words}
            requestHref={recordHref}
            onSave={onboarding!.create}
            onCreated={(id, name, emailed) => {
                createdRef.current = true;
                closeCreating();
                keepFreshLink(id);
                showMessage(
                    {
                        kind: 'done',
                        title: `Onboarding for ${name} is started.`,
                        text: emailed ? 'The email is on its way to the mail server.' : 'Copy the link now.',
                    },
                    { stays: true },
                );
                void navigate({ href: recordHref(id) });
            }}
            onClose={closeCreating}
        />
    );
}
