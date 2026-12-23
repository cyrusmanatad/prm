import { Button } from '@weavdash/ui/button';
import { DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@weavdash/ui/dialog';
import { Field } from '@weavdash/ui/field';
import { Input } from '@weavdash/ui/input';
import { Notice } from '@weavdash/ui/notice';
import { Select, SelectItem } from '@weavdash/ui/select';
import { Status } from '@weavdash/ui/status';
import { Plus, X } from 'lucide-react';
import { useId, useRef, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { AppLink } from '../../app/app-link';
import { useUnsaved } from '../../app/use-unsaved';
import { CURRENCIES } from '../leads/model';
import type { Outcome } from '../leads/types';
import { count, money, shortDay } from '../shared/format';
import {
    checkInvoice,
    dayOf,
    emptyInvoice,
    emptyLine,
    formOfInvoice,
    formTotal,
    invoiceInput,
    LINE_LIMIT,
    lineTotal,
    sameInvoice,
    type InvoiceForm,
    type LineForm,
} from './model';
import type { Invoice, InvoiceInput } from './types';

/** Typed and not saved, by workspace and draft, so that a page in between loses nothing. */
const drafts = new Map<string, { form: InvoiceForm; version: number }>();

/** Writes a new draft or changes one. */
export function InvoiceEditor({
    draftKey,
    invoice,
    currency,
    recipient = '',
    back,
    onSave,
    onSaved,
    onClose,
}: {
    draftKey: string;
    /** The draft that is changed. Without it a new one is written. */
    invoice?: Invoice;
    /** The usual currency of this workspace. */
    currency: string;
    /** A name to start with. It is only text: a draft does not belong to a lead. */
    recipient?: string;
    /** On a page: where Cancel leads. */
    back?: { text: string; href: string };
    onSave: (version: number, input: InvoiceInput) => Promise<Outcome<string | void>>;
    onSaved: (id: string | void) => void;
    /** In a dialog: closes it. Escape keeps what was typed; Cancel forgets it. */
    onClose?: () => void;
}) {
    const id = useId();
    const [start] = useState(() => (invoice ? formOfInvoice(invoice) : emptyInvoice(currency, recipient)));
    const [{ form, version }, setState] = useState(
        () => drafts.get(draftKey) ?? { form: start, version: invoice?.version ?? 0 },
    );
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [problem, setProblem] = useState<'failed' | 'conflict' | { refused: string } | null>(null);
    const [pending, setPending] = useState(false);
    const busy = useRef(false);
    const fieldId = (name: string) => `${id}-${name}`;
    const total = formTotal(form);
    useUnsaved(!sameInvoice(form, invoice ? formOfInvoice(invoice) : start));

    const change = (next: Partial<InvoiceForm>) =>
        setState((now) => {
            const state = { ...now, form: { ...now.form, ...next } };
            drafts.set(draftKey, state);
            return state;
        });
    const changeLine = (index: number, next: Partial<LineForm>) => {
        change({ lines: form.lines.map((line, at) => (at === index ? { ...line, ...next } : line)) });
        setErrors((now) =>
            Object.fromEntries(
                Object.entries(now).filter(
                    ([key]) => !Object.keys(next).some((name) => key === `lines.${index}.${name}`),
                ),
            ),
        );
    };
    const addLine = () => {
        flushSync(() => change({ lines: [...form.lines, emptyLine()] }));
        document.getElementById(fieldId(`lines.${form.lines.length}.description`))?.focus();
    };
    const removeLine = (index: number) => {
        flushSync(() => {
            change({ lines: form.lines.filter((_, at) => at !== index) });
            setErrors({});
        });
        document.getElementById(fieldId(`lines.${Math.max(0, index - 1)}.description`))?.focus();
    };
    /** Takes what is saved now, in place of what was typed. */
    const takeLatest = () => {
        if (!invoice) return;
        drafts.delete(draftKey);
        setState({ form: formOfInvoice(invoice), version: invoice.version });
        setProblem(null);
        setErrors({});
        (onClose
            ? document.getElementById(fieldId('recipient_name'))
            : document.querySelector<HTMLElement>('#main h1')
        )?.focus();
    };

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (busy.current) return;
        const found = checkInvoice(form);
        setErrors(found);
        const first = Object.keys(found)[0];
        if (first) {
            document.getElementById(fieldId(first))?.focus();
            return;
        }
        busy.current = true;
        setPending(true);
        setProblem(null);
        const outcome = await onSave(version, invoiceInput(form));
        busy.current = false;
        setPending(false);
        if (outcome.ok) {
            drafts.delete(draftKey);
            onSaved(outcome.value);
        } else if (outcome.problem === 'conflict') {
            setProblem('conflict');
        } else setProblem(outcome.problem === 'refused' ? { refused: outcome.message } : 'failed');
    }
    // Saving again then means: over the version that is shown in the notice.
    if (problem === 'conflict' && invoice && version !== invoice.version) setState({ form, version: invoice.version });

    const title = invoice ? 'Edit the draft' : 'Draft an invoice';
    const about = 'It stays private. WeavDash does not number it, send it or collect the money.';
    const totalText = (
        <p className="text-lg font-semibold tabular-nums">
            <span className="mr-3 text-sm font-normal text-foreground-soft">Total</span>
            {money(total)}
        </p>
    );
    const saveText = invoice ? 'Save changes' : 'Save draft';

    if (onClose)
        return (
            <form noValidate onSubmit={(event) => void submit(event)} className="flex min-h-0 flex-col gap-6">
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    <DialogDescription>{about}</DialogDescription>
                </DialogHeader>
                <DialogBody className="-my-6 px-0 py-0 [&>*]:px-6">
                    <div className="flex flex-col gap-5 p-5 sm:p-6">
                        {problem === 'conflict' && invoice ? (
                            <Notice
                                kind="conflict"
                                title="Someone else changed this draft first"
                                actions={
                                    <Button variant="secondary" onClick={takeLatest}>
                                        Use the saved one
                                    </Button>
                                }
                            >
                                <p>
                                    Saved now: {invoice.recipient_name}, {count(invoice.lines.length, 'line')},{' '}
                                    {money({ currency: invoice.currency, amount_minor: invoice.total_minor })},{' '}
                                    {invoice.due_date ? `due ${shortDay(dayOf(invoice.due_date))}` : 'no due date'}.
                                    What you typed is still here. Saving again replaces the saved one.
                                </p>
                            </Notice>
                        ) : (
                            problem && (
                                <Notice kind="error" title="Not saved">
                                    <p>
                                        {typeof problem === 'object' && 'refused' in problem
                                            ? problem.refused
                                            : 'WeavDash did not answer. What you typed is still here; try again.'}
                                    </p>
                                </Notice>
                            )
                        )}
                        <Field id={fieldId('recipient_name')} label="For" required error={errors.recipient_name}>
                            <Input
                                autoComplete="off"
                                value={form.recipient_name}
                                onChange={(event) => {
                                    change({ recipient_name: event.target.value });
                                    setErrors(({ recipient_name: _, ...rest }) => rest);
                                }}
                            />
                        </Field>
                        <div className="grid gap-5 sm:grid-cols-2 sm:gap-x-4">
                            <Field label="Currency">
                                <Select value={form.currency} onValueChange={(currency) => change({ currency })}>
                                    {CURRENCIES.map((value) => (
                                        <SelectItem key={value} value={value}>
                                            {value}
                                        </SelectItem>
                                    ))}
                                </Select>
                            </Field>
                            <Field label="Due on">
                                <Input
                                    type="date"
                                    value={form.due_date}
                                    onChange={(event) => change({ due_date: event.target.value })}
                                />
                            </Field>
                        </div>
                    </div>
                    <section aria-labelledby={fieldId('lines')} className="border-t border-border p-5 sm:p-6">
                        <h2 id={fieldId('lines')} className="mb-3">
                            Lines
                        </h2>
                        <ul className="flex flex-col">
                            {form.lines.map((line, index) => (
                                <Line
                                    key={line.key}
                                    {...{ line, index, errors, fieldId }}
                                    currency={form.currency}
                                    onChange={(next) => changeLine(index, next)}
                                    onRemove={form.lines.length > 1 ? () => removeLine(index) : undefined}
                                />
                            ))}
                        </ul>
                        {form.lines.length < LINE_LIMIT ? (
                            <Button variant="ghost" className="mt-2 -ml-4" onClick={addLine}>
                                <Plus aria-hidden="true" />
                                Add a line
                            </Button>
                        ) : (
                            <p className="mt-2 text-sm text-foreground-muted">A draft can have {LINE_LIMIT} lines.</p>
                        )}
                    </section>
                </DialogBody>
                <DialogFooter className="-mx-6 flex-row flex-wrap items-center justify-between border-t border-border px-6 pt-5 sm:justify-between">
                    {totalText}
                    <Status>{pending ? 'Saving…' : ''}</Status>
                    <div className="flex flex-wrap justify-end gap-2">
                        <Button
                            variant="secondary"
                            disabled={pending}
                            onClick={() => {
                                drafts.delete(draftKey);
                                onClose();
                            }}
                        >
                            Cancel
                        </Button>
                        <Button type="submit" pending={pending}>
                            {saveText}
                        </Button>
                    </div>
                </DialogFooter>
            </form>
        );

    return (
        <div className="max-w-3xl">
            <h1 tabIndex={-1} className="outline-none">
                {title}
            </h1>
            <p className="mt-1 text-foreground-soft">{about}</p>
            <form
                noValidate
                onSubmit={(event) => void submit(event)}
                className="mt-6 rounded-lg border border-border bg-surface"
            >
                <div className="flex flex-col gap-5 p-5 sm:p-6">
                    {problem === 'conflict' && invoice ? (
                        <Notice
                            kind="conflict"
                            title="Someone else changed this draft first"
                            actions={
                                <Button variant="secondary" onClick={takeLatest}>
                                    Use the saved one
                                </Button>
                            }
                        >
                            <p>
                                Saved now: {invoice.recipient_name}, {count(invoice.lines.length, 'line')},{' '}
                                {money({ currency: invoice.currency, amount_minor: invoice.total_minor })},{' '}
                                {invoice.due_date ? `due ${shortDay(dayOf(invoice.due_date))}` : 'no due date'}. What
                                you typed is still here. Saving again replaces the saved one.
                            </p>
                        </Notice>
                    ) : (
                        problem && (
                            <Notice kind="error" title="Not saved">
                                <p>
                                    {typeof problem === 'object' && 'refused' in problem
                                        ? problem.refused
                                        : 'WeavDash did not answer. What you typed is still here; try again.'}
                                </p>
                            </Notice>
                        )
                    )}
                    <Field id={fieldId('recipient_name')} label="For" required error={errors.recipient_name}>
                        <Input
                            autoComplete="off"
                            value={form.recipient_name}
                            onChange={(event) => {
                                change({ recipient_name: event.target.value });
                                setErrors(({ recipient_name: _, ...rest }) => rest);
                            }}
                        />
                    </Field>
                    <div className="grid gap-5 sm:grid-cols-2 sm:gap-x-4">
                        <Field label="Currency">
                            <Select value={form.currency} onValueChange={(currency) => change({ currency })}>
                                {CURRENCIES.map((value) => (
                                    <SelectItem key={value} value={value}>
                                        {value}
                                    </SelectItem>
                                ))}
                            </Select>
                        </Field>
                        <Field label="Due on">
                            <Input
                                type="date"
                                value={form.due_date}
                                onChange={(event) => change({ due_date: event.target.value })}
                            />
                        </Field>
                    </div>
                </div>
                <section aria-labelledby={fieldId('lines')} className="border-t border-border p-5 sm:p-6">
                    <h2 id={fieldId('lines')} className="mb-3">
                        Lines
                    </h2>
                    <ul className="flex flex-col">
                        {form.lines.map((line, index) => (
                            <Line
                                key={line.key}
                                {...{ line, index, errors, fieldId }}
                                currency={form.currency}
                                onChange={(next) => changeLine(index, next)}
                                onRemove={form.lines.length > 1 ? () => removeLine(index) : undefined}
                            />
                        ))}
                    </ul>
                    {form.lines.length < LINE_LIMIT ? (
                        <Button variant="ghost" className="mt-2 -ml-4" onClick={addLine}>
                            <Plus aria-hidden="true" />
                            Add a line
                        </Button>
                    ) : (
                        <p className="mt-2 text-sm text-foreground-muted">A draft can have {LINE_LIMIT} lines.</p>
                    )}
                </section>
                <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-border px-5 py-4 sm:px-6">
                    {totalText}
                    <Status>{pending ? 'Saving…' : ''}</Status>
                    <div className="flex flex-wrap gap-2">
                        {back && (
                            <Button asChild variant="secondary">
                                <AppLink back href={back.href} onClick={() => drafts.delete(draftKey)}>
                                    {back.text}
                                </AppLink>
                            </Button>
                        )}
                        <Button type="submit" pending={pending}>
                            {saveText}
                        </Button>
                    </div>
                </div>
            </form>
        </div>
    );
}

function Line({
    line,
    index,
    currency,
    errors,
    fieldId,
    onChange,
    onRemove,
}: {
    line: LineForm;
    index: number;
    currency: string;
    errors: Record<string, string>;
    fieldId: (name: string) => string;
    onChange: (next: Partial<LineForm>) => void;
    onRemove?: () => void;
}) {
    const name = (field: string) => `lines.${index}.${field}`;
    const amount = lineTotal(line, currency);
    return (
        <li className="border-t border-border-subtle py-4 first:border-t-0 first:pt-0">
            <div
                role="group"
                aria-label={`Line ${index + 1}`}
                className="grid grid-cols-2 gap-x-3 gap-y-3 sm:grid-cols-[minmax(0,1fr)_5.5rem_8rem_7rem_auto] sm:items-start"
            >
                <Field
                    id={fieldId(name('description'))}
                    label="What for"
                    required
                    error={errors[name('description')]}
                    className="col-span-2 sm:col-span-1"
                >
                    <Input
                        autoComplete="off"
                        value={line.description}
                        onChange={(event) => onChange({ description: event.target.value })}
                    />
                </Field>
                <Field id={fieldId(name('quantity'))} label="Quantity" error={errors[name('quantity')]}>
                    <Input
                        inputMode="numeric"
                        autoComplete="off"
                        value={line.quantity}
                        onChange={(event) => onChange({ quantity: event.target.value })}
                    />
                </Field>
                <Field id={fieldId(name('unit'))} label="Price each" error={errors[name('unit')]}>
                    <Input
                        inputMode="decimal"
                        autoComplete="off"
                        value={line.unit}
                        onChange={(event) => onChange({ unit: event.target.value })}
                    />
                </Field>
                <p className="flex min-h-control items-center text-sm font-semibold tabular-nums sm:mt-6.5 sm:justify-end">
                    <span className="mr-2 font-normal text-foreground-muted sm:sr-only">Amount</span>
                    {amount === null ? '–' : money({ currency, amount_minor: amount })}
                </p>
                <div className="text-right sm:mt-6.5">
                    {onRemove && (
                        <Button variant="ghost" size="icon" aria-label={`Remove line ${index + 1}`} onClick={onRemove}>
                            <X aria-hidden="true" />
                        </Button>
                    )}
                </div>
            </div>
        </li>
    );
}
