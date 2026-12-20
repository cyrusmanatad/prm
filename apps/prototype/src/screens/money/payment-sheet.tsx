import { Button } from '@weavdash/ui/button';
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
import { useId, useRef, useState, type FormEvent } from 'react';
import { CURRENCIES, fromMinor, toMinor } from '../leads/model';
import type { Outcome } from '../leads/types';
import { money } from '../shared/format';
import { amountError, balanceOf, REFERENCE_USED } from './model';
import type { Invoice, Payment, PaymentInput } from './types';

export interface PaymentStart {
    /** The draft that it pays. It is matched to it in the same step. */
    invoice?: Invoice;
    /** The voided payment that it corrects. */
    corrects?: Payment;
    currency: string;
    today: string;
}

/** Records money that has already arrived somewhere else. */
export function PaymentSheet({
    start,
    onSave,
    onClose,
}: {
    start: PaymentStart | null;
    onSave: (input: PaymentInput) => Promise<Outcome<string>>;
    onClose: () => void;
}) {
    return (
        <Sheet open={start !== null} onOpenChange={(open) => !open && onClose()}>
            <SheetContent
                onInteractOutside={(event) => event.preventDefault()}
                onCloseAutoFocus={(event) => {
                    // The button that opened it goes away when everything has come in.
                    event.preventDefault();
                    const opener = document.querySelector<HTMLElement>('#main [data-record]');
                    (opener ?? document.querySelector<HTMLElement>('#main h1'))?.focus();
                }}
            >
                {start && <Form start={start} onSave={onSave} onClose={onClose} />}
            </SheetContent>
        </Sheet>
    );
}

function Form({
    start: { invoice, corrects, currency: usual, today },
    onSave,
    onClose,
}: {
    start: PaymentStart;
    onSave: (input: PaymentInput) => Promise<Outcome<string>>;
    onClose: () => void;
}) {
    const id = useId();
    const from = invoice
        ? { currency: invoice.currency, amount: fromMinor(balanceOf(invoice), invoice.currency) }
        : corrects
          ? { currency: corrects.currency, amount: '' }
          : { currency: usual, amount: '' };
    const [currency, setCurrency] = useState(from.currency);
    const [amount, setAmount] = useState(from.amount);
    const [day, setDay] = useState(corrects?.received_on ?? today);
    const [reference, setReference] = useState('');
    const [errors, setErrors] = useState<{ amount?: string; day?: string; reference?: string }>({});
    const [problem, setProblem] = useState<string>();
    const [pending, setPending] = useState(false);
    const busy = useRef(false);

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (busy.current) return;
        const found = {
            amount: amountError(amount, currency),
            day: !day ? 'Choose the day it arrived.' : day > today ? 'Choose today or an earlier day.' : undefined,
            reference: !reference.trim()
                ? 'Write down where you can find it again.'
                : reference.length > 160
                  ? 'Use 160 characters or fewer.'
                  : undefined,
        };
        setErrors(found);
        const first = (['amount', 'day', 'reference'] as const).find((name) => found[name]);
        if (first) {
            document.getElementById(`${id}-${first}`)?.focus();
            return;
        }
        busy.current = true;
        setPending(true);
        setProblem(undefined);
        const outcome = await onSave({
            currency,
            amount_minor: toMinor(amount, currency)!,
            received_on: day,
            evidence_reference: reference.trim(),
            correction_of: corrects?.id ?? null,
        });
        busy.current = false;
        setPending(false);
        if (outcome.ok) onClose();
        else if (outcome.problem === 'refused' && outcome.message === REFERENCE_USED) {
            setErrors({
                reference: 'This reference is already used, perhaps by a voided payment. Make it more exact.',
            });
            document.getElementById(`${id}-reference`)?.focus();
        } else
            setProblem(
                outcome.problem === 'refused'
                    ? outcome.message
                    : 'WeavDash did not answer. What you typed is still here; try again.',
            );
    }

    return (
        <form noValidate onSubmit={(event) => void submit(event)} className="flex min-h-0 flex-1 flex-col">
            <SheetHeader>
                <SheetTitle>{corrects ? 'Record the right payment' : 'Record a payment'}</SheetTitle>
                <SheetDescription>
                    {invoice
                        ? `For ${invoice.recipient_name}, with ${money({ currency: invoice.currency, amount_minor: balanceOf(invoice) })} still to come.`
                        : 'Money that has already arrived. Nothing is charged or sent.'}
                </SheetDescription>
            </SheetHeader>
            <SheetBody className="flex flex-col gap-5">
                {problem && (
                    <Notice kind="error" title="Not recorded">
                        <p>{problem}</p>
                    </Notice>
                )}
                <div className="grid grid-cols-[minmax(0,1fr)_7rem] items-start gap-x-3">
                    <Field id={`${id}-amount`} label="Amount" required error={errors.amount}>
                        <Input
                            inputMode="decimal"
                            autoComplete="off"
                            value={amount}
                            onChange={(event) => {
                                setAmount(event.target.value);
                                setErrors({ ...errors, amount: undefined });
                            }}
                        />
                    </Field>
                    {invoice ? (
                        // A payment can only be matched to a draft in the same currency.
                        <p className="pt-8 text-sm font-semibold">{currency}</p>
                    ) : (
                        <Field label="Currency">
                            <Select value={currency} onValueChange={setCurrency}>
                                {CURRENCIES.map((value) => (
                                    <SelectItem key={value} value={value}>
                                        {value}
                                    </SelectItem>
                                ))}
                            </Select>
                        </Field>
                    )}
                </div>
                <Field id={`${id}-day`} label="Received on" required error={errors.day}>
                    <Input
                        type="date"
                        max={today}
                        value={day}
                        onChange={(event) => {
                            setDay(event.target.value);
                            setErrors({ ...errors, day: undefined });
                        }}
                    />
                </Field>
                <Field
                    id={`${id}-reference`}
                    label="Reference"
                    required
                    hint="Where you can find it again, such as “Statement 12, line 4”. Each one can be used once."
                    error={errors.reference}
                >
                    <Input
                        autoComplete="off"
                        value={reference}
                        onChange={(event) => {
                            setReference(event.target.value);
                            setErrors({ ...errors, reference: undefined });
                        }}
                    />
                </Field>
                {invoice && (
                    <p className="text-sm text-foreground-muted">
                        It is matched to this draft in the same step, up to what is still to come. Anything above that
                        stays unmatched.
                    </p>
                )}
                <Status>{pending ? 'Recording…' : ''}</Status>
            </SheetBody>
            <SheetFooter>
                <Button variant="secondary" disabled={pending} onClick={onClose}>
                    Cancel
                </Button>
                <Button type="submit" pending={pending}>
                    Record payment
                </Button>
            </SheetFooter>
        </form>
    );
}
