import { Button } from '@weavdash/ui/button';
import { Checkbox } from '@weavdash/ui/checkbox';
import {
    Dialog,
    DialogBody,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@weavdash/ui/dialog';
import { CheckboxField, Field } from '@weavdash/ui/field';
import { Notice } from '@weavdash/ui/notice';
import { Status } from '@weavdash/ui/status';
import { Textarea } from '@weavdash/ui/textarea';
import { useId, useRef, useState, type FormEvent } from 'react';
import type { Outcome } from '../leads/types';
import { checkEmail, EmailChoice, NO_EMAIL, recipientOf } from './email-choice';

export type Decision = 'accept' | 'correct' | 'renew';
export interface Answer {
    note: string;
    recipient: string;
    notify: boolean;
}

const TEXTS = {
    accept: {
        title: (name: string) => `Accept the answers of ${name}?`,
        description:
            'Nobody can change the form after this. Your client can still read it while it is open in their browser, for up to 24 hours after they opened it. The stage does not change by itself.',
        note: { label: 'A note for your client', hint: 'They see it on the form. You can leave it empty.' },
        email: 'Tell your client by email',
        action: 'Accept answers',
        failed: 'Not accepted.',
    },
    correct: {
        title: (name: string) => `Ask ${name} for a change`,
        description:
            'The form can be changed again, with your words at the top. Your client can do that where it is still open, for up to 24 hours after they opened it. Later they need the link in the email below, or a new link from you.',
        note: { label: 'What should change', hint: 'Be specific. Your client reads exactly this.' },
        email: 'Tell your client by email',
        action: 'Ask for the change',
        failed: 'Not sent back.',
    },
    renew: {
        title: (name: string) => `Make a new link for ${name}?`,
        description: (name: string) =>
            `The link before it stops working. If ${name} has the form open, it closes at once, and what is typed there and not saved is lost. What was saved stays.`,
        note: null,
        email: 'Also send the new link by email',
        action: 'Make a new link',
        failed: 'No new link was made.',
    },
};

/** One decision about a request, with the words and the email that go with it. */
export function ReviewDialog({
    decision,
    name,
    expired,
    notified,
    onDecide,
    onDone,
    onClose,
    onCloseAutoFocus,
}: {
    decision: Decision | null;
    name: string;
    /** The link has expired, so an email with a way back to the form is refused. */
    expired: boolean;
    /** Whether an email was asked for when answers arrive. A new link keeps that choice. */
    notified: boolean;
    onDecide: (decision: Decision, answer: Answer) => Promise<Outcome>;
    onDone: (decision: Decision, emailed: boolean) => void;
    onClose: () => void;
    onCloseAutoFocus: (event: Event) => void;
}) {
    const busyRef = useRef(false);
    const cancelRef = useRef<HTMLButtonElement>(null);
    // A new link ends the access of the one before, so it asks as `ConfirmDialog` does, which has no place for the email.
    const ends = decision === 'renew';
    return (
        <Dialog open={decision !== null} onOpenChange={(open) => !open && !busyRef.current && onClose()}>
            <DialogContent
                {...(ends && {
                    role: 'alertdialog',
                    closeButton: false,
                    onOpenAutoFocus: (event: Event) => {
                        event.preventDefault();
                        cancelRef.current?.focus();
                    },
                })}
                onInteractOutside={(event) => event.preventDefault()}
                onCloseAutoFocus={onCloseAutoFocus}
            >
                {decision && (
                    <Form {...{ decision, name, expired, notified, onDecide, onDone, onClose, busyRef, cancelRef }} />
                )}
            </DialogContent>
        </Dialog>
    );
}

function Form({
    decision,
    name,
    expired,
    notified,
    onDecide,
    onDone,
    onClose,
    busyRef,
    cancelRef,
}: Omit<Parameters<typeof ReviewDialog>[0], 'decision' | 'onCloseAutoFocus'> & {
    decision: Decision;
    busyRef: React.RefObject<boolean>;
    cancelRef: React.RefObject<HTMLButtonElement | null>;
}) {
    const id = useId();
    const text = TEXTS[decision];
    const [note, setNote] = useState('');
    const [email, setEmail] = useState(NO_EMAIL);
    const [notify, setNotify] = useState(notified);
    const [errors, setErrors] = useState<{ note?: string; email?: string }>({});
    const [problem, setProblem] = useState<{ title: string; text?: string; final?: boolean }>();
    const [pending, setPending] = useState(false);

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (busyRef.current) return;
        const found = {
            note:
                decision === 'correct' && !note.trim()
                    ? 'Say what should change.'
                    : note.length > 2000
                      ? 'Use 2,000 characters or fewer.'
                      : undefined,
            email: checkEmail(email),
        };
        setErrors(found);
        const first = found.note ? 'note' : found.email ? 'email' : null;
        if (first) return document.getElementById(`${id}-${first}`)?.focus();
        busyRef.current = true;
        setPending(true);
        setProblem(undefined);
        const outcome = await onDecide(decision, { note: note.trim(), recipient: recipientOf(email), notify });
        busyRef.current = false;
        setPending(false);
        if (outcome.ok) {
            onDone(decision, email.on);
            onClose();
        } else if (outcome.problem === 'conflict') {
            setProblem({
                title: text.failed,
                text: `Someone else changed this request first. Close this and look at it again.${note.trim() ? ' Copy your words if you need them.' : ''}`,
                final: true,
            });
        } else {
            setProblem({
                title: text.failed,
                text: outcome.problem === 'refused' ? outcome.message : 'WeavDash did not answer. Try again.',
            });
        }
    }

    return (
        <form noValidate onSubmit={(event) => void submit(event)} className="flex min-h-0 flex-col gap-6">
            <DialogHeader className={decision === 'renew' ? 'pr-0' : undefined}>
                <DialogTitle>{text.title(name)}</DialogTitle>
                <DialogDescription>
                    {typeof text.description === 'string' ? text.description : text.description(name)}
                </DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-5">
                {problem && (
                    <Notice kind={problem.final ? 'conflict' : 'error'} title={problem.title}>
                        <p>{problem.text}</p>
                    </Notice>
                )}
                {text.note && (
                    <Field
                        id={`${id}-note`}
                        label={text.note.label}
                        hint={text.note.hint}
                        required={decision === 'correct'}
                        error={errors.note}
                    >
                        <Textarea
                            value={note}
                            onChange={(event) => {
                                setNote(event.target.value);
                                setErrors({ ...errors, note: undefined });
                            }}
                        />
                    </Field>
                )}
                {expired && decision !== 'renew' ? (
                    <p className="text-sm text-foreground-soft">
                        The link has expired. No email can be sent with this, and your client cannot open the form. Make
                        a new link afterwards{decision === 'correct' ? '' : ', if they should read it'}.
                    </p>
                ) : (
                    <EmailChoice
                        id={`${id}-email`}
                        label={text.email}
                        hint={
                            decision === 'renew'
                                ? 'You see the link in either case and can send it yourself.'
                                : 'It holds a new private link to the form, which opens once, and not your words. Without the email, tell them yourself, and make a new link if their form is closed.'
                        }
                        value={email}
                        error={errors.email}
                        onChange={(next) => {
                            setEmail(next);
                            setErrors({ ...errors, email: undefined });
                        }}
                    />
                )}
                {decision === 'renew' && (
                    <CheckboxField label="Email me when the answers arrive">
                        <Checkbox checked={notify} onCheckedChange={(on) => setNotify(on === true)} />
                    </CheckboxField>
                )}
                <Status>{pending ? 'Saving…' : ''}</Status>
            </DialogBody>
            <DialogFooter>
                <Button ref={cancelRef} variant="secondary" disabled={pending} onClick={onClose}>
                    {problem?.final ? 'Close' : 'Cancel'}
                </Button>
                {!problem?.final && (
                    <Button type="submit" variant={decision === 'renew' ? 'danger' : undefined} pending={pending}>
                        {text.action}
                    </Button>
                )}
            </DialogFooter>
        </form>
    );
}
