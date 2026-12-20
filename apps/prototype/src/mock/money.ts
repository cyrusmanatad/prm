import type { LeadDetail, Outcome } from '../screens/leads/types';
import { REFERENCE_USED } from '../screens/money/model';
import type { Allocation, Invoice, InvoiceLine, MoneyDesk, Payment } from '../screens/money/types';
import { holder, once } from './holder';
import { stamp } from './leads';
import { FULL, type Store } from './store';
import { clock } from './workspaces';

const KEPT = 'Reverse payment allocations before changing or voiding this draft.';
const ALLOCATED = 'Reverse allocations before voiding this payment.';

const DAY = 86_400_000;
const dayIn = (days: number) => stamp(new Date(clock.getTime() + days * DAY)).slice(0, 10);
export const totalOf = (lines: InvoiceLine[]) =>
    String(lines.reduce((sum, line) => sum + BigInt(line.quantity) * BigInt(line.unit_price_minor), 0n));
const sumOf = (rows: { amount_minor: string }[]) =>
    String(rows.reduce((sum, { amount_minor }) => sum + BigInt(amount_minor), 0n));

const invoice = (
    id: string,
    recipient_name: string,
    currency: string,
    due_date: string | null,
    lines: [string, number, number][],
    status: Invoice['status'] = 'draft',
): Invoice => {
    const rows = lines.map(([description, quantity, major]) => ({
        description,
        quantity,
        unit_price_minor: String(major * 100),
    }));
    return {
        id,
        recipient_name,
        currency,
        due_date,
        status,
        version: 1,
        lines: rows,
        total_minor: totalOf(rows),
        received_minor: '0',
    };
};
const payment = (
    id: string,
    currency: string,
    major: number,
    received_on: string,
    evidence_reference: string,
    rest: Partial<Payment> = {},
): Payment => ({
    id,
    currency,
    amount_minor: String(major * 100),
    received_on,
    evidence_reference,
    status: 'recorded',
    version: 1,
    correction_of: null,
    allocated_minor: '0',
    allocations: [],
    ...rest,
});

interface Books {
    invoices: Invoice[];
    payments: Payment[];
}

function startBooks(leads: LeadDetail[]): Books {
    if (!leads.length) return { invoices: [], payments: [] };
    const work = leads.filter(({ stage }) => ['active', 'repeat-client', 'onboarded'].includes(stage));
    const name = (index: number) => work[index % work.length]!.brand_name;
    const books: Books = { invoices: [], payments: [] };
    const part = (from: Payment, to: Invoice, major: number) => {
        const amount_minor = String(major * 100);
        from.allocations.push({
            id: `${from.id}-${to.id}`,
            invoice_id: to.id,
            recipient_name: to.recipient_name,
            amount_minor,
            reversal_reason: null,
        });
        from.allocated_minor = sumOf(from.allocations);
        to.received_minor = String(BigInt(to.received_minor) + BigInt(amount_minor));
    };
    if (work.length < 20) {
        const soon = invoice('inv-1', name(3), 'EUR', dayIn(4), [
            ['Two videos, first half of the series', 2, 450],
            ['Photo set, ten pictures', 1, 300],
        ]);
        const late = invoice('inv-2', name(1), 'USD', dayIn(-7), [['Usage rights, six months', 1, 900]]);
        const full = invoice('inv-3', name(2), 'EUR', dayIn(-17), [
            ['Filming, two days', 2, 850],
            ['Editing', 1, 450],
        ]);
        const gone = invoice('inv-4', name(1), 'USD', dayIn(-30), [['Usage rights, three months', 1, 500]], 'voided');
        const first = payment('pay-1', 'EUR', 400, dayIn(-3), 'Bank transfer, 14 December');
        const halves = [
            payment('pay-2', 'EUR', 1500, dayIn(-20), 'Bank transfer, 27 November'),
            payment('pay-3', 'EUR', 650, dayIn(-12), 'Bank transfer, 5 December'),
        ];
        part(first, soon, 400);
        part(halves[0]!, full, 1500);
        part(halves[1]!, full, 650);
        const wrong = payment('pay-7', 'EUR', 3000, dayIn(-2), 'Statement 12, line 4', {
            status: 'voided',
            version: 2,
        });
        books.invoices = [soon, late, full, gone];
        books.payments = [
            payment('pay-4', 'EUR', 300, dayIn(-2), 'Statement 12, line 4, corrected', { correction_of: 'pay-7' }),
            wrong,
            first,
            ...halves.reverse(),
            payment('pay-5', 'USD', 450, dayIn(-40), 'Card payout, 7 November'),
            payment('pay-6', 'EUR', 180, dayIn(-64), 'Cash, receipt book 18'),
        ];
        return books;
    }
    /* A busy year: some drafts late, four due within the week, most received in parts. */
    books.invoices = Array.from({ length: 17 }, (_, index) =>
        invoice(
            `inv-${index + 1}`,
            name(index),
            ['EUR', 'EUR', 'USD', 'EUR', 'GBP'][index % 5]!,
            index === 11 ? null : dayIn(index < 3 ? 12 + index * 9 : index < 7 ? index - 3 : -6 * (index - 6)),
            [
                ['Filming and editing', 1 + (index % 3), 600 + index * 40],
                ['Photo set', 1, 250],
            ],
        ),
    );
    books.payments = Array.from({ length: 88 }, (_, index) => {
        const to = books.invoices[index % 22];
        const each = to ? Math.floor(Number(to.total_minor) / 500) : 120 + index * 3;
        const row = payment(
            `pay-${index + 1}`,
            to?.currency ?? 'EUR',
            each,
            dayIn(-1 - index * 3),
            `Statement ${88 - index}, line ${1 + (index % 6)}`,
        );
        if (to && index % 22 > 3) part(row, to, each);
        return row;
    });
    return books;
}

export interface MoneyStore extends MoneyDesk {
    get: () => Books;
    subscribe: (listener: () => void) => () => void;
}

/** Plays App\Services\InvoiceDrafts and ManualPayments. */
export function createMoney(store: Store): MoneyStore {
    const { write, newId, isFull } = store.kernel;
    const state = holder(startBooks(store.get().leads));
    const done: Outcome = { ok: true, value: undefined };
    const stale = { ok: false, problem: 'conflict' } as const;
    const refused = (message: string) => ({ ok: false, problem: 'refused', message }) as const;

    const invoiceOf = (id: string) => state.get().invoices.find((row) => row.id === id);
    const paymentOf = (id: string) => state.get().payments.find((row) => row.id === id);
    const changeInvoice = (id: string, next: (row: Invoice) => Partial<Invoice>) =>
        state.set({ invoices: state.get().invoices.map((row) => (row.id === id ? { ...row, ...next(row) } : row)) });
    const changePayment = (id: string, next: (row: Payment) => Partial<Payment>) =>
        state.set({
            payments: state
                .get()
                .payments.map((row) => (row.id === id ? { ...row, ...next(row), version: row.version + 1 } : row)),
        });
    /** Another window of the owner, or another owner, was first. */
    const rivalInvoice = (id: string) => () =>
        changeInvoice(id, ({ due_date, version }) => ({
            due_date: stamp(new Date((due_date ? new Date(`${due_date}T12:00`) : clock).getTime() + 7 * DAY)).slice(
                0,
                10,
            ),
            version: version + 1,
        }));
    const onInvoice = (id: string, version: number, work: (row: Invoice) => Outcome) =>
        write(() => {
            const row = invoiceOf(id);
            if (!row || row.status !== 'draft' || row.version !== version) return stale;
            return BigInt(row.received_minor) > 0n ? refused(KEPT) : work(row);
        }, rivalInvoice(id));

    return {
        get: state.get,
        subscribe: state.subscribe,
        createInvoice: (input) =>
            write(
                () => {
                    if (isFull()) return refused(FULL);
                    const id = newId('inv-new');
                    const row: Invoice = {
                        ...input,
                        id,
                        status: 'draft',
                        version: 1,
                        total_minor: totalOf(input.lines),
                        received_minor: '0',
                    };
                    state.set({ invoices: [row, ...state.get().invoices] });
                    return { ok: true, value: id };
                },
                () => undefined,
            ),
        updateInvoice: (id, version, input) =>
            onInvoice(id, version, () => {
                changeInvoice(id, () => ({ ...input, total_minor: totalOf(input.lines), version: version + 1 }));
                return done;
            }),
        voidInvoice: (id, version) =>
            onInvoice(id, version, () => {
                changeInvoice(id, () => ({ status: 'voided', version: version + 1 }));
                return done;
            }),
        recordPayment: (input) =>
            write(
                () => {
                    const same = (a: string) =>
                        a.trim().toLowerCase() === input.evidence_reference.trim().toLowerCase();
                    if (state.get().payments.some((row) => same(row.evidence_reference)))
                        return refused(REFERENCE_USED);
                    // Each kind of record has its own quota, but the prototype has one switch for a full plan.
                    if (isFull()) return refused(FULL);
                    const id = newId('pay-new');
                    const row: Payment = {
                        ...input,
                        id,
                        status: 'recorded',
                        version: 1,
                        allocated_minor: '0',
                        allocations: [],
                    };
                    state.set({ payments: [row, ...state.get().payments] });
                    return { ok: true, value: id };
                },
                // Only a payment that is matched at once meets this one.
                () => {
                    const open = state.get().invoices.find(({ status }) => status === 'draft');
                    if (open) rivalInvoice(open.id)();
                },
            ),
        match: ({ payment: from, paymentVersion, invoice: to, invoiceVersion, amount_minor }) =>
            write(() => {
                const row = paymentOf(from);
                const draft = invoiceOf(to);
                if (!row || row.status !== 'recorded' || row.version !== paymentVersion) return stale;
                if (!draft || draft.status !== 'draft' || draft.version !== invoiceVersion) return stale;
                const amount = BigInt(amount_minor);
                const room = [
                    BigInt(row.amount_minor) - BigInt(row.allocated_minor),
                    BigInt(draft.total_minor) - BigInt(draft.received_minor),
                ];
                if (row.currency !== draft.currency || room.some((left) => amount > left))
                    return refused('The amount is larger than what is left of the payment or the draft.');
                const allocation: Allocation = {
                    id: newId('match-new'),
                    invoice_id: to,
                    recipient_name: draft.recipient_name,
                    amount_minor,
                    reversal_reason: null,
                };
                changePayment(from, ({ allocations, allocated_minor }) => ({
                    allocations: [...allocations, allocation],
                    allocated_minor: String(BigInt(allocated_minor) + amount),
                }));
                // Its version stays, as in the product.
                changeInvoice(to, ({ received_minor }) => ({
                    received_minor: String(BigInt(received_minor) + amount),
                }));
                return done;
            }, rivalInvoice(to)),
        undoMatch: (from, id, reason) =>
            write(
                () => {
                    const match = paymentOf(from)?.allocations.find((row) => row.id === id);
                    if (!match || match.reversal_reason !== null) return stale;
                    const amount = BigInt(match.amount_minor);
                    changePayment(from, ({ allocations, allocated_minor }) => ({
                        allocations: allocations.map((row) =>
                            row.id === id ? { ...row, reversal_reason: reason } : row,
                        ),
                        allocated_minor: String(BigInt(allocated_minor) - amount),
                    }));
                    changeInvoice(match.invoice_id, ({ received_minor }) => ({
                        received_minor: String(BigInt(received_minor) - amount),
                    }));
                    return done;
                },
                // It needs no version, so nobody can be first.
                () => undefined,
            ),
        voidPayment: (id, version) =>
            write(
                () => {
                    const row = paymentOf(id);
                    if (!row || row.status !== 'recorded' || row.version !== version) return stale;
                    if (BigInt(row.allocated_minor) > 0n) return refused(ALLOCATED);
                    changePayment(id, () => ({ status: 'voided' }));
                    return done;
                },
                () => changePayment(id, () => ({})),
            ),
    };
}

/** The invoice drafts and payments of one workspace, beside its leads. */
export const moneyOf = once(createMoney);
