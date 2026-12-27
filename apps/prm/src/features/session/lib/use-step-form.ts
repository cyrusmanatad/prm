import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError } from '../../../lib/errors/api-error';

/**
 * A short form of a session step. The values stay in the fields of the page and are read once, when they are sent:
 * passwords and codes never become React state or the input of a mutation.
 */
export function useStepForm<Name extends string>({
    fields,
    secret,
    submit,
    onConflict,
}: {
    /** The names of the fields, each with the text for an empty one. */
    fields: Record<Name, string>;
    /** Emptied after a refusal. */
    secret: NoInfer<Name>;
    submit: (values: Record<Name, string>) => Promise<void>;
    onConflict?: () => Promise<void>;
}) {
    const form = useRef<HTMLFormElement>(null);
    const busy = useRef(false);
    const typing = useRef(false);
    const [pending, setPending] = useState(false);
    // An object of its own for each attempt, so that the same error moves the focus again.
    const [errors, setErrors] = useState<Partial<Record<Name, string>>>({});
    const [error, setError] = useState<unknown>(null);
    const names = Object.keys(fields) as Name[];
    const input = (name: string) => form.current?.elements.namedItem(name) as HTMLInputElement | null | undefined;

    useEffect(() => {
        const wrong = Object.keys(errors)[0];
        if (wrong && !typing.current) (form.current?.elements.namedItem(wrong) as HTMLInputElement | null)?.focus();
    }, [errors]);

    async function send() {
        const values = Object.fromEntries(names.map((name) => [name, input(name)?.value ?? ''])) as Record<
            Name,
            string
        >;
        const missing = names.filter((name) => !values[name].trim());
        typing.current = false;
        setError(null);
        setErrors(Object.fromEntries(missing.map((name) => [name, fields[name]])) as Partial<Record<Name, string>>);
        if (missing.length || busy.current) return;
        busy.current = true;
        setPending(true);
        try {
            await submit(values);
        } catch (failure) {
            if (failure instanceof ApiError && failure.code === 'conflict' && onConflict) {
                await onConflict();
                return;
            }
            const refused = failure instanceof ApiError ? failure.fieldErrors : {};
            const known = names.filter((name) => refused[name]?.[0]);
            // Typed again: a code works only once, and nobody can see what was wrong with a password.
            // What was typed since is a new attempt, and the focus stays in it.
            const field = input(secret);
            if (known.length && field?.value === values[secret]) field.value = '';
            else typing.current = known.length > 0;
            if (known.length)
                setErrors(Object.fromEntries(known.map((name) => [name, refused[name]?.[0]])) as typeof errors);
            else setError(failure);
        } finally {
            busy.current = false;
            setPending(false);
        }
    }

    return {
        form,
        pending,
        errors,
        error,
        onSubmit: (event: FormEvent) => {
            event.preventDefault();
            void send();
        },
    };
}
