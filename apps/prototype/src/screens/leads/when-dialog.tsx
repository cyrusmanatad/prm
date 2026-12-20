import { Button } from '@weavdash/ui/button';
import { cn } from '@weavdash/ui/cn';
import {
    Dialog,
    DialogBody,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@weavdash/ui/dialog';
import { Field } from '@weavdash/ui/field';
import { Input } from '@weavdash/ui/input';
import { Notice } from '@weavdash/ui/notice';
import { Status } from '@weavdash/ui/status';
import { useId, useRef, useState, type FormEvent } from 'react';
import { shortDay } from '../shared/format';
import { DELAYS, fieldValue, inDays } from './model';
import { PRESSED } from './parts';
import type { Outcome } from './types';

export interface WhenQuestion {
    title: string;
    description: string;
    action: string;
    /** The text of a reminder. A next action has only a date. */
    text?: string;
    due: Date | null;
    onSave: (due: Date, text: string) => Promise<Outcome<unknown>>;
}

/** Asks for a day, and for a reminder also what it is about. */
export function WhenDialog({
    question,
    now,
    onClose,
    onCloseAutoFocus,
}: {
    question: WhenQuestion | null;
    now: Date;
    onClose: () => void;
    onCloseAutoFocus: (event: Event) => void;
}) {
    return (
        <Dialog open={question !== null} onOpenChange={(open) => !open && onClose()}>
            <DialogContent onInteractOutside={(event) => event.preventDefault()} onCloseAutoFocus={onCloseAutoFocus}>
                {question && <WhenForm {...question} now={now} close={onClose} />}
            </DialogContent>
        </Dialog>
    );
}

function WhenForm({
    title,
    description,
    action,
    text: start,
    due,
    onSave,
    now,
    close,
}: WhenQuestion & { now: Date; close: () => void }) {
    const id = useId();
    const [text, setText] = useState(start ?? '');
    const [when, setWhen] = useState(due ? fieldValue(due) : '');
    const [errors, setErrors] = useState<{ text?: string; when?: string }>({});
    const [problem, setProblem] = useState<{ kind: 'error' | 'conflict'; title: string; text: string }>();
    const [pending, setPending] = useState(false);
    const busy = useRef(false);

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (busy.current) return;
        const found = {
            ...(start !== undefined && !text.trim() && { text: 'Say what to remember.' }),
            ...(!when && { when: 'Choose a day and a time.' }),
        };
        setErrors(found);
        const first = 'text' in found ? 'text' : 'when' in found ? 'when' : null;
        if (first) {
            document.getElementById(`${id}-${first}`)?.focus();
            return;
        }
        busy.current = true;
        setPending(true);
        setProblem(undefined);
        const outcome = await onSave(new Date(when), text.trim());
        busy.current = false;
        setPending(false);
        if (outcome.ok) close();
        else if (outcome.problem === 'conflict')
            setProblem({
                kind: 'conflict',
                title: 'Someone else changed this first',
                text: 'Save again to keep what is typed here.',
            });
        else
            setProblem({
                kind: 'error',
                title: 'Not saved',
                text:
                    outcome.problem === 'refused'
                        ? outcome.message
                        : 'WeavDash did not answer. What you typed is still here; try again.',
            });
    }

    return (
        <form noValidate onSubmit={(event) => void submit(event)} className="flex min-h-0 flex-col gap-6">
            <DialogHeader>
                <DialogTitle>{title}</DialogTitle>
                <DialogDescription>{description}</DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-5">
                {problem && (
                    <Notice kind={problem.kind} title={problem.title}>
                        <p>{problem.text}</p>
                    </Notice>
                )}
                {start !== undefined && (
                    <Field id={`${id}-text`} label="What to remember" required error={errors.text}>
                        <Input
                            value={text}
                            maxLength={240}
                            autoComplete="off"
                            onChange={(event) => {
                                setText(event.target.value);
                                setErrors({ ...errors, text: undefined });
                            }}
                        />
                    </Field>
                )}
                <div>
                    <Field id={`${id}-when`} label="Day and time" required error={errors.when}>
                        <Input
                            type="datetime-local"
                            value={when}
                            onChange={(event) => {
                                setWhen(event.target.value);
                                setErrors({ ...errors, when: undefined });
                            }}
                        />
                    </Field>
                    <div role="group" aria-label="Quick choices" className="mt-2 flex flex-wrap gap-2">
                        {DELAYS.map(({ text: name, days }) => {
                            const date = inDays(now, days);
                            return (
                                <Button
                                    key={name}
                                    variant="secondary"
                                    className={cn('px-3 font-medium', PRESSED)}
                                    aria-pressed={when === fieldValue(date)}
                                    onClick={() => {
                                        setWhen(fieldValue(date));
                                        setErrors({ ...errors, when: undefined });
                                    }}
                                >
                                    {name}
                                    <span className="text-foreground-muted">{shortDay(date)}</span>
                                </Button>
                            );
                        })}
                    </div>
                </div>
                <Status>{pending ? 'Saving…' : ''}</Status>
            </DialogBody>
            <DialogFooter>
                <Button variant="secondary" disabled={pending} onClick={close}>
                    Cancel
                </Button>
                <Button type="submit" pending={pending}>
                    {action}
                </Button>
            </DialogFooter>
        </form>
    );
}
