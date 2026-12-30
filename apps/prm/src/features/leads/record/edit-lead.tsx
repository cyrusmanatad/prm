import { Button } from '@weavdash/ui/button';
import {
    Sheet,
    SheetBody,
    SheetContent,
    SheetDescription,
    SheetFooter,
    SheetHeader,
    SheetTitle,
} from '@weavdash/ui/sheet';
import { Status } from '@weavdash/ui/status';
import { useState } from 'react';
import { showMessage } from '../../../components/messages/messages';
import { useUnsavedChanges } from '../../../components/unsaved-changes/unsaved-changes';
import { useIsSameVisit } from '../../../lib/session/context';
import type { LeadDetail } from '../api/schemas.ts';
import { useUpdateLead, type FailedWrite } from '../api/writes';
import { stageName } from '../lib/stage-name';
import type { Words } from '../lib/words';
import { isUnclear, reasonOf } from '../move/problem';
import { AccessNote, accessStatus, roleChanged, saveButton, type Access } from './access';
import { FormProblem } from './form-problem';
import { formOf, inputOf, labelsOf, mergeForm, sameForm, type LeadForm } from './lead-form';
import { MoreFields, NameField } from './lead-fields';
import { useIsHere } from './use-is-here';
import { useLeadForm } from './use-lead-form';

/**
 * Edits the details of a lead beside its history. It holds on to the version it was opened with: if the lead changes
 * meanwhile, Laravel refuses the save, and the person sees what is different before saving again. Give it a new `key`
 * each time it opens.
 */
export function EditLead({
    lead,
    words,
    access,
    open,
    onClose,
    onCloseAutoFocus,
}: {
    /** As it was when the form was opened. */
    lead: LeadDetail;
    words: Words;
    access: Access;
    open: boolean;
    onClose: () => void;
    onCloseAutoFocus: () => void;
}) {
    const [from, setFrom] = useState(lead);
    const [clashes, setClashes] = useState<Partial<LeadForm>>({});
    const update = useUpdateLead(lead.id);
    const { form, base, isChanged, pending, problem, setProblem, problemRef, focusResult, submit, refuse, rebase } =
        useLeadForm(formOf(from), words, access.canWrite === true);
    const { leave, dialog } = useUnsavedChanges({
        unsaved: open && isChanged,
        saving: pending,
        focusResult,
        title: pending ? 'Leave while it is being saved?' : 'Discard your changes?',
        text: pending
            ? 'Your changes may still be saved. You will see a message about it.'
            : `Your unsaved changes to ${from.brand_name} will be lost. Details already saved are not affected.`,
        ...(pending && {
            textOutside: `Your changes may still be saved, but you get no message after you have left this workspace. Look at the ${words.one} again when you come back.`,
        }),
    });
    const isHere = useIsHere(open);
    const isSameVisit = useIsSameVisit();
    const close = () => {
        if (!pending) leave(onClose);
    };

    async function save(typed: LeadForm): Promise<boolean> {
        setClashes({});
        const result = await update.run({ ...inputOf(typed, from), version: from.version });
        if (result.kind === 'left') {
            if (!isSameVisit()) return true;
            // Only the role changed. If it was saved, Laravel refuses the old version.
            if (isHere()) {
                setProblem(roleChanged('We do not know whether this was saved', 'Look at it again before you save.'));
            } else {
                showMessage({
                    kind: 'error',
                    title: `We do not know whether your changes to ${from.brand_name} were saved`,
                    text: 'Your role changed while it was being saved. Look at it again.',
                });
            }
            return false;
        }
        if (result.kind === 'saved') {
            onClose();
            showMessage({ kind: 'done', title: 'Changes saved.' });
            return true;
        }
        if (!isHere()) {
            const { brand_name: name } = from;
            showMessage(
                isUnclear(result)
                    ? { kind: 'error', title: `We do not know whether your changes to ${name} were saved` }
                    : { kind: 'error', title: `Your changes to ${name} were not saved`, text: reasonOf(result) },
            );
        } else if (isUnclear(result) || result.error.code === 'version_conflict') {
            compare(typed, result);
        } else {
            refuse('Not saved', result);
        }
        return false;
    }

    /** Puts the typed text on top of the lead as it is now, says what is different, and leaves the rest to the person. */
    function compare(typed: LeadForm, failure: FailedWrite) {
        const { latest } = failure;
        const unclear = isUnclear(failure);
        const kind = unclear ? 'error' : 'conflict';
        const title = unclear ? 'We do not know whether this was saved' : 'It was changed in the meantime';
        if (!latest) {
            const text = 'The latest version could not be loaded. What you typed is still here. Try again in a moment.';
            setProblem({ kind, title, text });
            return;
        }
        const saved = formOf(latest);
        const merged = mergeForm(base, typed, saved);
        const labels = labelsOf(words);
        const changes = [
            ...merged.changed.map((name) => labels[name]),
            ...(latest.stage === from.stage ? [] : [`Stage, now ${stageName(latest.stage)}`]),
        ];
        setFrom(latest);
        setClashes(merged.clashes);
        rebase(saved, merged.form);
        const isIn = sameForm(merged.form, saved);
        const text = unclear
            ? isIn
                ? 'There was no clear answer, but the latest version has what you typed. You can close this.'
                : 'There was no clear answer. The latest version does not have all of what you typed. It is still here, so you can save again.'
            : `${changes.length ? `Changed: ${changes.join('; ')}.` : 'Its details are the same as before.'} What you typed is still here. Check it, then save again.`;
        setProblem({ kind, title, text });
    }

    return (
        <>
            <Sheet open={open} onOpenChange={(next) => !next && close()}>
                <SheetContent onInteractOutside={(event) => event.preventDefault()} onCloseAutoFocus={onCloseAutoFocus}>
                    <form
                        noValidate
                        className="flex min-h-0 flex-1 flex-col"
                        onSubmit={(event) => void submit(event, save)}
                    >
                        <SheetHeader>
                            <SheetTitle>Edit {words.one}</SheetTitle>
                            <SheetDescription>{from.brand_name}</SheetDescription>
                        </SheetHeader>
                        <SheetBody className="flex flex-col gap-5">
                            <FormProblem problem={problem} ref={problemRef} />
                            <AccessNote access={access} words={words} />
                            <NameField {...{ form, words, pending, clashes }} />
                            <MoreFields {...{ form, words, pending, clashes }} currency={from.currency} />
                            <Status>{pending ? 'Saving…' : accessStatus(access)}</Status>
                        </SheetBody>
                        <SheetFooter>
                            <Button variant="secondary" disabled={pending} onClick={close}>
                                Cancel
                            </Button>
                            <Button type="submit" {...saveButton(access, pending)}>
                                Save changes
                            </Button>
                        </SheetFooter>
                    </form>
                </SheetContent>
            </Sheet>
            {dialog}
        </>
    );
}
