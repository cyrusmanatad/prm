import { Field } from '@weavdash/ui/field';
import { Input } from '@weavdash/ui/input';
import { Select, SelectItem } from '@weavdash/ui/select';
import { Textarea } from '@weavdash/ui/textarea';
import type { FocusEvent, ReactNode } from 'react';
import { Controller, type RegisterOptions, type UseFormReturn } from 'react-hook-form';
import type { Words } from '../lib/words';
import { currenciesWith } from './amount';
import { labelsOf, type FieldName, type LeadForm } from './lead-form';

interface FieldsProps {
    form: UseFormReturn<LeadForm>;
    words: Words;
    /** The fields keep the focus while a save runs, but take no text that would then be lost. */
    pending: boolean;
    /** What someone else saved in the fields that were changed here too. */
    clashes?: Partial<LeadForm>;
}

function useParts({ form: { register, formState }, words, pending, clashes = {} }: FieldsProps) {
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
    return { parts, input };
}

export function NameField({ onLeft, ...props }: FieldsProps & { onLeft?: (name: string) => void }) {
    const { parts, input } = useParts(props);
    const onBlur = (event: FocusEvent<HTMLInputElement>) => onLeft?.(event.target.value);
    return (
        <Field {...parts('brand_name')} required>
            <Input {...input('brand_name', { onBlur })} />
        </Field>
    );
}

export function MoreFields(
    props: FieldsProps & {
        /** The currency that the lead has. It is offered even if it is not a common one. */
        currency: string;
    },
) {
    const { form, words, pending, currency: current } = props;
    const { control, formState, trigger } = form;
    const { isSubmitted } = formState;
    const { parts, input } = useParts(props);
    return (
        <>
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
