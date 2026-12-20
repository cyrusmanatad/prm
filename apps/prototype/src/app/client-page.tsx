import { useParams } from '@tanstack/react-router';
import { Button } from '@weavdash/ui/button';
import { LoadingRows, PageState } from '@weavdash/ui/page-state';
import { onboardingOf } from '../mock/onboarding';
import { clock } from '../mock/workspaces';
import { ClientClosed, ClientFrame, ClientOpening, ClientPage } from '../screens/onboarding/client';
import { linkWorks } from '../screens/onboarding/model';
import { AppLink } from './app-link';
import { OutsideFrame, useOutside } from './outside';
import { useHeld } from './use-areas';
import { viewHref } from './view';

/** The form as the invited client sees it, on the same records as the page of the workspace. */
export function ClientFormPage() {
    const { request: id }: { request?: string } = useParams({ strict: false });
    const { experience, workspace, store, view, search } = useOutside();
    const desk = onboardingOf(store, workspace.name);
    const { requests } = useHeld(desk, { requests: [] });
    const request = requests.find((row) => row.id === id);
    const open = request && request.status !== 'revoked' && linkWorks(request, clock) && view.state !== 'paused';
    return (
        <OutsideFrame
            name="What an invited client sees"
            title={request && request.opened ? request.label : 'Private form'}
            keys={['form', 'state', 'save']}
            back={`/${experience}/onboarding/${id}`}
        >
            {view.state === 'loading' ? (
                <ClientFrame>
                    <h1 className="sr-only">Private form</h1>
                    <div className="rounded-lg border border-border bg-surface">
                        <LoadingRows label="Loading the form" />
                    </div>
                </ClientFrame>
            ) : view.state === 'error' ? (
                <ClientFrame>
                    <PageState
                        kind="error"
                        heading="h1"
                        title="The form did not load"
                        className="px-0 py-4"
                        actions={
                            <Button asChild>
                                <AppLink
                                    href={viewHref(`/client/${experience}/${id}`, { ...search, state: undefined })}
                                >
                                    Try again
                                </AppLink>
                            </Button>
                        }
                    >
                        There was no answer. What you saved is safe.
                    </PageState>
                </ClientFrame>
            ) : !open ? (
                <ClientClosed />
            ) : !request.opened ? (
                <ClientOpening onOpen={() => desk.open(request.id)} />
            ) : (
                <ClientPage
                    // After a decision the form starts from what is saved then.
                    key={`${request.id}/${request.submissions.length}/${request.status === 'correction'}`}
                    request={request}
                    steps={search.form === 'steps'}
                    actions={{
                        save: (version, form) => desk.save(request.id, version, form),
                        submit: (version, form) => desk.submit(request.id, version, form),
                        upload: (version, file) => desk.upload(request.id, version, file),
                        removeFile: (version, file) => desk.removeFile(request.id, version, file),
                    }}
                />
            )}
        </OutsideFrame>
    );
}
