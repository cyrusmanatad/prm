import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Button } from '@weavdash/ui/button';
import { DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@weavdash/ui/dialog';
import { Status } from '@weavdash/ui/status';
import { ChevronDown } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { showMessage } from '../../../components/messages/messages';
import { stopCreating } from '../../../components/shell/creating';
import { useUnsavedChanges } from '../../../components/unsaved-changes/unsaved-changes';
import { useIsSameVisit, useServices, useWorkspace } from '../../../lib/session/context';
import { useCreateLead } from '../api/writes';
import { plain } from '../lib/plain-name';
import type { Words } from '../lib/words';
import { isUnclear as isUnknown, reasonOf, type Problem } from '../move/problem';
import { AccessNote, accessStatus, saveButton, type Access } from './access';
import type { Drafts, Saving, Unclear } from './drafts';
import { FormProblem } from './form-problem';
import { emptyForm, inputOf, sameForm, type LeadForm } from './lead-form';
import { MoreFields, NameField } from './lead-fields';
import { UnclearLead } from './unclear-lead';
import { NameOnItsWay, NameTaken, sameNamesQuery } from './same-names';
import { useLeadForm } from './use-lead-form';
import { useAfterPause, useSteady } from './use-pause';

/** Escape, the scrim, Close and another page keep what was typed for the next time. Cancel throws it away. */
export function NewLeadForm({
    words,
    access,
    currency,
    unclear,
    saving,
    drafts,
    isOpen,
    onBusy,
    onAdded,
    onTyped,
}: {
    words: Words;
    access: Access;
    /** The best guess. It may become better while the form is open. */
    currency: string;
    /** Leads that may have been added, also from another form. */
    unclear: readonly Unclear[];
    /** Leads that are being added, also from another form. */
    saving: readonly Saving[];
    drafts: Drafts;
    isOpen: () => boolean;
    onBusy: (isBusy: boolean) => void;
    onAdded: () => void;
    onTyped: (isTyped: boolean) => void;
}) {
    const { id: workspaceId, scope } = useWorkspace();
    const { api } = useServices();
    const isSameVisit = useIsSameVisit();
    const navigate = useNavigate();
    const create = useCreateLead();
    const [{ id: draft, form: kept, isUnsure }] = useState(() => drafts.next());
    /** The last one that is about this form. */
    const latest = unclear.filter((result) => result.draft === draft).at(-1);
    const isUnclear = latest !== undefined;
    const [wasUnclear] = useState(isUnclear);
    const [blank] = useState(() => ({ ...emptyForm(), currency }));
    const [isUnfolded, setIsUnfolded] = useState(
        kept !== null &&
            // A currency alone may only be the guess of the last time.
            !sameForm({ ...kept, brand_name: '', currency: kept.amount.trim() ? kept.currency : currency }, blank),
    );
    const [saved, setSaved] = useState(false);
    const { form, base, values, rebase, isChanged, pending, problem, problemRef, focusResult, submit, refuse } =
        useLeadForm(blank, words, access.canWrite === true, {
            typed: kept ?? blank,
            // What is folded away cannot get the focus.
            reveal: (names) => {
                if (names.some((name) => name !== 'brand_name')) flushSync(() => setIsUnfolded(true));
            },
        });
    const { setFocus } = form;
    const isCurrencyChosen = useRef(kept !== null);
    useEffect(() => {
        if (currency === base.currency || isCurrencyChosen.current || pending || values.amount.trim()) return;
        rebase({ ...base, currency }, { ...values, currency });
    });
    const own = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!wasUnclear) setFocus('brand_name');
    }, [wasUnclear, setFocus]);
    useEffect(() => {
        if (latest) own.current?.focus();
    }, [latest]);

    useLayoutEffect(() => {
        // Whoever has gone on finds only the result of the save, which `save` writes.
        if (!isOpen()) return;
        onBusy(pending);
        drafts.write(draft, isChanged && !pending ? values : null);
    });
    useLayoutEffect(() => onTyped(isChanged), [onTyped, isChanged]);

    const asked = useAfterPause(values.brand_name.trim());
    const taken = useQuery({
        ...sameNamesQuery(api, scope, asked),
        // Not during a save: the list then has the new lead itself.
        enabled: asked !== '' && !pending,
        staleTime: Infinity,
    });
    // Only for the name that stands there now. What is not clear has its own check of its name.
    const isTaken =
        plain(values.brand_name) === plain(asked) && !unclear.some(({ name }) => plain(name) === plain(asked));
    const sameLead = useSteady(isTaken ? taken.data?.[0] : undefined);
    // It only warns: two leads may have the same name.
    const onItsWay = useSteady(
        saving.find((other) => other.draft !== draft && plain(other.name) === plain(values.brand_name))?.name,
    );
    const { dialog } = useUnsavedChanges({
        unsaved: isChanged && !saved,
        saving: pending,
        waits: !pending,
        focusResult: () => focusResult() || own.current?.focus(),
        title: pending ? 'Leave while it is being saved?' : `Discard this ${words.one}?`,
        text: pending
            ? `The ${words.one} may still be added. You will see a message about it.`
            : `${isUnclear || isUnsure ? '' : `The ${words.one} has not been added. `}Everything entered in this form will be lost.`,
        ...(pending && {
            textOutside: `The ${words.one} may still be added, but you get no message after you have left this workspace. Look for it in the list when you come back.`,
        }),
    });

    async function save(typed: LeadForm): Promise<boolean> {
        const name = typed.brand_name.trim();
        const ended = drafts.startSaving({ draft, name });
        const result = await create.run(inputOf(typed)).finally(ended);
        // Another workspace, or another visit to this one, must learn nothing of it.
        if (result.kind === 'left' && !isSameVisit()) return true;

        if (result.kind === 'saved') {
            drafts.added(draft, name);
            const message = { kind: 'done' as const, title: `${name} is added.`, text: 'Plan what comes next.' };
            if (!isOpen()) {
                showMessage(message);
                return true;
            }
            showMessage(message, { stays: true });
            // The question about leaving goes first. A form under this dialog may still have one of its own.
            flushSync(() => setSaved(true));
            onAdded();
            void navigate({ to: '/w/$workspaceId/leads/$leadId', params: { workspaceId, leadId: result.answer.id } });
            return true;
        }
        const isLeft = !isOpen();
        // Whoever has gone on is told there, and finds what was typed the next time.
        if (isLeft) drafts.write(draft, typed);
        if (result.kind === 'left' || isUnknown(result)) {
            const why =
                result.kind === 'left' ? 'Your role changed while it was being saved.' : 'There was no clear answer.';
            const next: Problem = {
                kind: 'error',
                title: `We do not know whether ${name} was added`,
                text: `${why} Check that the ${words.one} is not there before you add it again.`,
            };
            drafts.addUnclear({ draft, name, problem: next });
            if (isLeft) showMessage(next);
        } else if (isLeft) {
            showMessage({ kind: 'error', title: `${name} was not added`, text: reasonOf(result) });
        } else {
            refuse('Not added', result);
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
                    {kept && !isUnclear && !problem && (
                        <p className="text-sm text-foreground-soft">
                            This is what you typed last time.{' '}
                            {isUnsure ? 'We do not know whether it was added.' : 'It is not added yet.'}
                        </p>
                    )}
                    <FormProblem problem={problem} ref={problemRef} />
                    <AccessNote access={access} words={words} />
                    {unclear.map((result) => (
                        <UnclearLead
                            key={`${result.draft} ${plain(result.name)}`}
                            ref={result === latest ? own : undefined}
                            result={result}
                            words={words}
                            pending={pending}
                        />
                    ))}
                    <div>
                        <NameField {...{ form, words, pending }} />
                        <NameOnItsWay name={onItsWay} />
                        <NameTaken lead={sameLead} words={words} onOpen={stopCreating} />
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
                            <MoreFields
                                {...{ form, words, pending }}
                                currency={blank.currency}
                                onCurrencyChosen={() => (isCurrencyChosen.current = true)}
                            />
                        </div>
                    </div>
                    <Status>{pending ? 'Adding…' : accessStatus(access)}</Status>
                </DialogBody>
                <DialogFooter>
                    <Button
                        variant="secondary"
                        disabled={pending}
                        onClick={() => {
                            // Closed first, so that this form writes nothing more.
                            stopCreating();
                            drafts.discard(draft, unclear);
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
