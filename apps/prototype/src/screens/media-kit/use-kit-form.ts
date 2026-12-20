import { useRef, useState } from 'react';
import { afterDraw } from '../../app/save';
import { useUnsaved } from '../../app/use-unsaved';
import type { Outcome } from '../leads/types';
import { checkKit, contentOf, formOfKit, kitOf, mergeKit, sameKit, type KitForm } from './model';
import type { Kit, KitContent } from './types';

interface Held {
    form: KitForm;
    /** What was saved when this form was opened, to see what was touched. */
    base: KitForm;
    version: number;
}
/** Typed and not saved, by workspace and data, so that another page in between loses nothing. */
const drafts = new Map<string, Held>();

export type KitTrouble =
    { kind: 'failed' } | { kind: 'refused'; text: string } | { kind: 'conflict'; clashes: string[] };
export const fieldId = (key: string) => `kit-${key.replaceAll('.', '-')}`;

const heldOf = (kit: Kit): Held => {
    const form = formOfKit(contentOf(kit));
    return { form, base: form, version: kit.version };
};

/** The state of the editor: what is typed, what is saved, and what came of the last save. */
export function useKitForm({
    draftKey,
    kit,
    start,
    onSave,
}: {
    draftKey: string;
    /** What is saved now, if anything is. */
    kit: Kit | null;
    /** What a first kit starts with. */
    start: KitContent;
    onSave: (version: number, content: KitContent, published: boolean) => Promise<Outcome>;
}) {
    const [held, setHeld] = useState<Held>(
        () =>
            drafts.get(draftKey) ??
            (kit ? heldOf(kit) : { form: formOfKit(start), base: formOfKit(start), version: 0 }),
    );
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [trouble, setTrouble] = useState<KitTrouble | null>(null);
    const [pending, setPending] = useState(false);
    const busyRef = useRef(false);
    const typed = !sameKit(held.form, held.base);
    const dirty = !kit || typed;
    useUnsaved(typed);

    const keep = (next: Held) => {
        drafts.set(draftKey, next);
        setHeld(next);
    };
    /** `clears` are the fields whose error goes away with this change. */
    const change = (make: (form: KitForm) => KitForm, clears: string[] = []) => {
        keep({ ...held, form: make(held.form) });
        if (clears.some((key) => errors[key]))
            setErrors(Object.fromEntries(Object.entries(errors).filter(([key]) => !clears.includes(key))));
    };
    /** The errors of the form. The focus goes to the first one, whose part opens by itself. */
    const check = () => {
        const found = checkKit(held.form);
        setErrors(found);
        const first = Object.keys(found)[0];
        if (first) afterDraw(() => document.getElementById(fieldId(first))?.focus());
        return !first;
    };
    /** Saves what is typed, or with `saved` only changes whether the page is public. */
    async function save(published: boolean, { saved = false } = {}): Promise<Outcome> {
        if (busyRef.current) return { ok: false, problem: 'failed' };
        busyRef.current = true;
        setPending(true);
        setTrouble(null);
        const sent = held;
        const content = saved && kit ? contentOf(kit) : kitOf(sent.form);
        const version = saved && kit ? kit.version : sent.version;
        const outcome = await onSave(version, content, published);
        busyRef.current = false;
        setPending(false);
        if (outcome.ok) {
            setHeld((now) => {
                const next = saved
                    ? { ...now, version: version + 1 }
                    : { form: now.form, base: sent.form, version: version + 1 };
                if (sameKit(next.form, next.base)) drafts.delete(draftKey);
                else drafts.set(draftKey, next);
                return next;
            });
        } else if (outcome.problem === 'refused') setTrouble({ kind: 'refused', text: outcome.message });
        else if (outcome.problem === 'failed') setTrouble({ kind: 'failed' });
        return outcome;
    }
    /** After a conflict: the latest version comes in, and what was typed stays. */
    const takeIn = (latest: Kit) => {
        const base = formOfKit(contentOf(latest));
        const { form, clashes } = mergeKit(held.base, held.form, base);
        keep({ form, base, version: latest.version });
        setTrouble({ kind: 'conflict', clashes });
    };
    const reset = () => {
        drafts.delete(draftKey);
        setHeld(kit ? heldOf(kit) : { form: formOfKit(start), base: formOfKit(start), version: 0 });
        setErrors({});
        setTrouble(null);
    };
    return {
        form: held.form,
        version: held.version,
        errors,
        trouble,
        pending,
        dirty,
        change,
        check,
        save,
        takeIn,
        reset,
    };
}
export type KitFormState = ReturnType<typeof useKitForm>;
