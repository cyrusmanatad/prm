import { useNavigate, useSearch } from '@tanstack/react-router';
import { useState } from 'react';
import { clock } from '../mock/workspaces';
import { BackToList } from '../screens/leads/record';
import { RequestList } from '../screens/onboarding/list';
import { linkWorks, listRequests } from '../screens/onboarding/model';
import { RequestRecord } from '../screens/onboarding/record';
import { StartOnboarding } from '../screens/onboarding/start';
import { REQUEST_PAGE } from '../screens/onboarding/types';
import { wordsFor } from '../screens/shared/words';
import { AreaFrame, AreaState } from './area-frame';
import { freshLinkOf, keepFreshLink, useForgetFreshLink } from './fresh-link';
import { showMessage } from './messages';
import { useAreaList, useAreas } from './use-areas';
import { useDesk } from './use-desk';
import { usePlace } from './use-place';
import { viewHref } from './view';

/** Onboarding of a creator: the requests, one request, or the form for a new one. */
export function OnboardingPage() {
    const { record } = usePlace();
    if (record === 'new') return <StartPage />;
    return record ? <RecordPage key={record} /> : <ListPage />;
}

function ListPage() {
    useForgetFreshLink();
    const { canWrite, href, workspace } = usePlace();
    const { requests } = useAreas();
    const { filters, onChange, shown, onShow } = useAreaList(REQUEST_PAGE);
    return (
        <AreaFrame wide>
            <AreaState heading="Onboarding" many="requests">
                <RequestList
                    listing={listRequests(requests, { q: filters.q ?? '', show: filters.show, shown })}
                    empty={requests.length === 0}
                    q={filters.q ?? ''}
                    now={clock}
                    workspace={workspace.name}
                    startHref={canWrite ? href('onboarding/new') : undefined}
                    recordHref={(id) => href(`onboarding/${id}`)}
                    onSearch={(q) => onChange({ q })}
                    onFilter={(show) => onChange({ show })}
                    onShow={onShow}
                />
            </AreaState>
        </AreaFrame>
    );
}

function StartPage() {
    const { workspace, experience, href, listHref } = usePlace();
    const { lead: about }: { lead?: string } = useSearch({ strict: false });
    const { onboarding } = useAreas();
    const { records } = useDesk();
    const navigate = useNavigate();
    const words = wordsFor(experience === 'professional');
    const lead = records.leads.find(({ id }) => id === about);
    const recordHref = (id: string) => href(`onboarding/${id}`);
    const back = lead
        ? { text: `Back to ${lead.brand_name}`, href: href(`${words.page}/${lead.id}`) }
        : { text: 'Cancel', href: listHref };
    return (
        <AreaFrame>
            <AreaState heading="Start onboarding" many={words.many}>
                <StartOnboarding
                    leads={records.leads}
                    chosen={lead?.id}
                    workspace={workspace.name}
                    words={words}
                    back={back}
                    requestHref={recordHref}
                    onSave={onboarding!.create}
                    onCreated={(id, name, emailed) => {
                        keepFreshLink(id);
                        showMessage(
                            {
                                kind: 'done',
                                title: `Onboarding for ${name} is started.`,
                                text: emailed ? 'The email is on its way to the mail server.' : 'Copy the link now.',
                            },
                            { stays: true },
                        );
                        void navigate({ href: recordHref(id), replace: true });
                    }}
                />
            </AreaState>
        </AreaFrame>
    );
}

function RecordPage() {
    const { record, experience, search, canWrite, href, listHref } = usePlace();
    const { onboarding, requests } = useAreas();
    const request = requests.find(({ id }) => id === record);
    const words = wordsFor(experience === 'professional');
    const [link, setLink] = useState(() => freshLinkOf(record!));
    const version = () => onboarding!.get().requests.find(({ id }) => id === record)?.version ?? 0;
    return (
        <AreaFrame>
            <BackToList href={listHref} label="Onboarding" />
            <AreaState
                heading="Onboarding request"
                many="request"
                missing={
                    !request && {
                        title: 'This request is not here',
                        back: { text: 'Back to Onboarding', href: listHref },
                    }
                }
            >
                {request && (
                    <RequestRecord
                        request={request}
                        words={words}
                        now={clock}
                        canWrite={canWrite}
                        link={canWrite && !request.opened && linkWorks(request, clock) ? link : undefined}
                        leadHref={href(`${words.page}/${request.pipeline_entry_id}`)}
                        clientHref={viewHref(`/client/${experience}/${request.id}`, search)}
                        onRevoke={() => onboarding!.revoke(request.id, version())}
                        onDecide={(decision, { note, recipient, notify }) =>
                            decision === 'renew'
                                ? onboarding!.renew(request.id, version(), { recipient, notify })
                                : onboarding!.review(request.id, version(), decision, note, recipient)
                        }
                        onDone={(decision, emailed, renew) => {
                            if (decision === 'renew') setLink(keepFreshLink(request.id));
                            showMessage({
                                kind: 'done',
                                title: {
                                    accept: `The answers of ${request.brand_name} are accepted.`,
                                    correct: `The form of ${request.brand_name} can be changed again.`,
                                    renew: 'There is a new link. Copy it now.',
                                }[decision],
                                text: emailed
                                    ? 'The email is on its way to the mail server.'
                                    : decision === 'renew'
                                      ? undefined
                                      : 'No email was sent. If their form is no longer open, they need a new link.',
                                action:
                                    emailed || decision === 'renew'
                                        ? undefined
                                        : { label: 'Make a new link', run: renew },
                            });
                        }}
                    />
                )}
            </AreaState>
        </AreaFrame>
    );
}
