import { useLocation, useRouter } from '@tanstack/react-router';
import { Dialog, DialogContent, DialogTitle } from '@weavdash/ui/dialog';
import { LoadingRows, PageState } from '@weavdash/ui/page-state';
import { Button } from '@weavdash/ui/button';
import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { createActionsFor } from '../components/shell/navigation';
import { isCreating, stopCreating, useCreating, type Creating } from '../components/shell/creating';
import { findHeading } from '../components/shell/heading';
import { Drafts } from '../features/leads';
import type { OpenWorkspace } from '../lib/session/session';

const AddLead = lazy(() => import('../features/leads/screens/add-lead').then(({ AddLead }) => ({ default: AddLead })));

/** Systems take two presses within this time for a double click. In milliseconds. */
const DOUBLE_CLICK = 500;

/**
 * The dialog that adds a lead, over whatever page is open. It stands beside the screens, so that it stays when they are
 * drawn anew for another role. Give it the visit of the workspace as its `key`: what was typed and not added waits here,
 * in memory only, and belongs to that visit.
 */
export function CreateDialogHost({ workspace }: { workspace: OpenWorkspace }) {
    const { history } = useRouter();
    const creating = useCreating();
    const pathname = useLocation({ select: (location) => location.pathname });
    const isShown = creating?.page === pathname;
    useEffect(() => {
        if (creating && creating.page !== pathname) stopCreating();
    }, [creating, pathname]);
    useEffect(() => stopCreating, []);

    const [drafts] = useState(() => new Drafts());
    /** A save is running, so nothing may close it. */
    const [isBusy, setIsBusy] = useState(false);
    const openedAt = useRef(0);
    useEffect(() => {
        openedAt.current = performance.now();
    }, [creating]);
    /** It leads to what was added, whose page then takes the focus. */
    const leaves = useRef(false);
    // Each opening is a new form, also one that comes while the last one still fades out.
    const [shown, setShown] = useState<{ creating: Creating | null; count: number }>({ creating: null, count: 0 });
    if (creating && creating !== shown.creating) setShown({ creating, count: shown.count + 1 });
    const label = createActionsFor(workspace)[0]?.label ?? 'Add a lead';

    return (
        <Dialog open={isShown} onOpenChange={(next) => !next && !isBusy && stopCreating()}>
            <DialogContent
                className="max-w-xl"
                aria-describedby={undefined}
                onOpenAutoFocus={() => {
                    leaves.current = false;
                }}
                closeDisabled={isBusy}
                onPointerDownOutside={(event) => {
                    // The second press of a double click on what opened it.
                    if (performance.now() - openedAt.current < DOUBLE_CLICK) event.preventDefault();
                }}
                onCloseAutoFocus={(event) => {
                    setIsBusy(false);
                    if (leaves.current || window.location.pathname !== shown.creating?.page) event.preventDefault();
                    // If the control that opened it is still there, the dialog then gives it the focus.
                    else focusPage();
                }}
            >
                <Form
                    key={shown.count}
                    label={label}
                    drafts={drafts}
                    isOpen={() =>
                        // The address counts at once, although the dialog fades out and the next page loads.
                        isCreating(shown.creating) && shown.creating?.page === history.location.pathname
                    }
                    onBusy={setIsBusy}
                    onAdded={() => {
                        leaves.current = true;
                        stopCreating();
                    }}
                />
            </DialogContent>
        </Dialog>
    );
}

function focusPage() {
    const target = findHeading() ?? document.getElementById('main');
    if (target && !target.hasAttribute('tabindex')) target.tabIndex = -1;
    target?.focus({ preventScroll: true });
}

function Form({ label, ...props }: { label: string } & Parameters<typeof AddLead>[0]) {
    const title = <DialogTitle className="pr-12">{label}</DialogTitle>;
    return (
        <FormBoundary
            instead={
                <>
                    {title}
                    <PageState
                        kind="error"
                        heading="h3"
                        title="The form could not be opened"
                        className="px-0 pt-0 pb-2 sm:px-0"
                        actions={<Button onClick={() => window.location.reload()}>Reload page</Button>}
                    >
                        <p>Something went wrong. Reload the page to try again.</p>
                    </PageState>
                </>
            }
        >
            <Suspense
                fallback={
                    <>
                        {title}
                        <LoadingRows label="Opening the form" />
                    </>
                }
            >
                <AddLead {...props} />
            </Suspense>
        </FormBoundary>
    );
}

/** An error in the form leaves the page behind it alone. React writes it to the console. */
class FormBoundary extends Component<{ instead: ReactNode; children: ReactNode }, { failed: boolean }> {
    override state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    override render() {
        return this.state.failed ? this.props.instead : this.props.children;
    }
}
