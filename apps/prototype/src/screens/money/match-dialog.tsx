import { Button } from '@weavdash/ui/button';
import {
    Dialog,
    DialogBody,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@weavdash/ui/dialog';
import { Field } from '@weavdash/ui/field';
import { Input } from '@weavdash/ui/input';
import { Notice } from '@weavdash/ui/notice';
import { Select, SelectItem } from '@weavdash/ui/select';
import { Status } from '@weavdash/ui/status';
import { useId, useRef, useState, type FormEvent } from 'react';
import { fromMinor, toMinor } from '../leads/model';
import type { Outcome } from '../leads/types';
import { money } from '../shared/format';
import { amountError, balanceOf, leftOf, receivedOn, smaller } from './model';
import type { Invoice, MatchInput, Payment } from './types';

/** Matches a payment to a draft. One side is known, the other is chosen. */
export function MatchDialog({
    open,
    invoices,
    payments,
    now,
    onMatch,
    onClose,
}: {
    open: boolean;
    /** The drafts to choose from, or the one that is known. */
    invoices: Invoice[];
    payments: Payment[];
    now: Date;
    onMatch: (input: MatchInput) => Promise<Outcome>;
    onClose: () => void;
}) {
    return (
        <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
            <DialogContent
                onInteractOutside={(event) => event.preventDefault()}
                onCloseAutoFocus={(event) => {
                    // The button that opened it goes away when nothing is left to match.
                    event.preventDefault();
                    const opener = document.querySelector<HTMLElement>('#main [data-match]');
                    (opener ?? document.querySelector<HTMLElement>('#main h1'))?.focus();
                }}
            >
                <Form {...{ invoices, payments, now, onMatch, onClose }} />
            </DialogContent>
        </Dialog>
    );
}

function Form({ invoices, payments, now, onMatch, onClose }: Omit<Parameters<typeof MatchDialog>[0], 'open'>) {
    const id = useId();
    const [invoiceId, setInvoice] = useState(invoices[0]?.id ?? '');
    const [paymentId, setPayment] = useState(payments[0]?.id ?? '');
    const invoice = invoices.find((row) => row.id === invoiceId);
    const payment = payments.find((row) => row.id === paymentId);
    const most = (from?: Payment, to?: Invoice) => (from && to ? smaller(leftOf(from), balanceOf(to)) : '0');
    const suggestion = (from?: Payment, to?: Invoice) => fromMinor(most(from, to), from?.currency ?? 'EUR');
    const [amount, setAmount] = useState(() => suggestion(payment, invoice));
    const [error, setError] = useState<string>();
    const [problem, setProblem] = useState<{ kind: 'error' | 'conflict'; text: string }>();
    const [pending, setPending] = useState(false);
    const busy = useRef(false);

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (busy.current || !invoice || !payment) return;
        const wrong = amountError(amount, payment.currency, most(payment, invoice));
        setError(wrong);
        if (wrong) {
            document.getElementById(`${id}-amount`)?.focus();
            return;
        }
        busy.current = true;
        setPending(true);
        setProblem(undefined);
        const outcome = await onMatch({
            payment: payment.id,
            paymentVersion: payment.version,
            invoice: invoice.id,
            invoiceVersion: invoice.version,
            amount_minor: toMinor(amount, payment.currency)!,
        });
        busy.current = false;
        setPending(false);
        if (outcome.ok) onClose();
        else
            setProblem(
                outcome.problem === 'conflict'
                    ? {
                          kind: 'conflict',
                          text: 'The draft or the payment was changed first. You see the latest; check it and match again.',
                      }
                    : {
                          kind: 'error',
                          text: outcome.problem === 'refused' ? outcome.message : 'WeavDash did not answer. Try again.',
                      },
            );
    }

    return (
        <form noValidate onSubmit={(event) => void submit(event)} className="flex min-h-0 flex-col gap-6">
            <DialogHeader>
                <DialogTitle>
                    {payments.length === 1 && payment ? `Match ${money(payment)}` : 'Match a payment'}
                </DialogTitle>
                <DialogDescription>
                    It says which draft the money was for. You can undo it later, and the undone match stays in the
                    history.
                </DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-5">
                {problem && (
                    <Notice kind={problem.kind} title="Not matched">
                        <p>{problem.text}</p>
                    </Notice>
                )}
                <Field label="Invoice draft" hint={`Open drafts in ${payment?.currency ?? 'the same currency'}.`}>
                    <Select
                        value={invoiceId}
                        onValueChange={(next) => {
                            setInvoice(next);
                            setAmount(
                                suggestion(
                                    payment,
                                    invoices.find((row) => row.id === next),
                                ),
                            );
                            setError(undefined);
                        }}
                    >
                        {invoices.map((row) => (
                            <SelectItem key={row.id} value={row.id}>
                                {row.recipient_name}, {money({ currency: row.currency, amount_minor: balanceOf(row) })}{' '}
                                to come
                            </SelectItem>
                        ))}
                    </Select>
                </Field>
                {payments.length > 1 && (
                    <Field label="Payment">
                        <Select
                            value={paymentId}
                            onValueChange={(next) => {
                                setPayment(next);
                                setAmount(
                                    suggestion(
                                        payments.find((row) => row.id === next),
                                        invoice,
                                    ),
                                );
                                setError(undefined);
                            }}
                        >
                            {payments.map((row) => (
                                <SelectItem key={row.id} value={row.id}>
                                    {money({ currency: row.currency, amount_minor: leftOf(row) })}, received{' '}
                                    {receivedOn(row, now)}
                                </SelectItem>
                            ))}
                        </Select>
                    </Field>
                )}
                <Field
                    id={`${id}-amount`}
                    label={`Amount in ${payment?.currency ?? ''}`}
                    required
                    hint={
                        payment &&
                        `Up to ${money({ currency: payment.currency, amount_minor: most(payment, invoice) })}.`
                    }
                    error={error}
                >
                    <Input
                        inputMode="decimal"
                        autoComplete="off"
                        value={amount}
                        onChange={(event) => {
                            setAmount(event.target.value);
                            setError(undefined);
                        }}
                    />
                </Field>
                <Status>{pending ? 'Matching…' : ''}</Status>
            </DialogBody>
            <DialogFooter>
                <Button variant="secondary" disabled={pending} onClick={onClose}>
                    Cancel
                </Button>
                <Button type="submit" pending={pending}>
                    Match
                </Button>
            </DialogFooter>
        </form>
    );
}
