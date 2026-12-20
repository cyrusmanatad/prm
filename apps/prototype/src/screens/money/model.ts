import { fromMinor, toMinor, totalsOf } from '../leads/model';
import { count, daysAgo, money, moneyList, shortDay, type Money } from '../shared/format';
import type { Outcome } from '../leads/types';
import type { Invoice, InvoiceInput, Payment } from './types';

/** A day without a time, at noon, so that no time zone moves it. */
export const dayOf = (date: string) => new Date(`${date}T12:00:00`);
const dayText = (date: string, now: Date) => {
    const at = dayOf(date);
    return `${shortDay(at)}${at.getFullYear() === now.getFullYear() ? '' : ` ${at.getFullYear()}`}`;
};

export const balanceOf = ({ total_minor, received_minor }: Invoice) =>
    String(BigInt(total_minor) - BigInt(received_minor));
export const leftOf = ({ amount_minor, allocated_minor }: Payment) =>
    String(BigInt(amount_minor) - BigInt(allocated_minor));
const isOpen = (invoice: Invoice) => invoice.status === 'draft' && balanceOf(invoice) !== '0';

export interface State {
    label: string;
    variant: 'neutral' | 'success' | 'warning' | 'danger';
}

/** Where a draft stands. Only `voided` is a state of the server; the rest follows from the date and the receipts. */
export function invoiceState(invoice: Invoice, now: Date): State {
    if (invoice.status === 'voided') return { label: 'Voided', variant: 'neutral' };
    // It asks for nothing, so nothing has come in or is late.
    if (invoice.total_minor === '0') return { label: 'Draft', variant: 'neutral' };
    if (balanceOf(invoice) === '0') return { label: 'Received in full', variant: 'success' };
    if (invoice.due_date && daysAgo(dayOf(invoice.due_date), now) > 0) return { label: 'Past due', variant: 'danger' };
    return invoice.received_minor === '0'
        ? { label: 'Draft', variant: 'neutral' }
        : { label: 'Partly received', variant: 'warning' };
}

/** When a draft is due, in words: "Mon 21 Dec" or "Thu 10 Dec, 7 days ago". */
export function dueOf(invoice: Invoice, now: Date): string {
    const { due_date } = invoice;
    if (!due_date) return 'No due date';
    const late = daysAgo(dayOf(due_date), now);
    const day = late === 0 ? 'today' : late === -1 ? 'tomorrow' : dayText(due_date, now);
    return late > 0 && isOpen(invoice) ? `${day}, ${count(late, 'day')} ago` : day;
}

export function paymentState(payment: Payment): State {
    if (payment.status === 'voided') return { label: 'Voided', variant: 'neutral' };
    const left = leftOf(payment);
    if (left === '0') return { label: 'Matched', variant: 'success' };
    return payment.allocated_minor === '0'
        ? { label: 'Not matched', variant: 'warning' }
        : { label: 'Partly matched', variant: 'warning' };
}
export const receivedOn = ({ received_on }: Payment, now: Date) => dayText(received_on, now);

export const INVOICE_FILTERS = { open: 'Drafts', voided: 'Voided', all: 'All' } as const;
export const PAYMENT_FILTERS = { all: 'All', unallocated: 'Not matched', voided: 'Voided' } as const;

/** The one refusal that belongs to a field. Laravel sends every refusal about money under `version`, so its text tells. */
export const REFERENCE_USED = 'Evidence reference already recorded, including voided history.';

/** GET /finance/invoices. Newest first, without a search. */
export function listInvoices(all: Invoice[], show: string | undefined, now: Date) {
    const filter = show && show in INVOICE_FILTERS ? (show as keyof typeof INVOICE_FILTERS) : 'open';
    const drafts = all.filter(({ status }) => status === 'draft');
    const voided = all.filter(({ status }) => status === 'voided');
    return {
        filter,
        rows: { open: drafts, voided, all }[filter],
        counts: { open: drafts.length, voided: voided.length, all: all.length },
        open: totalsOf(drafts.map((row) => ({ currency: row.currency, value_minor: balanceOf(row) }))),
        received: totalsOf(drafts.map((row) => ({ currency: row.currency, value_minor: row.received_minor }))),
        pastDue: drafts.filter((row) => invoiceState(row, now).label === 'Past due').length,
    };
}

/** GET /finance/payments. */
export function listPayments(all: Payment[], show: string | undefined) {
    const filter = show && show in PAYMENT_FILTERS ? (show as keyof typeof PAYMENT_FILTERS) : 'all';
    const recorded = all.filter(({ status }) => status === 'recorded');
    const unallocated = recorded.filter((row) => leftOf(row) !== '0');
    const voided = all.filter(({ status }) => status === 'voided');
    return {
        filter,
        rows: { all, unallocated, voided }[filter],
        counts: { all: all.length, unallocated: unallocated.length, voided: voided.length },
        left: totalsOf(unallocated.map((row) => ({ currency: row.currency, value_minor: leftOf(row) }))),
    };
}

export function invoiceSummary({ counts, open, received, pastDue }: ReturnType<typeof listInvoices>): string {
    if (!counts.open) return 'No open draft.';
    const left = open.length
        ? `${moneyList(open)} still to come in`
        : received.length
          ? 'Everything has come in'
          : 'Nothing is to come in';
    return `${left}.${pastDue ? ` ${count(pastDue, 'draft')} ${pastDue === 1 ? 'is' : 'are'} past due.` : ''}`;
}
export function paymentSummary({ counts, left }: ReturnType<typeof listPayments>): string {
    const recorded = counts.all - counts.voided;
    if (!recorded) return 'No payment recorded.';
    return left.length
        ? `${moneyList(left)} ${counts.unallocated === 1 ? 'is' : 'are'} not matched to a draft yet.`
        : 'Every payment is matched to a draft.';
}

/** App\Services\ProfessionalHub: drafts with a due date from today to six days from now, also if already received. */
export const dueThisWeek = (all: Invoice[], now: Date) =>
    all.filter(({ status, due_date }) => {
        const ahead = due_date ? -daysAgo(dayOf(due_date), now) : -1;
        return status === 'draft' && ahead >= 0 && ahead <= 6;
    }).length;

/** Why the second step was not done. The payment stays, so it is matched from its own page. */
export function notMatched(outcome: Extract<Outcome, { ok: false }>) {
    if (outcome.problem === 'conflict') return 'The draft was changed first. Check it, then match the payment.';
    if (outcome.problem === 'refused') return outcome.message;
    return 'WeavDash did not answer the second step. Check the draft, and match the payment if it is not there.';
}

/** Open drafts that a payment can be matched to, and payments with something left for a draft. */
export const draftsFor = (payment: Payment, invoices: Invoice[]) =>
    invoices.filter((row) => isOpen(row) && row.currency === payment.currency);
export const paymentsFor = (invoice: Invoice, payments: Payment[]) =>
    payments.filter((row) => row.status === 'recorded' && row.currency === invoice.currency && leftOf(row) !== '0');
export const smaller = (a: string, b: string) => (BigInt(a) < BigInt(b) ? a : b);

/** Why an amount would be refused. `most` is the largest that is allowed. */
export function amountError(amount: string, currency: string, most?: string): string | undefined {
    const minor = toMinor(amount, currency);
    if (minor === null || minor === '0')
        return fromMinor('150', currency) === '150'
            ? `Enter a whole amount above 0. ${currency} has no decimals.`
            : 'Enter an amount above 0, such as 1200 or 1200.50.';
    if (most !== undefined && BigInt(minor) > BigInt(most))
        return `At most ${money({ currency, amount_minor: most })} is left.`;
    return undefined;
}

/* The form of a draft. */

export interface LineForm {
    key: number;
    description: string;
    quantity: string;
    unit: string;
}
export interface InvoiceForm {
    recipient_name: string;
    currency: string;
    due_date: string;
    lines: LineForm[];
}
let keys = 0;
export const emptyLine = (): LineForm => ({ key: (keys += 1), description: '', quantity: '1', unit: '' });
export const emptyInvoice = (currency: string, recipient_name = ''): InvoiceForm => ({
    recipient_name,
    currency,
    due_date: '',
    lines: [emptyLine()],
});
export const formOfInvoice = (invoice: Invoice): InvoiceForm => ({
    recipient_name: invoice.recipient_name,
    currency: invoice.currency,
    due_date: invoice.due_date ?? '',
    lines: invoice.lines.map(({ description, quantity, unit_price_minor }) => ({
        key: (keys += 1),
        description,
        quantity: String(quantity),
        unit: fromMinor(unit_price_minor, invoice.currency),
    })),
});

/** Whether two forms hold the same text. The keys of the lines are only for drawing. */
export function sameInvoice(a: InvoiceForm, b: InvoiceForm) {
    const text = (form: InvoiceForm) =>
        JSON.stringify(form, (name, value: unknown) => (name === 'key' ? undefined : value));
    return text(a) === text(b);
}

export const LINE_LIMIT = 50;
const quantityOf = (text: string) => (/^\d{1,7}$/.test(text.trim()) ? Number(text) : NaN);
/** The amount of one line, or null while it is not complete. */
export function lineTotal({ quantity, unit }: LineForm, currency: string): string | null {
    const minor = toMinor(unit, currency);
    const times = quantityOf(quantity);
    return minor !== null && times >= 1 ? String(BigInt(minor) * BigInt(times)) : null;
}
export const formTotal = ({ lines, currency }: InvoiceForm): Money => ({
    currency,
    amount_minor: String(lines.reduce((sum, line) => sum + BigInt(lineTotal(line, currency) ?? '0'), 0n)),
});

/** Errors by field: `recipient_name`, or `lines.2.unit`. */
export function checkInvoice(form: InvoiceForm): Record<string, string> {
    const errors: Record<string, string> = {};
    const name = form.recipient_name.trim();
    if (!name) errors.recipient_name = 'Enter who the invoice is for.';
    else if (name.length > 160) errors.recipient_name = 'Use 160 characters or fewer.';
    form.lines.forEach((line, index) => {
        if (!line.description.trim()) errors[`lines.${index}.description`] = 'Say what this line is for.';
        else if (line.description.length > 240) errors[`lines.${index}.description`] = 'Use 240 characters or fewer.';
        const quantity = quantityOf(line.quantity);
        if (!(quantity >= 1 && quantity <= 1_000_000))
            errors[`lines.${index}.quantity`] = 'Enter a whole number from 1.';
        if (toMinor(line.unit, form.currency) === null) errors[`lines.${index}.unit`] = 'Enter a price, such as 450.';
    });
    return errors;
}
export const invoiceInput = (form: InvoiceForm): InvoiceInput => ({
    recipient_name: form.recipient_name.trim(),
    currency: form.currency,
    due_date: form.due_date || null,
    lines: form.lines.map((line) => ({
        description: line.description.trim(),
        quantity: quantityOf(line.quantity),
        unit_price_minor: toMinor(line.unit, form.currency) ?? '0',
    })),
});
