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
            'The form closes for good: your client can read it, but not change it. The stage does not change by itself.',
        note: { label: 'A note for your client', hint: 'They see it on the form. You can leave it empty.' },
        email: 'Tell your client by email',
        action: 'Accept answers',
        failed: 'Not accepted.',
    },
    correct: {
        title: (name: string) => `Ask ${name} for a change`,
        description: 'The form opens again with everything that was filled in, and your words at the top.',
        note: { label: 'What should change', hint: 'Be specific. Your client reads exactly this.' },
        email: 'Tell your client by email',
        action: 'Ask for the change',
        failed: 'Not sent back.',
    },
    renew: {
        title: () => 'Make a new link?',
        description:
            'The link before it stops working, and so does a form that is open with it. What your client saved stays.',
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
    onDecide,
    onDone,
    onClose,
    onCloseAutoFocus,
}: {
    decision: Decision | null;
    name: string;
    /** The link has expired, so an email with a way back to the form is refused. */
    expired: boolean;
    onDecide: (decision: Decision, answer: Answer) => Promise<Outcome>;
    onDone: (decision: Decision, emailed: boolean) => void;
    onClose: () => void;
    onCloseAutoFocus: (event: Event) => void;
}) {
    const busyRef = useRef(false);
    return (
        <Dialog open={decision !== null} onOpenChange={(open) => !open && !busyRef.current && onClose()}>
            <DialogContent onInteractOutside={(event) => event.preventDefault()} onCloseAutoFocus={onCloseAutoFocus}>
                {decision && <Form {...{ decision, name, expired, onDecide, onDone, onClose, busyRef }} />}
            </DialogContent>
        </Dialog>
    );
}

function Form({
    decision,
    name,
    expired,
    onDecide,
    onDone,
    onClose,
    busyRef,
}: Omit<Parameters<typeof ReviewDialog>[0], 'decision' | 'onCloseAutoFocus'> & {
    decision: Decision;
    busyRef: React.RefObject<boolean>;
}) {
    const id = useId();
    const text = TEXTS[decision];
    const [note, setNote] = useState('');
    const [email, setEmail] = useState(NO_EMAIL);
    const [notify, setNotify] = useState(true);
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
            <DialogHeader>
                <DialogTitle>{text.title(name)}</DialogTitle>
                <DialogDescription>{text.description}</DialogDescription>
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
                        The link has expired, so no email can be sent with this. Make a new link if your client needs to
                        open the form again.
                    </p>
                ) : (
                    <EmailChoice
                        id={`${id}-email`}
                        label={text.email}
                        hint={
                            decision === 'renew'
                                ? 'You see the link in either case and can send it yourself.'
                                : 'It holds a private way back to the form, and not your words. Without it, tell them yourself.'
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
                <Button variant="secondary" disabled={pending} onClick={onClose}>
                    {problem?.final ? 'Close' : 'Cancel'}
                </Button>
                {!problem?.final && (
                    <Button type="submit" pending={pending}>
                        {text.action}
                    </Button>
                )}
            </DialogFooter>
        </form>
    );
}
