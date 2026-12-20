import { Badge } from '@weavdash/ui/badge';
import { Button } from '@weavdash/ui/button';
import { ConfirmDialog } from '@weavdash/ui/confirm-dialog';
import { Input } from '@weavdash/ui/input';
import { Copy, Download, FileText } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { showMessage } from '../../app/messages';
import { notDone } from '../../app/use-areas';
import { ONBOARDING } from '../leads/model';
import { SidePart } from '../leads/record';
import type { Outcome } from '../leads/types';
import { dayAndTime } from '../shared/format';
import { Facts, Panel, PrototypeNote } from '../shared/panel';
import { TextLink } from '../shared/text-link';
import type { Words } from '../shared/words';
import { changedSince, fileSize, linkWorks, QUESTIONS } from './model';
import { ReviewDialog, type Answer, type Decision } from './review-dialog';
import type { ClientForm, Document, OnboardingRequest } from './types';

const EMAIL_KINDS = {
    invitation: 'Invitation',
    submitted: 'Alert to you: answers arrived',
    corrected: 'Request for a change',
    accepted: 'Acceptance',
};
/** The mail server takes a message. Nobody knows whether it was read. */
const EMAIL_STATES = {
    pending: 'Waiting to be sent',
    sending: 'Being sent',
    sent: 'Handed to the mail server',
    cancelled: 'Cancelled',
    uncertain: 'Not known whether it was sent',
};
export const SCANS: Record<Document['scan_state'], { label: string; variant: 'neutral' | 'warning' | 'danger' }> = {
    clean: { label: 'Checked', variant: 'neutral' },
    pending: { label: 'Being checked', variant: 'warning' },
    rejected: { label: 'Did not pass', variant: 'danger' },
};

const factsOf = (form: ClientForm, changed: (keyof ClientForm)[] = []) =>
    QUESTIONS.map(({ key, label }) => ({
        label,
        value: form[key],
        note: changed.includes(key) && <Badge variant="accent">Changed</Badge>,
    }));

/** One request: what the client sent, the decision about it, and who can still open the form. */
export function RequestRecord({
    request,
    words,
    now,
    canWrite,
    link,
    leadHref,
    clientHref,
    onDecide,
    onRevoke,
    onDone,
}: {
    request: OnboardingRequest;
    words: Words;
    now: Date;
    canWrite: boolean;
    /** The address of the form, on the one occasion that the server sends it. */
    link?: string;
    leadHref: string;
    clientHref: string;
    onDecide: (decision: Decision, answer: Answer) => Promise<Outcome>;
    onRevoke: () => Promise<Outcome>;
    /** `renew` opens the question for a new link. */
    onDone: (decision: Decision, emailed: boolean, renew: () => void) => void;
}) {
    const [decision, setDecision] = useState<Decision | null>(null);
    const [revoking, setRevoking] = useState(false);
    const { status, brand_name: name, form, documents } = request;
    const works = linkWorks(request, now);
    const sent = status !== 'draft' && request.submissions.length > 0;
    const started = !sent && QUESTIONS.some(({ key }) => form[key]);
    /** Something came in, so a link was opened. Nothing else says so. */
    const used = sent || started;
    /** Set once the buttons that asked are gone with the decision. The focus then goes to the name. */
    const decided = useRef(false);
    const afterDecision = (event: Event) => {
        if (!decided.current) return;
        event.preventDefault();
        decided.current = false;
        document.querySelector<HTMLElement>('#main h1')?.focus();
    };

    return (
        <>
            <header className="mb-6">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <h1 tabIndex={-1} className="min-w-0 wrap-anywhere outline-none">
                        {name}
                    </h1>
                    <Badge variant={ONBOARDING[status].variant}>{ONBOARDING[status].label}</Badge>
                </div>
                <p className="mt-1 text-foreground-soft">{request.label}</p>
            </header>
            {link && <FreshLink link={link} until={dayAndTime(new Date(request.expires_at), now)} />}

            <div className="grid grid-cols-1 items-start gap-x-10 gap-y-8 xl:grid-cols-[minmax(0,1fr)_17rem]">
                <div className="flex min-w-0 flex-col gap-6">
                    {request.correction_note && status !== 'submitted' && (
                        <div className="rounded-lg border border-border bg-surface px-5 py-4 sm:px-6">
                            <p className="text-sm font-semibold text-foreground-soft">
                                {status === 'correction' ? 'You asked for this change' : 'Your last note to the client'}
                            </p>
                            <p className="mt-1 wrap-anywhere whitespace-pre-line">{request.correction_note}</p>
                        </div>
                    )}
                    {sent || started ? (
                        <Panel
                            title={sent ? 'The answers' : 'Saved so far, not sent'}
                            aside={
                                sent && (
                                    <p className="text-sm text-foreground-muted">
                                        Received {dayAndTime(new Date(request.submitted_at!), now)}
                                    </p>
                                )
                            }
                        >
                            {status === 'submitted' && changedSince(request).length > 0 && (
                                <p className="mb-1 text-sm text-foreground-soft">
                                    Sent again after your request. What is different is marked.
                                </p>
                            )}
                            <Facts rows={factsOf(form, status === 'submitted' ? changedSince(request) : [])} />
                            <h3 className="mt-5 mb-1 font-sans text-sm">Files</h3>
                            {documents.length ? (
                                <ul>
                                    {documents.map((file) => (
                                        <FileRow key={file.id} file={file} />
                                    ))}
                                </ul>
                            ) : (
                                <p className="text-sm text-foreground-muted">None.</p>
                            )}
                            {status === 'submitted' && canWrite && (
                                <div
                                    data-save-bar=""
                                    className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] -mx-5 mt-5 -mb-5 flex flex-wrap items-center justify-end gap-2 rounded-b-lg border-t border-border bg-surface px-5 py-3 sm:-mx-6 sm:-mb-6 sm:px-6 md:bottom-0"
                                >
                                    <Button variant="secondary" onClick={() => setDecision('correct')}>
                                        Ask for a change
                                    </Button>
                                    <Button onClick={() => setDecision('accept')}>Accept answers</Button>
                                </div>
                            )}
                        </Panel>
                    ) : (
                        <Panel title={status === 'revoked' ? 'Nothing was sent' : 'Waiting for your client'}>
                            <p className="max-w-prose text-foreground-soft">
                                {status === 'revoked'
                                    ? 'Access ended before any answers came in.'
                                    : works
                                      ? `The answers appear here when your client sends them. The link works until ${dayAndTime(new Date(request.expires_at), now)}.`
                                      : 'The link expired before any answers came in. Make a new one to go on.'}
                            </p>
                        </Panel>
                    )}
                    {request.submissions.length > 1 && (
                        <Panel title="Earlier answers">
                            {request.submissions.slice(1).map((submission) => (
                                <details
                                    key={submission.revision}
                                    className="border-t border-border-subtle first:border-t-0"
                                >
                                    <summary className="flex min-h-control cursor-pointer items-center text-sm font-semibold">
                                        Sent {dayAndTime(new Date(submission.consent_at), now)}
                                    </summary>
                                    <Facts rows={factsOf(submission.snapshot)} />
                                </details>
                            ))}
                        </Panel>
                    )}
                    {status !== 'revoked' && (
                        <PrototypeNote title="Prototype: the other side">
                            <p className="mt-1 max-w-prose">
                                Open the page as your client does, in this window. Reloading the browser starts the
                                invented data again.
                            </p>
                            <TextLink href={clientHref}>Open the client’s page</TextLink>
                        </PrototypeNote>
                    )}
                </div>

                <aside
                    aria-label="Access and history"
                    className="grid content-start gap-x-10 gap-y-7 md:grid-cols-2 xl:grid-cols-1"
                >
                    <SidePart title="Who can open the form">
                        <p className="text-sm">
                            {status === 'revoked'
                                ? 'Nobody outside. Access was ended and cannot be given back.'
                                : works
                                  ? `${used ? 'Whoever opened the last link, in that browser' : 'Whoever opens the link first, in that browser'}, for up to 24 hours from then. ${used ? 'After that your client needs a new link, or the one in an email about your decision.' : `A link that nobody opened stops working ${dayAndTime(new Date(request.expires_at), now)}.`}`
                                  : 'Nobody outside. The link has expired.'}
                        </p>
                        {status !== 'revoked' && canWrite && (
                            <div className="mt-2 -ml-4 flex flex-col items-start">
                                <Button variant="ghost" onClick={() => setDecision('renew')}>
                                    Make a new link
                                </Button>
                                <Button
                                    variant="ghost"
                                    className="text-danger hover:bg-danger-soft hover:text-danger"
                                    onClick={() => setRevoking(true)}
                                >
                                    Revoke access
                                </Button>
                            </div>
                        )}
                        {status === 'revoked' && canWrite && (
                            <p className="mt-1 text-sm text-foreground-muted">Start a new request if you need one.</p>
                        )}
                    </SidePart>
                    <SidePart title={words.One}>
                        <TextLink href={leadHref}>Open {name}</TextLink>
                    </SidePart>
                    {canWrite && (
                        <SidePart title="Emails">
                            {request.emails.length ? (
                                <ul className="flex flex-col gap-2 text-sm">
                                    {request.emails.map(({ id, kind, state, created_at }) => (
                                        <li key={id}>
                                            {EMAIL_KINDS[kind]}
                                            <span className="block text-foreground-muted">
                                                {EMAIL_STATES[state]}, {dayAndTime(new Date(created_at), now)}
                                            </span>
                                            {state === 'uncertain' && (
                                                <span className="block text-warning">
                                                    Ask your client whether it arrived before you send another.
                                                </span>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <p className="text-sm text-foreground-muted">None was asked for.</p>
                            )}
                        </SidePart>
                    )}
                </aside>
            </div>

            <ReviewDialog
                decision={decision}
                name={name}
                expired={!works}
                notified={request.notify_submission}
                onDecide={onDecide}
                onDone={(done, emailed) => {
                    decided.current = true;
                    onDone(done, emailed, () => setDecision('renew'));
                }}
                onClose={() => setDecision(null)}
                onCloseAutoFocus={afterDecision}
            />
            <ConfirmDialog
                open={revoking}
                onOpenChange={setRevoking}
                title={`Revoke the access of ${name}?`}
                description={`The link and any form that is open with it stop working at once, and your client can no longer read or change the answers.${sent ? ' The answers stay here for you.' : ''} This cannot be undone; a new request starts empty.`}
                action="Revoke access"
                onConfirm={async () => {
                    const outcome = await onRevoke();
                    if (!outcome.ok) return notDone('Access was not revoked.', outcome);
                    decided.current = true;
                    showMessage({ kind: 'done', title: `${name} can no longer open the form.` });
                    return undefined;
                }}
                onCloseAutoFocus={afterDecision}
            />
        </>
    );
}

function FileRow({ file: { name, size, scan_state } }: { file: Document }) {
    const { label, variant } = SCANS[scan_state];
    return (
        <li className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border-subtle py-2 first:border-t-0">
            <FileText aria-hidden="true" className="size-4 shrink-0 text-foreground-muted" />
            <p className="min-w-0 flex-1 basis-40 wrap-anywhere">
                {name} <span className="text-sm text-foreground-muted tabular-nums">{fileSize(size)}</span>
            </p>
            <Badge variant={variant}>{label}</Badge>
            {scan_state === 'clean' && (
                <Button
                    variant="ghost"
                    aria-label={`Download ${name}`}
                    onClick={() =>
                        showMessage({ kind: 'done', title: `${name}: the prototype does not create files.` })
                    }
                >
                    <Download aria-hidden="true" />
                    Download
                </Button>
            )}
        </li>
    );
}

/** A link that the server sends once. */
export function FreshLink({
    link,
    until,
    title = 'Send this link to your client',
    children,
}: {
    link: string;
    until: string;
    title?: string;
    children?: ReactNode;
}) {
    const field = useRef<HTMLInputElement>(null);
    async function copy() {
        try {
            await navigator.clipboard.writeText(link);
            showMessage({ kind: 'done', title: 'Link copied.' });
        } catch {
            field.current?.select();
            showMessage({
                kind: 'error',
                title: 'The browser did not copy it',
                text: 'It is selected now. Copy it yourself.',
            });
        }
    }
    return (
        <section
            aria-label={title}
            className="mb-6 rounded-lg border border-primary/30 bg-primary-wash px-5 py-4 sm:px-6"
        >
            <h2 className="font-sans text-base">{title}</h2>
            <p className="mt-1 max-w-prose text-sm text-foreground-soft">
                {children ??
                    'It opens once, so your client should use the browser they want to fill the form in with. The form stays open there for up to 24 hours.'}{' '}
                It works until {until}. You only see it now; WeavDash cannot show it again.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
                <Input
                    ref={field}
                    readOnly
                    aria-label="The link"
                    value={link}
                    onFocus={(event) => event.target.select()}
                    className="min-w-0 flex-1 basis-56 bg-surface"
                />
                <Button onClick={() => void copy()}>
                    <Copy aria-hidden="true" />
                    Copy link
                </Button>
            </div>
        </section>
    );
}
