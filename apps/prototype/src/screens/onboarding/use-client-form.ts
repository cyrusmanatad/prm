import { useRef, useState } from 'react';
import { useUnsaved } from '../../app/use-unsaved';
import type { Outcome } from '../leads/types';
import { mergeFields, sameFields } from '../shared/merge';
import { checkAnswers, checkDraft, type ClientErrors } from './model';
import type { ClientForm, OnboardingRequest } from './types';

export interface ClientActions {
    save: (version: number, form: ClientForm) => Promise<Outcome>;
    submit: (version: number, form: ClientForm) => Promise<Outcome>;
    upload: (version: number, file: { name: string; size: number }) => Promise<Outcome>;
    removeFile: (version: number, id: string) => Promise<Outcome>;
}
type Work = 'save' | 'submit' | 'upload' | 'remove';

/** Typed and not saved, by request, so that another page in between loses nothing. */
const drafts = new Map<string, Held>();
interface Held {
    /** What is saved. */
    base: ClientForm;
    form: ClientForm;
    version: number;
}

/** What the client has typed, what is saved, and one write at a time. Both forms of the page share it. */
export function useClientForm(request: OnboardingRequest, actions: ClientActions) {
    const [{ base, form, version }, setState] = useState(
        () => drafts.get(request.id) ?? { base: request.form, form: request.form, version: request.version },
    );
    const [errors, setErrors] = useState<ClientErrors>({});
    const [clashes, setClashes] = useState<Partial<ClientForm>>({});
    const [problem, setProblem] = useState<{ kind: 'error' | 'conflict'; title: string; text: string }>();
    const [pending, setPending] = useState<Work | null>(null);
    const [saved, setSaved] = useState(false);
    const busy = useRef(false);
    const clean = sameFields(form, base);
    useUnsaved(!clean);

    const keep = (change: (now: Held) => Held) =>
        setState((now) => {
            const next = change(now);
            drafts.set(request.id, next);
            return next;
        });
    // The latest version arrives with the conflict. It is merged once, with the notice that says so.
    if (problem?.kind === 'conflict' && version !== request.version) {
        const merged = mergeFields(base, form, request.form);
        setClashes(merged.clashes);
        setState({ base: request.form, form: merged.form, version: request.version });
    }

    async function run(work: Work, write: () => Promise<Outcome>, written?: ClientForm): Promise<boolean> {
        if (busy.current) return false;
        busy.current = true;
        setPending(work);
        setProblem(undefined);
        const outcome = await write();
        busy.current = false;
        setPending(null);
        if (outcome.ok) {
            // What was typed in the meantime stays.
            keep((now) => ({
                base: written ?? now.base,
                form: written && now.form === form ? written : now.form,
                version: version + 1,
            }));
            if (written) {
                setClashes({});
                setSaved(true);
            }
            return true;
        }
        const title = {
            save: 'Not saved',
            submit: 'Not sent',
            upload: 'The file was not added',
            remove: 'The file was not removed',
        }[work];
        if (outcome.problem === 'conflict')
            setProblem({
                kind: 'conflict',
                title,
                text: 'This form was changed in another window first. What you typed is still here, and the other fields show the latest. Check them and try again.',
            });
        else
            setProblem({
                kind: 'error',
                title,
                text:
                    outcome.problem === 'refused'
                        ? outcome.message
                        : 'There was no answer. What you typed is still here; try again.',
            });
        return false;
    }

    const trimmed = Object.fromEntries(
        Object.entries(form).map(([key, value]: [string, string]) => [key, key === 'brief' ? value : value.trim()]),
    ) as unknown as ClientForm;

    /** Only the fields named in `only` are checked, so that a step does not complain about the next one. */
    const check = (all: boolean, only?: (keyof ClientForm)[]) => {
        const found = all ? checkAnswers(form) : checkDraft(form);
        const shown = Object.fromEntries(
            Object.entries(found).filter(([key]) => !only || only.includes(key as keyof ClientForm)),
        ) as ClientErrors;
        setErrors(shown);
        return Object.keys(shown)[0] as keyof ClientForm | undefined;
    };

    return {
        form,
        errors,
        clashes,
        problem,
        pending,
        /** Everything that is typed is saved. */
        clean,
        saved,
        check,
        change: (next: Partial<ClientForm>) => {
            keep((now) => ({ ...now, form: { ...now.form, ...next } }));
            setErrors((now) => Object.fromEntries(Object.entries(now).filter(([key]) => !(key in next))));
        },
        save: () => run('save', () => actions.save(version, trimmed), trimmed),
        submit: async () => {
            const sent = await run('submit', () => actions.submit(version, trimmed), trimmed);
            // After the state has been kept.
            if (sent) setTimeout(() => drafts.delete(request.id));
            return sent;
        },
        upload: (file: { name: string; size: number }) => run('upload', () => actions.upload(version, file)),
        remove: (id: string) => run('remove', () => actions.removeFile(version, id)),
    };
}
export type ClientState = ReturnType<typeof useClientForm>;
