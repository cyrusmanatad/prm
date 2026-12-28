import { Button } from '@weavdash/ui/button';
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
import { Status } from '@weavdash/ui/status';
import { useEffect, useId, useRef, useState, type FormEvent, type RefObject } from 'react';
import { showMessage } from '../../../components/messages/messages';
import { shortDay } from '../../../lib/format';
import type { LeadDetail } from '../api/schemas.ts';
import { useUpdateLead } from '../api/writes';
import type { Words } from '../lib/words';
import { isUnclear, refused, type Problem } from '../move/problem';
import { AccessNote, accessStatus, roleChanged, saveButton, type Access } from './access';
import { DELAYS, fieldValue, inDays, UNFINISHED_DATE } from './due';
import { FormProblem } from './form-problem';
import { placeErrors, withNextAction } from './lead-form';
import { nextActionIs, nextActionSet } from './use-lead-actions';

interface NextActionProps {
    /** As it was when the dialog was opened. */
    lead: LeadDetail;
    now: Date;
    words: Words;
    access: Access;
    onClose: () => void;
}

/** Asks for the day and time of the next action. */
export function NextActionDialog({
    open,
    headingRef,
    ...props
}: NextActionProps & {
    open: boolean;
    /** Gets the focus when the button that opened the dialog is gone: there is another one with a date than without. */
    headingRef: RefObject<HTMLElement | null>;
}) {
    const busyRef = useRef(false);
    return (
        <Dialog open={open} onOpenChange={(next) => !next && !busyRef.current && props.onClose()}>
            <DialogContent
                onInteractOutside={(event) => event.preventDefault()}
                // If the button is still there, the dialog then gives it the focus.
                onCloseAutoFocus={() => (headingRef.current ?? document.getElementById('main'))?.focus()}
            >
                <NextActionForm {...props} busyRef={busyRef} />
            </DialogContent>
        </Dialog>
    );
}

/** Mounted anew each time the dialog opens. */
function NextActionForm({
    lead,
    now,
    words,
    access,
    onClose,
    busyRef,
}: NextActionProps & { busyRef: RefObject<boolean> }) {
    const id = useId();
    const { run } = useUpdateLead(lead.id);
    /** The version that the person has seen. A newer one is only used after saying so. */
    const [from, setFrom] = useState(lead);
    const [title] = useState(lead.next_action_due ? 'Change the next action' : 'Set the next action');
    const [when, setWhen] = useState(lead.next_action_due ? fieldValue(new Date(lead.next_action_due)) : '');
    const [error, setError] = useState<string>();
    const [problem, setProblem] = useState<Problem | null>(null);
    const [pending, setPending] = useState(false);
    const input = useRef<HTMLInputElement>(null);
    const problemRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (problem) problemRef.current?.focus();
    }, [problem]);

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (busyRef.current || access.canWrite !== true) return;
        const refuseDate = (text: string) => {
            setError(text);
            input.current?.focus();
        };
        if (input.current?.validity.badInput) return refuseDate(UNFINISHED_DATE);
        if (!when) return refuseDate('Choose a day and a time.');
        busyRef.current = true;
        setPending(true);
        setProblem(null);
        const due = new Date(when);
        const result = await run({ ...withNextAction(from, due), version: from.version });
        busyRef.current = false;
        setPending(false);
        if (result.kind === 'left') {
            // Seen only if just the role changed. If it was saved, Laravel refuses the old version.
            setProblem(roleChanged('We do not know whether this was saved', 'Look at it again before you save.'));
            return;
        }
        if (result.kind === 'saved') {
            onClose();
            showMessage({ kind: 'done', title: nextActionSet(due, now) });
            return;
        }
        const { latest } = result;
        const isConflict = result.error.code === 'version_conflict';
        if (isConflict || isUnclear(result)) {
            if (latest) setFrom(latest);
            const state = latest ? nextActionIs(latest, now) : 'The latest version could not be loaded.';
            setProblem({
                kind: isConflict ? 'conflict' : 'error',
                title: isConflict ? 'It was changed in the meantime' : 'We do not know whether this was saved',
                text: `${state} What you chose is still here. Save again if you want it.`,
            });
            return;
        }
        const { fields, rest } = placeErrors(result.error.fieldErrors);
        const { next_action_due: refusal, ...others } = fields;
        if (refusal) refuseDate(refusal);
        const texts = [...Object.values(others), ...rest];
        if (texts.length && result.error.code === 'validation_failed') {
            setProblem({ kind: 'error', title: 'Not saved', text: texts.join(' ') });
        } else if (!refusal) {
            setProblem(refused('Not saved', result));
        }
    }

    return (
        <form noValidate onSubmit={(event) => void submit(event)} className="flex min-h-0 flex-col gap-6">
            <DialogHeader>
                <DialogTitle>{title}</DialogTitle>
                <DialogDescription>When {from.brand_name} comes up again.</DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-5">
                <FormProblem problem={problem} ref={problemRef} />
                <AccessNote access={access} words={words} />
                <div>
                    <Field id={`${id}-when`} label="Day and time" hint="In your local time." required error={error}>
                        <Input
                            ref={input}
                            type="datetime-local"
                            readOnly={pending}
                            value={when}
                            onChange={(event) => {
                                setWhen(event.target.value);
                                setError(undefined);
                            }}
                        />
                    </Field>
                    <div role="group" aria-label="Quick choices" className="mt-2 flex flex-wrap gap-2">
                        {DELAYS.map(({ text, days }) => {
                            const date = inDays(now, days);
                            return (
                                <Button
                                    key={text}
                                    variant="secondary"
                                    className="px-3 font-medium aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary forced-colors:aria-pressed:underline"
                                    aria-pressed={when === fieldValue(date)}
                                    onClick={() => {
                                        if (pending) return;
                                        setWhen(fieldValue(date));
                                        setError(undefined);
                                    }}
                                >
                                    {text}
                                    <span className="text-foreground-muted">{shortDay(date)}</span>
                                </Button>
                            );
                        })}
                    </div>
                </div>
                <Status>{pending ? 'Saving…' : accessStatus(access)}</Status>
            </DialogBody>
            <DialogFooter>
                <Button variant="secondary" disabled={pending} onClick={onClose}>
                    Cancel
                </Button>
                <Button type="submit" {...saveButton(access, pending)}>
                    Save
                </Button>
            </DialogFooter>
        </form>
    );
}
