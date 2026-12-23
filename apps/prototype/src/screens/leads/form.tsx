import { Button } from '@weavdash/ui/button';
import { DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@weavdash/ui/dialog';
import { Field } from '@weavdash/ui/field';
import { Input } from '@weavdash/ui/input';
import { Notice } from '@weavdash/ui/notice';
import { Select, SelectItem } from '@weavdash/ui/select';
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
import { Textarea } from '@weavdash/ui/textarea';
import { ChevronDown } from 'lucide-react';
import { useId, useRef, useState, type FormEvent } from 'react';
import { TextLink } from '../shared/text-link';
import type { Words } from '../shared/words';
import {
    checkForm,
    CURRENCIES,
    emptyForm,
    formOf,
    inputOf,
    mergeForm,
    sameForm,
    sameName,
    type FormErrors,
    type LeadForm,
} from './model';
import type { LeadDetail, LeadInput, Outcome } from './types';

type FieldName = keyof LeadForm;
const FIELDS: FieldName[] = [
    'brand_name',
    'amount',
    'currency',
    'next_action_due',
    'contact_name',
    'contact_email',
    'notes',
];

interface FieldsProps {
    ids: (name: FieldName) => string;
    form: LeadForm;
    errors: FormErrors;
    /** What someone else saved in the fields that were changed here too. */
    clashes?: FormErrors;
    words: Words;
    onChange: (change: Partial<LeadForm>) => void;
}

/** What is saved now, under a field that keeps the text of this person. */
function clash(name: FieldName, { clashes }: FieldsProps) {
    if (clashes?.[name] === undefined) return undefined;
    const value = name === 'next_action_due' ? clashes[name].replace('T', ' ') : clashes[name];
    return (
        <span className="font-medium text-warning">
            {value ? `Saved by someone else: ${value}` : 'Someone else emptied this'}
        </span>
    );
}

function NameField(props: FieldsProps) {
    const { ids, form, errors, words, onChange } = props;
    return (
        <Field
            id={ids('brand_name')}
            label={words.name}
            required
            error={errors.brand_name}
            hint={clash('brand_name', props)}
        >
            <Input
                value={form.brand_name}
                autoComplete="off"
                onChange={(event) => onChange({ brand_name: event.target.value })}
            />
        </Field>
    );
}

function MoreFields(props: FieldsProps) {
    const { ids, form, errors, words, onChange } = props;
    const text = (name: FieldName) => ({
        value: form[name],
        onChange: (event: { target: { value: string } }) => onChange({ [name]: event.target.value }),
    });
    return (
        <>
            <div className="grid grid-cols-[minmax(0,1fr)_7rem] items-end gap-x-3">
                <Field id={ids('amount')} label="Value" error={errors.amount} hint={clash('amount', props)}>
                    <Input inputMode="decimal" autoComplete="off" {...text('amount')} />
                </Field>
                <Field
                    id={ids('currency')}
                    label="Currency"
                    hint={clash('currency', props)}
                    className={errors.amount && 'self-start'}
                >
                    <Select value={form.currency} onValueChange={(currency) => onChange({ currency })}>
                        {CURRENCIES.map((currency) => (
                            <SelectItem key={currency} value={currency}>
                                {currency}
                            </SelectItem>
                        ))}
                    </Select>
                </Field>
            </div>
            <Field
                id={ids('next_action_due')}
                label="Next action"
                hint={clash('next_action_due', props) ?? 'The day this comes up on Home again.'}
                error={errors.next_action_due}
            >
                <Input type="datetime-local" {...text('next_action_due')} />
            </Field>
            <div className="grid gap-x-3 gap-y-5 sm:grid-cols-2">
                <Field
                    id={ids('contact_name')}
                    label="Contact"
                    error={errors.contact_name}
                    hint={clash('contact_name', props)}
                >
                    <Input autoComplete="off" {...text('contact_name')} />
                </Field>
                <Field
                    id={ids('contact_email')}
                    label="Email"
                    error={errors.contact_email}
                    hint={clash('contact_email', props)}
                >
                    <Input type="email" autoComplete="off" {...text('contact_email')} />
                </Field>
            </div>
            <Field
                id={ids('notes')}
                label="Private notes"
                error={errors.notes}
                hint={clash('notes', props) ?? `Only your workspace reads them, also when the ${words.one} is shared.`}
            >
                <Textarea {...text('notes')} />
            </Field>
        </>
    );
}

/** The state that both forms share: what is typed, what is wrong, and one save at a time. */
function useLeadForm(start: LeadForm, words: Words) {
    const prefix = useId();
    const ids = (name: FieldName) => `${prefix}-${name}`;
    const [form, setForm] = useState(start);
    const [errors, setErrors] = useState<FormErrors>({});
    const [pending, setPending] = useState(false);
    const busy = useRef(false);

    /** Checks, then saves. The focus goes to the first field with an error. */
    async function submit(event: FormEvent, work: () => Promise<void>) {
        event.preventDefault();
        if (busy.current) return;
        const found = checkForm(form, words);
        setErrors(found);
        const first = FIELDS.find((name) => found[name]);
        if (first) {
            // A folded part is open by then.
            requestAnimationFrame(() => document.getElementById(ids(first))?.focus());
            return;
        }
        busy.current = true;
        setPending(true);
        await work();
        busy.current = false;
        setPending(false);
    }
    const change = (next: Partial<LeadForm>) => {
        setForm((now) => ({ ...now, ...next }));
        setErrors((now) => Object.fromEntries(Object.entries(now).filter(([name]) => !(name in next))));
    };
    return { ids, form, setForm, errors, pending, submit, change };
}

type Problem = { kind: 'error' | 'conflict'; title: string; text: string };
const FAILED: Problem = {
    kind: 'error',
    title: 'Not saved',
    text: 'WeavDash did not answer. What you typed is still here; try again.',
};

/** Typed and not saved, by lead. A sheet can be closed by accident, so the text waits here until it is discarded. */
const drafts = new Map<string, { base: LeadForm; form: LeadForm; version: number }>();

/** Edits the details of a lead beside its thread. */
export function EditSheet({
    lead,
    words,
    open,
    onOpenChange,
    onSave,
    onSaved,
}: {
    lead: LeadDetail;
    words: Words;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onSave: (version: number, input: LeadInput) => Promise<Outcome>;
    onSaved: () => void;
}) {
    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent onInteractOutside={(event) => event.preventDefault()}>
                <EditForm {...{ lead, words, onSave, onSaved }} close={() => onOpenChange(false)} />
            </SheetContent>
        </Sheet>
    );
}

function EditForm({
    lead,
    words,
    onSave,
    onSaved,
    close,
}: Pick<React.ComponentProps<typeof EditSheet>, 'lead' | 'words' | 'onSave' | 'onSaved'> & { close: () => void }) {
    const [kept] = useState(() => drafts.get(lead.id));
    /** The saved values that this form started from, to tell what was changed here from what others changed. */
    const [base, setBase] = useState(kept?.base ?? formOf(lead));
    const [version, setVersion] = useState(kept?.version ?? lead.version);
    const [problem, setProblem] = useState<Problem | null>(null);
    const [clashes, setClashes] = useState<FormErrors>({});
    const { ids, form, setForm, errors, pending, submit, change } = useLeadForm(kept?.form ?? base, words);

    const store = (next: LeadForm) => {
        if (sameForm(next, base)) drafts.delete(lead.id);
        else drafts.set(lead.id, { base, form: next, version });
    };
    const save = (event: FormEvent) =>
        submit(event, async () => {
            setProblem(null);
            const outcome = await onSave(version, inputOf(form));
            if (outcome.ok) {
                drafts.delete(lead.id);
                close();
                onSaved();
            } else if (outcome.problem === 'conflict') {
                setProblem({
                    kind: 'conflict',
                    title: 'Someone else saved this first',
                    text: 'Your changes are still here. The other fields show the latest values. Check them and save again.',
                });
            } else {
                setProblem(outcome.problem === 'refused' ? { ...FAILED, text: outcome.message } : FAILED);
            }
        });
    // The latest version arrives with the conflict. It is merged once, with the notice that says so.
    if (problem?.kind === 'conflict' && version !== lead.version) {
        const latest = formOf(lead);
        const merged = mergeForm(base, form, latest);
        setForm(merged.form);
        setClashes(merged.clashes);
        setBase(latest);
        setVersion(lead.version);
    }

    return (
        <form noValidate onSubmit={(event) => void save(event)} className="flex min-h-0 flex-1 flex-col">
            <SheetHeader>
                <SheetTitle>Edit {words.one}</SheetTitle>
                <SheetDescription>{lead.brand_name}</SheetDescription>
            </SheetHeader>
            <SheetBody className="flex flex-col gap-5">
                {kept && !problem && (
                    <p className="text-sm text-foreground-soft">
                        This is what you typed last time. It is not saved yet.
                    </p>
                )}
                {problem && (
                    <Notice kind={problem.kind} title={problem.title}>
                        <p>{problem.text}</p>
                    </Notice>
                )}
                <NameField {...{ ids, form, errors, clashes, words }} onChange={update} />
                <MoreFields {...{ ids, form, errors, clashes, words }} onChange={update} />
                <Status>{pending ? 'Saving…' : ''}</Status>
            </SheetBody>
            <SheetFooter>
                <Button
                    variant="secondary"
                    disabled={pending}
                    onClick={() => {
                        drafts.delete(lead.id);
                        close();
                    }}
                >
                    Cancel
                </Button>
                <Button type="submit" pending={pending}>
                    Save changes
                </Button>
            </SheetFooter>
        </form>
    );

    function update(next: Partial<LeadForm>) {
        change(next);
        store({ ...form, ...next });
    }
}

const NO_BRAND = 'none';
/** A lead that was started and not added, by workspace. */
const started = new Map<string, LeadForm>();

/** Adds a lead in a dialog over the page that is open. The name is enough; the rest is folded away until it is wanted. */
export function AddLead({
    draftKey,
    words,
    leads,
    brands,
    plan,
    recordHref,
    onSave,
    onAdded,
    onClose,
}: {
    draftKey: string;
    words: Words;
    leads: LeadDetail[];
    /** Connected Brands, for owners and admins only. */
    brands: { id: string; brand_name: string; paused: boolean }[];
    plan: { used: number; limit: number; full: boolean } | null;
    recordHref: (id: string) => string;
    onSave: (input: LeadInput, shareWith: string | null) => Promise<Outcome<string>>;
    onAdded: (id: string, name: string) => void;
    /** Escape, the scrim and Close keep what was typed for the next time. Cancel throws it away. */
    onClose: () => void;
}) {
    // Most leads of one person are in one currency, so the latest one is the best guess.
    const blank = emptyForm(leads.find(({ value_minor }) => value_minor !== '0')?.currency ?? 'EUR');
    const [kept] = useState(() => started.get(draftKey));
    const { ids, form, errors, pending, submit, change } = useLeadForm(kept ?? blank, words);
    const [problem, setProblem] = useState<Problem | null>(null);
    const [brand, setBrand] = useState(NO_BRAND);
    const [open, setOpen] = useState(() => !sameForm({ ...form, brand_name: '' }, blank));
    const details = useId();
    const same = form.brand_name.trim() ? sameName(leads, form.brand_name) : undefined;
    const usable = brands.filter(({ paused }) => !paused);
    const update = (next: Partial<LeadForm>) => {
        change(next);
        started.set(draftKey, { ...form, ...next });
    };
    const fields = { ids, form, errors, words, onChange: update };

    return (
        <form
            noValidate
            className="flex min-h-0 flex-col gap-6"
            onSubmit={(event) => {
                if (Object.keys(checkForm(form, words)).some((name) => name !== 'brand_name')) setOpen(true);
                void submit(event, async () => {
                    setProblem(null);
                    const outcome = await onSave(inputOf(form), brand === NO_BRAND ? null : brand);
                    if (outcome.ok) {
                        started.delete(draftKey);
                        onAdded(outcome.value, form.brand_name.trim());
                    } else if (outcome.problem === 'refused') {
                        setProblem({ kind: 'error', title: 'Not added', text: outcome.message });
                    } else {
                        setProblem({ ...FAILED, title: 'Not added' });
                    }
                });
            }}
        >
            <DialogHeader>
                <DialogTitle>Add a {words.one}</DialogTitle>
                <DialogDescription>
                    A name is enough.{' '}
                    {plan && !plan.full && `${plan.used} of ${plan.limit} ${words.many} in your plan are used.`}
                </DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-5">
                {kept && !problem && (
                    <p className="text-sm text-foreground-soft">
                        This is what you typed last time. It is not added yet.
                    </p>
                )}
                {plan?.full && (
                    <Notice kind="paused" title={`Your plan is full: ${plan.used} of ${plan.limit} ${words.many}`}>
                        <p>
                            You cannot add another one now. Everything that is here stays available. Contact your
                            administrator about a larger plan.
                        </p>
                    </Notice>
                )}
                {problem && (
                    <Notice kind={problem.kind} title={problem.title}>
                        <p>{problem.text}</p>
                    </Notice>
                )}
                <div>
                    <NameField {...fields} />
                    <Status>{same ? `There is already a ${words.one} with this name.` : ''}</Status>
                    {same && (
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-foreground-soft">
                            There is already a {words.one} with this name. You can add another.
                            <TextLink href={recordHref(same.id)} onClick={onClose}>
                                Open {same.brand_name}
                            </TextLink>
                        </p>
                    )}
                </div>
                <div>
                    <Button
                        variant="ghost"
                        aria-expanded={open}
                        aria-controls={details}
                        onClick={() => setOpen(!open)}
                        className="-ml-4 justify-start text-left"
                    >
                        <ChevronDown aria-hidden="true" className={open ? 'rotate-180' : ''} />
                        Value, next action, contact and notes
                    </Button>
                    <div id={details} hidden={!open} className={open ? 'mt-3 flex flex-col gap-5' : ''}>
                        <MoreFields {...fields} />
                    </div>
                </div>
                {usable.length > 0 && (
                    <Field
                        label="Share with a connected Brand"
                        hint="The Brand sees the name as it is now, and the stage as it changes. Value, contact, notes and history stay private."
                    >
                        <Select value={brand} onValueChange={setBrand}>
                            <SelectItem value={NO_BRAND}>Do not share</SelectItem>
                            {usable.map(({ id, brand_name }) => (
                                <SelectItem key={id} value={id}>
                                    {brand_name}
                                </SelectItem>
                            ))}
                        </Select>
                    </Field>
                )}
                <Status>{pending ? 'Adding…' : ''}</Status>
            </DialogBody>
            <DialogFooter>
                <Button
                    variant="secondary"
                    disabled={pending}
                    onClick={() => {
                        started.delete(draftKey);
                        onClose();
                    }}
                >
                    Cancel
                </Button>
                <Button type="submit" pending={pending} disabled={plan?.full}>
                    Add {words.one}
                </Button>
            </DialogFooter>
        </form>
    );
}
