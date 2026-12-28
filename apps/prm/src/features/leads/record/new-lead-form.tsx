import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Button } from '@weavdash/ui/button';
import { DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@weavdash/ui/dialog';
import { Status } from '@weavdash/ui/status';
import { ChevronDown } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { showMessage } from '../../../components/messages/messages';
import { stopCreating } from '../../../components/shell/creating';
import { useUnsavedChanges } from '../../../components/unsaved-changes/unsaved-changes';
import { useServices, useWorkspace } from '../../../lib/session/context';
import { latestList } from '../api/queries';
import { useCreateLead } from '../api/writes';
import type { Words } from '../lib/words';
import { isUnclear, reasonOf, type Problem } from '../move/problem';
import { AccessNote, accessStatus, roleChanged, saveButton, type Access } from './access';
import { DEFAULT_CURRENCY } from './amount';
import { FormProblem } from './form-problem';
import { emptyForm, inputOf, sameForm, type LeadForm } from './lead-form';
import { MoreFields, NameField } from './lead-fields';
import { NameTaken, plain, SameNames, sameNamesQuery } from './same-names';
import { useIsHere } from './use-is-here';
import { useLeadForm } from './use-lead-form';

/** A lead that was started and not added. */
export interface LeadDraft {
    form: LeadForm;
    /** It may have been added after all. */
    unclear: { name: string; problem: Problem } | null;
}

/** Keeps what was typed for the next time. */
export interface DraftBox {
    get: () => LeadDraft | null;
    set: (draft: LeadDraft | null) => void;
}

/** Escape, the scrim, Close and another page keep what was typed for the next time. Cancel throws it away. */
export function NewLeadForm({
    words,
    access,
    draft,
    busyRef,
    onAdded,
    onTyped,
}: {
    words: Words;
    access: Access;
    draft: DraftBox;
    busyRef: RefObject<boolean>;
    onAdded: () => void;
    onTyped: (isTyped: boolean) => void;
}) {
    const { id: workspaceId, scope } = useWorkspace();
    const { api, queryClient } = useServices();
    const navigate = useNavigate();
    const create = useCreateLead();
    const [kept] = useState(draft.get);
    const [blank] = useState(() => {
        // Most leads of one person are in one currency, so the latest one is the best guess.
        const leads = latestList(queryClient, scope)?.pages.flatMap(({ entries }) => entries);
        return {
            ...emptyForm(),
            currency: leads?.find(({ value_minor }) => value_minor !== '0')?.currency ?? DEFAULT_CURRENCY,
        };
    });
    const [isUnfolded, setIsUnfolded] = useState(kept !== null && !sameForm({ ...kept.form, brand_name: '' }, blank));
    const [saved, setSaved] = useState(false);
    /** It was added or thrown away, so nothing of it waits. */
    const isOver = useRef(false);
    /** The name of a lead that may have been added. */
    const [unclear, setUnclear] = useState(kept?.unclear?.name ?? null);
    const sameNames = useQuery({ ...sameNamesQuery(api, scope, unclear ?? ''), enabled: unclear !== null });
    const { form, values, isChanged, pending, problem, setProblem, problemRef, focusResult, submit, refuse } =
        useLeadForm(blank, words, access.canWrite === true, {
            typed: kept?.form ?? blank,
            failure: kept?.unclear?.problem ?? null,
            // What is folded away cannot get the focus.
            reveal: (names) => {
                if (names.some((name) => name !== 'brand_name')) flushSync(() => setIsUnfolded(true));
            },
        });
    const { setFocus } = form;
    useEffect(() => {
        if (!kept?.unclear) setFocus('brand_name');
    }, [kept, setFocus]);

    useLayoutEffect(() => {
        busyRef.current = pending && !isOver.current;
        if (isOver.current) return;
        // Not while it is being saved: nobody could tell then whether it still has to be added.
        draft.set(
            isChanged && !pending
                ? { form: values, unclear: unclear !== null && problem ? { name: unclear, problem } : null }
                : null,
        );
    });
    useLayoutEffect(() => onTyped(isChanged), [onTyped, isChanged]);

    /** The name as it was when its field was left. */
    const [left, setLeft] = useState('');
    const taken = useQuery({
        ...sameNamesQuery(api, scope, left),
        // Not during a save: the list then has the new lead itself.
        enabled: left !== '' && !pending && unclear === null,
        staleTime: Infinity,
    });
    const isTaken = unclear === null && plain(values.brand_name) === plain(left);
    const { dialog } = useUnsavedChanges({
        unsaved: isChanged && !saved,
        saving: pending,
        waits: !pending,
        focusResult,
        title: pending ? 'Leave while it is being saved?' : `Discard this ${words.one}?`,
        text: pending
            ? `The ${words.one} may still be added. You will see a message when that is known.`
            : `${unclear === null ? `The ${words.one} has not been added. ` : ''}Everything entered in this form will be lost.`,
        ...(pending && {
            textOutside: `The ${words.one} may still be added, but you get no message after you have left this workspace. Look for it in the list when you come back.`,
        }),
    });
    const isHere = useIsHere();

    async function save(typed: LeadForm): Promise<boolean> {
        setUnclear(null);
        const name = typed.brand_name.trim();
        const result = await create.run(inputOf(typed));
        /** In the dialog it stands above the form. Whoever has gone on is told there, and finds it the next time. */
        const failed = (next: Problem, isUnknown: boolean) => {
            if (isHere()) {
                if (isUnknown) setUnclear(name);
                setProblem(next);
                return;
            }
            if (!draft.get()) draft.set({ form: typed, unclear: isUnknown ? { name, problem: next } : null });
            if (result.kind !== 'left') showMessage(next);
        };
        const check = `Check that the ${words.one} is not there before you add it again.`;
        const unknown = `We do not know whether ${name} was added`;
        if (result.kind === 'left') {
            // Another workspace took the dialog with it. If it is still here, only the role changed.
            failed(roleChanged(unknown, check), true);
        } else if (result.kind === 'saved') {
            const message = { kind: 'done' as const, title: `${name} is added.`, text: 'Plan what comes next.' };
            if (!isHere()) {
                showMessage(message);
                return true;
            }
            isOver.current = true;
            draft.set(null);
            showMessage(message, { stays: true });
            // The question about leaving goes first. A form under this dialog may still have one of its own.
            flushSync(() => setSaved(true));
            onAdded();
            void navigate({ to: '/w/$workspaceId/leads/$leadId', params: { workspaceId, leadId: result.answer.id } });
            return true;
        } else if (isUnclear(result)) {
            failed({ kind: 'error', title: unknown, text: `There was no clear answer. ${check}` }, true);
        } else if (isHere()) {
            refuse('Not added', result);
        } else {
            failed({ kind: 'error', title: `${name} was not added`, text: reasonOf(result) }, false);
        }
        return false;
    }

    const details = useId();
    return (
        <>
            <form noValidate className="flex min-h-0 flex-col gap-6" onSubmit={(event) => void submit(event, save)}>
                <DialogHeader>
                    <DialogTitle>Add a {words.one}</DialogTitle>
                    <DialogDescription>A name is enough.</DialogDescription>
                </DialogHeader>
                <DialogBody className="flex flex-col gap-5">
                    {kept && !kept.unclear && !problem && (
                        <p className="text-sm text-foreground-soft">
                            This is what you typed last time. It is not added yet.
                        </p>
                    )}
                    <FormProblem problem={problem} ref={problemRef} />
                    <AccessNote access={access} words={words} />
                    {unclear !== null && <SameNames query={sameNames} words={words} onOpen={stopCreating} />}
                    <div>
                        <NameField {...{ form, words, pending }} onLeft={(name) => setLeft(name.trim())} />
                        <NameTaken lead={isTaken ? taken.data?.[0] : undefined} words={words} onOpen={stopCreating} />
                    </div>
                    <div>
                        <Button
                            variant="ghost"
                            aria-expanded={isUnfolded}
                            aria-controls={details}
                            onClick={() => setIsUnfolded(!isUnfolded)}
                            className="-ml-4 justify-start text-left"
                        >
                            <ChevronDown aria-hidden="true" className={isUnfolded ? 'rotate-180' : ''} />
                            Value, next action, contact and notes
                        </Button>
                        <div id={details} hidden={!isUnfolded} className={isUnfolded ? 'mt-3 flex flex-col gap-5' : ''}>
                            <MoreFields {...{ form, words, pending }} currency={blank.currency} />
                        </div>
                    </div>
                    <Status>{pending ? 'Adding…' : accessStatus(access)}</Status>
                </DialogBody>
                {/* A press keeps the focus in the name. Leaving that field can bring a hint, which moves the buttons. */}
                <DialogFooter onMouseDown={(event) => event.preventDefault()}>
                    <Button
                        variant="secondary"
                        disabled={pending}
                        onClick={() => {
                            isOver.current = true;
                            draft.set(null);
                            stopCreating();
                        }}
                    >
                        Cancel
                    </Button>
                    <Button type="submit" {...saveButton(access, pending)}>
                        Add {words.one}
                    </Button>
                </DialogFooter>
            </form>
            {dialog}
        </>
    );
}
