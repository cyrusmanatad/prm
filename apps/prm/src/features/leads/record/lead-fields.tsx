import { Field } from '@weavdash/ui/field';
import { Input } from '@weavdash/ui/input';
import { Select, SelectItem } from '@weavdash/ui/select';
import { Textarea } from '@weavdash/ui/textarea';
import type { FocusEvent, ReactNode } from 'react';
import { Controller, type RegisterOptions, type UseFormReturn } from 'react-hook-form';
import type { Words } from '../lib/words';
import { currenciesWith } from './amount';
import { labelsOf, type FieldName, type LeadForm } from './lead-form';

/** The fields of a lead, for adding and for editing. */
export function LeadFields({
    form,
    words,
    pending,
    currency: current,
    clashes = {},
    onNameLeft,
    nameHint,
}: {
    form: UseFormReturn<LeadForm>;
    words: Words;
    /** The fields keep the focus while a save runs, but take no text that would then be lost. */
    pending: boolean;
    /** The currency that the lead has. It is offered even if it is not a common one. */
    currency: string;
    /** What someone else saved in the fields that were changed here too. */
    clashes?: Partial<LeadForm>;
    onNameLeft?: (name: string) => void;
    /** Stands under the name. */
    nameHint?: ReactNode;
}) {
    const { register, control, formState, trigger } = form;
    const { isSubmitted } = formState;
    const labels = labelsOf(words);
    const parts = (name: FieldName, hint?: ReactNode) => ({
        label: labels[name],
        error: formState.errors[name]?.message,
        hint: name in clashes ? <Clash name={name} value={clashes[name]} /> : hint,
    });
    const input = (name: FieldName, options?: RegisterOptions<LeadForm, FieldName>) => ({
        autoComplete: 'off',
        readOnly: pending,
        ...register(name, options),
    });
    const nameOptions = {
        onBlur: (event: FocusEvent<HTMLInputElement>) => onNameLeft?.(event.target.value),
    };

    return (
        <>
            <div>
                <Field {...parts('brand_name')} required>
                    <Input {...input('brand_name', nameOptions)} />
                </Field>
                {nameHint}
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_7rem] items-start gap-x-3">
                <Field {...parts('amount')}>
                    <Input inputMode="decimal" {...input('amount')} />
                </Field>
                <Controller
                    control={control}
                    name="currency"
                    render={({ field: { value, onChange, onBlur, ref } }) => (
                        <Field {...parts('currency')}>
                            <Select
                                ref={ref}
                                value={value}
                                onBlur={onBlur}
                                onValueChange={(next) => {
                                    // Radix reports an empty value when its hidden select is drawn anew.
                                    if (pending || !next) return;
                                    onChange(next);
                                    // The currency decides what an amount can be.
                                    if (isSubmitted) void trigger('amount');
                                }}
                            >
                                {[...new Set([...currenciesWith(current), value])].map((code) => (
                                    <SelectItem key={code} value={code}>
                                        {code}
                                    </SelectItem>
                                ))}
                            </Select>
                        </Field>
                    )}
                />
            </div>
            <Field {...parts('next_action_due', 'When it comes up again, in your local time.')}>
                <Input type="datetime-local" {...input('next_action_due')} />
            </Field>
            <div className="grid items-start gap-x-3 gap-y-5 sm:grid-cols-2">
                <Field {...parts('contact_name')}>
                    <Input {...input('contact_name')} />
                </Field>
                <Field {...parts('contact_email')}>
                    <Input type="email" {...input('contact_email')} />
                </Field>
            </div>
            <Field {...parts('notes', `Only your workspace reads them, also when the ${words.one} is shared.`)}>
                <Textarea {...input('notes')} />
            </Field>
        </>
    );
}

/** What is saved now, under a field that keeps the text of this person. */
function Clash({ name, value }: { name: FieldName; value: string | undefined }) {
    const shown = name === 'next_action_due' ? value?.replace('T', ' ') : value;
    return (
        <span className="font-medium text-warning">
            {shown ? `Saved by someone else: ${shown}` : 'Someone else emptied this'}
        </span>
    );
}
