import { useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@weavdash/ui/button';
import { Status } from '@weavdash/ui/status';
import { useState } from 'react';
import { showMessage } from '../../../components/messages/messages';
import { useUnsavedChanges } from '../../../components/unsaved-changes/unsaved-changes';
import { useServices, useWorkspace } from '../../../lib/session/context';
import { useKeepForm } from '../../../lib/session/open-forms';
import { useCreateLead } from '../api/writes';
import type { Words } from '../lib/words';
import { isUnclear, reasonOf, type Problem } from '../move/problem';
import { AccessNote, accessStatus, roleChanged, saveButton, type Access } from './access';
import { DEFAULT_CURRENCY } from './amount';
import { FormProblem } from './form-problem';
import { emptyForm, inputOf, type LeadForm } from './lead-form';
import { LeadFields } from './lead-fields';
import { NameTaken, plain, SameNames, sameNamesQuery } from './same-names';
import { ToList } from './states';
import { useIsHere } from './use-is-here';
import { useLeadForm } from './use-lead-form';

export function NewLeadForm({ words, access }: { words: Words; access: Access }) {
    const { id: workspaceId, scope } = useWorkspace();
    const { api } = useServices();
    const navigate = useNavigate();
    const create = useCreateLead();
    const [start] = useState(emptyForm);
    const [saved, setSaved] = useState(false);
    /** The name of a lead that may have been added. */
    const [unclear, setUnclear] = useState<string | null>(null);
    const sameNames = useQuery({ ...sameNamesQuery(api, scope, unclear ?? ''), enabled: unclear !== null });
    const { form, isChanged, pending, problem, setProblem, problemRef, focusResult, submit, refuse } = useLeadForm(
        start,
        words,
        access.canWrite === true,
    );
    useKeepForm(isChanged);
    /** The name as it was when its field was left. */
    const [left, setLeft] = useState('');
    const taken = useQuery({
        ...sameNamesQuery(api, scope, left),
        // Not during a save: the list then has the new lead itself.
        enabled: left !== '' && !pending && unclear === null,
        staleTime: Infinity,
    });
    const isTaken = unclear === null && plain(form.getValues('brand_name')) === plain(left);
    const { dialog } = useUnsavedChanges({
        unsaved: isChanged && !saved,
        saving: pending,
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

    /** On this page it stands above the form. Whoever has gone on is told there. */
    const tell = (next: Problem) => (isHere() ? setProblem(next) : showMessage(next));

    async function save(typed: LeadForm): Promise<boolean> {
        setUnclear(null);
        const name = typed.brand_name.trim();
        const result = await create.run(inputOf(typed));
        if (result.kind === 'left') {
            // Still here, so only the role changed.
            if (!isHere()) return true;
            setUnclear(name);
            const check = `Check that the ${words.one} is not there before you add it again.`;
            setProblem(roleChanged(`We do not know whether ${name} was added`, check));
            return false;
        }
        if (result.kind === 'saved') {
            const message = { kind: 'done' as const, title: `${name} added.` };
            if (!isHere()) {
                showMessage(message);
                return true;
            }
            setSaved(true);
            showMessage(message, { stays: true });
            const params = { workspaceId, leadId: result.answer.id };
            await navigate({ to: '/w/$workspaceId/leads/$leadId', params, ignoreBlocker: true });
            return true;
        }
        if (isUnclear(result)) {
            setUnclear(name);
            tell({
                kind: 'error',
                title: `We do not know whether ${name} was added`,
                text: `There was no clear answer. Check that the ${words.one} is not there before you add it again.`,
            });
        } else if (isHere()) {
            refuse('Not added', result);
        } else {
            showMessage({ kind: 'error', title: `${name} was not added`, text: reasonOf(result) });
        }
        return false;
    }

    return (
        <>
            <form
                noValidate
                aria-label={`Add a ${words.one}`}
                className="flex max-w-xl flex-col gap-5"
                onSubmit={(event) => void submit(event, save)}
            >
                <FormProblem problem={problem} ref={problemRef} />
                <AccessNote access={access} words={words} />
                {unclear !== null && <SameNames query={sameNames} words={words} />}
                <LeadFields
                    form={form}
                    words={words}
                    pending={pending}
                    currency={DEFAULT_CURRENCY}
                    onNameLeft={(name) => setLeft(name.trim())}
                    nameHint={<NameTaken lead={isTaken ? taken.data?.[0] : undefined} words={words} />}
                />
                <Status>{pending ? 'Adding…' : accessStatus(access)}</Status>
                <div className="flex flex-col gap-2 sm:flex-row">
                    <Button type="submit" {...saveButton(access, pending)}>
                        Add {words.one}
                    </Button>
                    <Button asChild variant="secondary">
                        <ToList>Cancel</ToList>
                    </Button>
                </div>
            </form>
            {dialog}
        </>
    );
}
