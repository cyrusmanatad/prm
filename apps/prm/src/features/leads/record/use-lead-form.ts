import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import type { FailedWrite } from '../api/writes';
import type { Words } from '../lib/words';
import { refused, type Problem } from '../move/problem';
import { UNFINISHED_DATE } from './due';
import { FIELDS, leadFormSchema, placeErrors, sameForm, type FieldName, type LeadForm } from './lead-form';

/** What adding and editing share: the fields, one save at a time, and where the errors go. */
export function useLeadForm(
    start: LeadForm,
    words: Words,
    canSave: boolean,
    {
        typed = start,
        reveal,
    }: {
        /** What is in the fields already. */
        typed?: LeadForm;
        /** Shows these fields, before one of them gets the focus. */
        reveal?: (names: FieldName[]) => void;
    } = {},
) {
    /** The saved values that the form is compared with. */
    const [base, setBase] = useState(start);
    const form = useForm<LeadForm>({
        defaultValues: typed,
        // The first field with an error is focused below, once it can be seen.
        shouldFocusError: false,
        resolver: zodResolver(leadFormSchema(words, base.contact_email)),
        // An error goes with the next change of its field (`lead-fields.tsx`) and is looked for again at the next try.
        reValidateMode: 'onSubmit',
    });
    const { control, setError, setFocus, setValue, handleSubmit } = form;
    const values = { ...typed, ...useWatch({ control }) };
    const [problem, setProblem] = useState<Problem | null>(null);
    const [pending, setPending] = useState(false);
    const busy = useRef(false);
    const problemRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (problem) problemRef.current?.focus();
    }, [problem]);

    function focusFirst(names: FieldName[]) {
        reveal?.(names);
        if (names[0]) setFocus(names[0]);
    }

    /** `work` resolves to true when the form is finished. It then stays locked, so that Enter cannot send it again. */
    async function submit(event: FormEvent<HTMLFormElement>, work: (values: LeadForm) => Promise<boolean>) {
        event.preventDefault();
        // A second click or Enter can come before the button has been drawn as working.
        if (busy.current || !canSave) return;
        busy.current = true;
        const due = event.currentTarget.elements.namedItem('next_action_due');
        let finished = false;
        await handleSubmit(
            async (typed) => {
                if (due instanceof HTMLInputElement && due.validity.badInput) {
                    setError('next_action_due', { message: UNFINISHED_DATE });
                    focusFirst(['next_action_due']);
                    return;
                }
                setPending(true);
                setProblem(null);
                finished = await work(typed);
            },
            (errors) => focusFirst(FIELDS.filter((name) => errors[name])),
        )(event);
        if (finished) return;
        busy.current = false;
        setPending(false);
    }

    /** Shows why it was refused: at the fields, with the focus on the first, and above the form what has no field. */
    function refuse(title: string, failure: FailedWrite) {
        if (failure.error.code !== 'validation_failed') {
            setProblem(refused(title, failure));
            return;
        }
        const { fields, rest } = placeErrors(failure.error.fieldErrors);
        for (const name of FIELDS) if (fields[name]) setError(name, { type: 'server', message: fields[name] });
        const names = FIELDS.filter((name) => fields[name]);
        if (rest.length || !names.length) {
            reveal?.(names);
            setProblem({ kind: 'error', title, text: rest.join(' ') || failure.error.message });
        } else {
            focusFirst(names);
        }
    }

    /** What went wrong, for a focus that could not go there at once. False if nothing of it stands here. */
    function focusResult(): boolean {
        if (problemRef.current) {
            problemRef.current.focus();
            return true;
        }
        const first = FIELDS.find((name) => form.getFieldState(name).error);
        if (first) setFocus(first);
        return first !== undefined;
    }

    /** Continues from another saved version, with these values in the fields. */
    function rebase(saved: LeadForm, next: LeadForm) {
        setBase(saved);
        for (const name of FIELDS) setValue(name, next[name]);
    }

    const isChanged = !sameForm(values, base);
    return {
        form,
        values,
        base,
        isChanged,
        pending,
        problem,
        setProblem,
        problemRef,
        focusResult,
        submit,
        refuse,
        rebase,
    };
}
