import { Badge } from '@weavdash/ui/badge';
import { Button } from '@weavdash/ui/button';
import { Checkbox } from '@weavdash/ui/checkbox';
import { cn } from '@weavdash/ui/cn';
import { ConfirmDialog } from '@weavdash/ui/confirm-dialog';
import { CheckboxField, Field } from '@weavdash/ui/field';
import { Input } from '@weavdash/ui/input';
import { Wordmark } from '@weavdash/ui/logo';
import { Notice } from '@weavdash/ui/notice';
import { PageState } from '@weavdash/ui/page-state';
import { Status } from '@weavdash/ui/status';
import { Textarea } from '@weavdash/ui/textarea';
import { Check, Clock, FileText, LockKeyhole, Plus, Save, ShieldOff } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { afterDraw } from '../../app/save';
import type { Outcome } from '../leads/types';
import { Facts } from '../shared/panel';
import { Loop } from '../shared/thread';
import { checkFile, fileSize, QUESTIONS } from './model';
import { SCANS } from './record';
import { FILE_LIMIT, SESSION_HOURS, type ClientForm, type Document, type OnboardingRequest } from './types';
import { useClientForm, type ClientActions, type ClientState } from './use-client-form';

/** A page for someone without an account: no navigation, nothing about the workspace but the title it chose. */
export function ClientFrame({ children }: { children: ReactNode }) {
    return (
        <div className="mx-auto flex max-w-2xl flex-col px-4 pt-5 pb-16 sm:px-6 sm:pt-8">
            <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <Wordmark className="text-base [&_svg]:size-7" />
                <p className="flex items-center gap-1.5 text-sm text-foreground-soft">
                    <LockKeyhole aria-hidden="true" className="size-4" />
                    Private form
                </p>
            </header>
            <main id="main" tabIndex={-1} className="mt-8 outline-none sm:mt-12">
                {children}
            </main>
        </div>
    );
}

/** Before the link is used up. The choice of the browser cannot be taken back, so it is said first. */
export function ClientOpening({ onOpen }: { onOpen: () => Promise<Outcome> }) {
    const [pending, setPending] = useState(false);
    const [failed, setFailed] = useState(false);
    return (
        <ClientFrame>
            <Loop className="h-14 w-12" />
            <h1 tabIndex={-1} className="mt-4 outline-none">
                You have a private form
            </h1>
            <p className="mt-3 text-foreground-soft">
                Someone you are planning to work with uses WeavDash to collect the details in one place. You need no
                account.
            </p>
            <div className="mt-6 rounded-lg border border-border bg-surface p-5">
                <p className="font-semibold">Open it where you want to fill it in</p>
                <p className="mt-1 text-sm text-foreground-soft">
                    The link works once. The form then stays open in this browser for up to 24 hours, so you can leave
                    and come back.
                </p>
                {failed && (
                    <Notice kind="error" title="The form did not open" className="mt-4">
                        <p>
                            There was no answer. Try again. If the link no longer works then, ask the person who sent it
                            for a new one.
                        </p>
                    </Notice>
                )}
                <Status>{pending ? 'Opening…' : ''}</Status>
                <Button
                    pending={pending}
                    className="mt-4 w-full sm:w-auto"
                    onClick={() => {
                        setPending(true);
                        setFailed(false);
                        void onOpen().then(({ ok }) => {
                            setPending(false);
                            setFailed(!ok);
                            if (ok) afterDraw(() => document.querySelector<HTMLElement>('#main h1')?.focus());
                        });
                    }}
                >
                    Open the form
                </Button>
            </div>
        </ClientFrame>
    );
}

/** The server gives the same answer for a link that is wrong, used, expired or withdrawn, so this names them all. */
export function ClientClosed() {
    return (
        <ClientFrame>
            <PageState kind="paused" heading="h1" title="This form cannot be opened" className="px-0 py-4">
                The link may have expired, been used in another browser or been withdrawn. Ask the person who sent it to
                you for a new one.
            </PageState>
        </ClientFrame>
    );
}

const PROMISES = [
    {
        Icon: Clock,
        text: `This form stays open in this browser for up to ${SESSION_HOURS} hours after you opened the link. Later you need a new link from the person who sent it.`,
    },
    {
        Icon: Save,
        text: 'What you save is kept, also for a new link. Whoever sent you the link can read it.',
    },
    {
        Icon: ShieldOff,
        text: 'Leave out tax numbers, bank details, permits and delivery addresses. Nobody needs them here.',
    },
];

/** The form as the client has it: to fill in, to change after a request, or only to read. */
export function ClientPage({
    request,
    steps,
    actions,
}: {
    request: OnboardingRequest;
    /** One question after the other, instead of one page. */
    steps: boolean;
    actions: ClientActions;
}) {
    const { status, label, correction_note: note } = request;
    const editable = status === 'draft' || status === 'correction';
    return (
        <ClientFrame>
            <h1 tabIndex={-1} className="wrap-anywhere outline-none sm:text-2xl">
                {label}
            </h1>
            {editable ? (
                <>
                    <p className="mt-3 text-foreground-soft">
                        {status === 'correction'
                            ? 'Your answers came back with a question. Everything you wrote is still here.'
                            : 'The details of your work together, in one place. You need no account.'}
                    </p>
                    {status === 'correction' && (
                        <div className="mt-6 rounded-lg border border-primary/30 bg-primary-wash px-5 py-4">
                            <h2 className="font-sans text-sm">What should change</h2>
                            <p className="mt-1 wrap-anywhere whitespace-pre-line">{note}</p>
                        </div>
                    )}
                    <ul className="mt-5 flex flex-col gap-2 text-sm text-foreground-soft">
                        {PROMISES.map(({ Icon, text }) => (
                            <li key={text} className="flex gap-2.5">
                                <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                                {text}
                            </li>
                        ))}
                    </ul>
                    <ClientForms request={request} steps={steps} actions={actions} />
                </>
            ) : (
                <Sent request={request} />
            )}
        </ClientFrame>
    );
}

/** After sending: what happens now, and what was sent. */
function Sent({ request: { status, form, documents, correction_note: note } }: { request: OnboardingRequest }) {
    const accepted = status === 'accepted';
    return (
        <>
            <div className="mt-6 flex items-start gap-4 rounded-lg border border-success/30 bg-success-soft px-5 py-5">
                <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-success text-primary-foreground">
                    <Check aria-hidden="true" strokeWidth={3} className="size-4" />
                </span>
                <div className="min-w-0">
                    <h2>{accepted ? 'Your answers are accepted' : 'Your answers are sent'}</h2>
                    <p className="mt-1 text-foreground-soft">
                        {accepted
                            ? `Nothing more is needed. You can read the form in this browser for up to ${SESSION_HOURS} hours after you opened it, and no longer change it.`
                            : `They will be read now. If something is missing, you can change them: here, if you opened the form less than ${SESSION_HOURS} hours ago, or with a new link. You can close the page.`}
                    </p>
                    {accepted && note && <p className="mt-3 wrap-anywhere whitespace-pre-line">{note}</p>}
                </div>
            </div>
            <section className="mt-6 rounded-lg border border-border bg-surface px-5 py-4" aria-labelledby="sent">
                <h2 id="sent">What you sent</h2>
                <Facts rows={QUESTIONS.map(({ key, label }) => ({ label, value: form[key] }))} />
                <h3 className="mt-3 mb-1 font-sans text-sm">Files</h3>
                {documents.length ? (
                    <ul className="text-sm">
                        {documents.map(({ id, name, size }) => (
                            <li key={id} className="py-1 wrap-anywhere">
                                {name} <span className="text-foreground-muted">{fileSize(size)}</span>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="text-sm text-foreground-muted">None.</p>
                )}
            </section>
        </>
    );
}

const STEPS = [
    { title: 'Who you are', keys: ['business_name', 'contact_name', 'business_email', 'website'] },
    { title: 'What it is about', keys: ['brief'] },
    { title: 'Files', keys: [] },
    { title: 'Check and send', keys: [] },
] satisfies { title: string; keys: (keyof ClientForm)[] }[];

function ClientForms({
    request,
    steps,
    actions,
}: {
    request: OnboardingRequest;
    steps: boolean;
    actions: ClientActions;
}) {
    const prefix = useId();
    const state = useClientForm(request, actions);
    const [step, setStep] = useState(0);
    const [consent, setConsent] = useState(false);
    const [consentError, setConsentError] = useState(false);
    const problem = useRef<HTMLDivElement>(null);
    const { form, problem: shown, pending, clean, saved } = state;
    const fieldId = (key: string) => `${prefix}-${key}`;
    const focusField = (key: string) => afterDraw(() => document.getElementById(fieldId(key))?.focus());
    const waiting = request.documents.find(({ scan_state }) => scan_state !== 'clean');

    // A problem can be far from the button that met it.
    useEffect(() => {
        if (shown) problem.current?.scrollIntoView({ block: 'nearest' });
    }, [shown]);

    const save = () => {
        const wrong = state.check(false);
        if (!wrong) {
            void state.save();
            return;
        }
        if (steps) setStep(STEPS.findIndex(({ keys }) => (keys as string[]).includes(wrong)));
        focusField(wrong);
    };
    const submit = () => {
        const wrong = state.check(true);
        if (wrong) {
            if (steps) setStep(STEPS.findIndex(({ keys }) => (keys as string[]).includes(wrong)));
            focusField(wrong);
            return;
        }
        setConsentError(!consent);
        if (!consent) {
            focusField('consent');
            return;
        }
        void state.submit().then((sent) => {
            if (!sent) return;
            window.scrollTo({ top: 0 });
            afterDraw(() => document.querySelector<HTMLElement>('#main h1')?.focus({ preventScroll: true }));
        });
    };
    /** Goes to another step and starts at its title. */
    const goTo = (next: number) => {
        flushSync(() => setStep(next));
        document.getElementById(fieldId('step'))?.focus();
    };
    const next = async () => {
        const wrong = state.check(true, STEPS[step]!.keys);
        if (wrong) focusField(wrong);
        else if (clean || (await state.save())) goTo(step + 1);
    };

    const parts = [
        <AboutYou key="you" state={state} fieldId={fieldId} />,
        <AboutWork key="work" state={state} fieldId={fieldId} />,
        <Files
            key="files"
            documents={request.documents}
            state={state}
            sentBefore={request.submissions.flatMap(({ documents }) => documents)}
        />,
    ];
    const send = (
        <div className="flex flex-col gap-4">
            {waiting && (
                <p className="text-sm text-foreground-soft">
                    {waiting.scan_state === 'pending'
                        ? `${waiting.name} is still being checked. You can send the form in a moment.`
                        : `${waiting.name} did not pass the check. Remove it before you send the form.`}
                </p>
            )}
            <CheckboxField
                id={fieldId('consent')}
                required
                label="I agree to share this form and its files with the creator who asked for it, for this work."
                error={consentError ? 'Agree to this before you send the form.' : undefined}
            >
                <Checkbox
                    checked={consent}
                    onCheckedChange={(on) => {
                        setConsent(on === true);
                        setConsentError(false);
                    }}
                />
            </CheckboxField>
            <p className="text-sm text-foreground-muted">
                After sending you can read the form here for as long as it stays open, but not change it, unless you are
                asked to.
            </p>
        </div>
    );
    const savedText = pending === 'save' ? 'Saving…' : clean ? (saved ? 'Saved' : '') : 'Not saved yet';
    const bar = 'sticky bottom-0 -mx-4 mt-8 border-t border-border bg-background px-4 py-3 sm:-mx-6 sm:px-6';

    return (
        <div className="mt-8">
            <div ref={problem} className="scroll-mt-4">
                {shown && (
                    <Notice kind={shown.kind} title={shown.title} className="mb-6">
                        <p>{shown.text}</p>
                    </Notice>
                )}
            </div>
            <Status>
                {pending
                    ? { save: 'Saving…', submit: 'Sending…', upload: 'Adding the file…', remove: 'Removing the file…' }[
                          pending
                      ]
                    : saved && clean
                      ? 'Saved'
                      : ''}
            </Status>
            {steps ? (
                <>
                    <StepThread step={step} />
                    <h2 id={fieldId('step')} tabIndex={-1} className="mt-3 rounded-sm outline-none">
                        <span className="block font-sans text-sm font-semibold text-foreground-soft">
                            Step {step + 1} of {STEPS.length}
                        </span>
                        {STEPS[step]!.title}
                    </h2>
                    <div className="mt-4 rounded-lg border border-border bg-surface p-5 sm:p-6">
                        {parts[step] ?? (
                            <>
                                <Facts rows={QUESTIONS.map(({ key, label }) => ({ label, value: form[key] }))} />
                                <p className="mt-2 mb-5 border-t border-border-subtle pt-3 text-sm text-foreground-soft">
                                    {request.documents.length
                                        ? `Files: ${request.documents.map(({ name }) => name).join(', ')}`
                                        : 'No files.'}
                                </p>
                                {send}
                            </>
                        )}
                    </div>
                    <div className={cn(bar, 'flex items-center justify-between gap-3')}>
                        {step > 0 ? (
                            <Button variant="secondary" onClick={() => goTo(step - 1)}>
                                Back
                            </Button>
                        ) : (
                            <span />
                        )}
                        <span className="text-sm text-foreground-muted">{savedText}</span>
                        {step < 3 ? (
                            <Button pending={pending === 'save'} onClick={() => void next()}>
                                Save and go on
                            </Button>
                        ) : (
                            <Button pending={pending === 'submit'} onClick={submit}>
                                Send answers
                            </Button>
                        )}
                    </div>
                </>
            ) : (
                <>
                    <div className="flex flex-col gap-5">
                        {parts.map((part, index) => (
                            <Section key={STEPS[index]!.title} title={STEPS[index]!.title}>
                                {part}
                            </Section>
                        ))}
                        <Section title="Send">{send}</Section>
                    </div>
                    <div className={cn(bar, 'flex flex-wrap items-center justify-end gap-x-3 gap-y-2')}>
                        <span className="mr-auto text-sm text-foreground-muted">{savedText}</span>
                        <Button variant="secondary" pending={pending === 'save'} onClick={save}>
                            Save for later
                        </Button>
                        <Button pending={pending === 'submit'} onClick={submit}>
                            Send answers
                        </Button>
                    </div>
                </>
            )}
        </div>
    );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
    const id = useId();
    return (
        <section aria-labelledby={id} className="rounded-lg border border-border bg-surface p-5 sm:p-6">
            <h2 id={id} className="mb-4">
                {title}
            </h2>
            {children}
        </section>
    );
}

/** How far the steps have come: the thread of the product, with one loop for each step. The title says it in words. */
function StepThread({ step }: { step: number }) {
    return (
        <div aria-hidden="true" className="flex items-center">
            {STEPS.map(({ title }, index) => (
                <span key={title} className={cn('flex items-center', index > 0 && 'flex-1')}>
                    {index > 0 && (
                        <span
                            className={cn(
                                'h-0.5 flex-1',
                                index <= step
                                    ? 'bg-progress forced-colors:bg-[Highlight]'
                                    : 'bg-border-control forced-colors:bg-[GrayText]',
                            )}
                        />
                    )}
                    <span
                        className={cn(
                            'size-3.5 rounded-full border-2',
                            index < step
                                ? 'border-progress bg-progress forced-colors:border-[Highlight] forced-colors:bg-[Highlight]'
                                : index === step
                                  ? 'border-primary bg-surface forced-colors:border-[Highlight]'
                                  : 'border-border-control bg-surface forced-colors:border-[GrayText]',
                        )}
                    />
                </span>
            ))}
        </div>
    );
}

interface PartProps {
    state: ClientState;
    fieldId: (key: string) => string;
}

function useText({ state: { form, errors, clashes, change }, fieldId }: PartProps) {
    return (key: keyof ClientForm) => ({
        field: {
            id: fieldId(key),
            error: errors[key],
            hint:
                clashes[key] === undefined ? undefined : (
                    <span className="font-medium text-warning">
                        {clashes[key] ? `Saved in another window: ${clashes[key]}` : 'Emptied in another window'}
                    </span>
                ),
        },
        control: {
            value: form[key],
            onChange: (event: { target: { value: string } }) => change({ [key]: event.target.value }),
        },
    });
}

function AboutYou(props: PartProps) {
    const text = useText(props);
    const [business, contact, email, website] = (
        ['business_name', 'contact_name', 'business_email', 'website'] as const
    ).map(text);
    return (
        <div className="flex flex-col gap-5">
            <Field label="Your name or business" required {...business!.field}>
                <Input autoComplete="organization" {...business!.control} />
            </Field>
            <Field label="Contact person" required {...contact!.field}>
                <Input autoComplete="name" {...contact!.control} />
            </Field>
            <Field label="Email" required {...email!.field}>
                <Input type="email" autoComplete="email" {...email!.control} />
            </Field>
            <Field label="Website" {...website!.field} hint={website!.field.hint ?? 'If you have one.'}>
                <Input type="url" autoComplete="url" placeholder="https://" {...website!.control} />
            </Field>
        </div>
    );
}

function AboutWork(props: PartProps) {
    const { field, control } = useText(props)('brief');
    return (
        <Field
            label="Tell us about the work"
            required
            {...field}
            hint={field.hint ?? 'What you would like, where it will be used, and any dates that matter.'}
        >
            <Textarea className="min-h-40" {...control} />
        </Field>
    );
}

/** Files are added and removed at once, apart from the text. */
function Files({
    documents,
    sentBefore,
    state: { pending, upload, remove },
}: {
    documents: Document[];
    /** The ids of files that came with answers sent before. They stay. */
    sentBefore: string[];
    state: ClientState;
}) {
    const input = useRef<HTMLInputElement>(null);
    const button = useRef<HTMLButtonElement>(null);
    const [error, setError] = useState<string>();
    const [removing, setRemoving] = useState<Document | null>(null);
    const full = documents.length >= FILE_LIMIT;
    return (
        <div>
            <p className="text-sm text-foreground-soft">
                If something helps to explain the work. PDF, PNG, JPEG or plain text, up to 2 MB each and {FILE_LIMIT}{' '}
                in all.
            </p>
            {documents.length > 0 && (
                <ul className="mt-3">
                    {documents.map((file) => (
                        <li
                            key={file.id}
                            className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border-subtle py-2"
                        >
                            <FileText aria-hidden="true" className="size-4 shrink-0 text-foreground-muted" />
                            <p className="min-w-0 flex-1 basis-40 wrap-anywhere">
                                {file.name}{' '}
                                <span className="text-sm text-foreground-muted tabular-nums">
                                    {fileSize(file.size)}
                                </span>
                            </p>
                            <Badge variant={SCANS[file.scan_state].variant}>{SCANS[file.scan_state].label}</Badge>
                            {!sentBefore.includes(file.id) && (
                                <Button
                                    variant="ghost"
                                    aria-label={`Remove ${file.name}`}
                                    disabled={pending !== null}
                                    onClick={() => setRemoving(file)}
                                >
                                    Remove
                                </Button>
                            )}
                        </li>
                    ))}
                </ul>
            )}
            <Status>
                {documents
                    .filter(({ scan_state }) => scan_state !== 'pending')
                    .map(({ name, scan_state }) => `${name}: ${SCANS[scan_state].label}`)
                    .at(-1) ?? ''}
            </Status>
            <input
                ref={input}
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.txt"
                aria-label="Choose a file"
                tabIndex={-1}
                className="sr-only"
                onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (!file) return;
                    const wrong = checkFile(file, documents.length);
                    setError(wrong);
                    // Only the name and the size are used. The file never leaves the device.
                    if (!wrong) void upload({ name: file.name, size: file.size });
                }}
            />
            <div aria-live="polite">{error && <p className="mt-3 text-sm text-danger">{error}</p>}</div>
            {full ? (
                <p className="mt-3 text-sm text-foreground-muted">That is the most this form can hold.</p>
            ) : (
                <Button
                    ref={button}
                    variant="secondary"
                    className="mt-4"
                    pending={pending === 'upload'}
                    onClick={() => input.current?.click()}
                >
                    <Plus aria-hidden="true" />
                    Add a file
                </Button>
            )}
            <ConfirmDialog
                open={removing !== null}
                onOpenChange={(open) => !open && setRemoving(null)}
                title={`Remove ${removing?.name ?? ''}?`}
                description="It is deleted from this form, and the person who sent you the link can no longer open it. You can add it again."
                action="Remove file"
                onConfirm={async () => {
                    // A failure is shown above the form.
                    await remove(removing!.id);
                }}
                onCloseAutoFocus={(event) => {
                    event.preventDefault();
                    (button.current ?? document.querySelector<HTMLElement>('#main h1'))?.focus();
                }}
            />
        </div>
    );
}
