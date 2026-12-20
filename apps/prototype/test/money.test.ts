import { expect, test } from 'vitest';
import { startRecords } from '../src/mock/leads';
import { createMoney } from '../src/mock/money';
import { createStore, FULL } from '../src/mock/store';
import { clock } from '../src/mock/workspaces';
import type { Volume } from '../src/app/view';
import {
    amountError,
    balanceOf,
    checkInvoice,
    dueOf,
    dueThisWeek,
    emptyInvoice,
    emptyLine,
    formTotal,
    invoiceInput,
    invoiceState,
    invoiceSummary,
    leftOf,
    listInvoices,
    listPayments,
    notMatched,
    paymentSummary,
    REFERENCE_USED,
} from '../src/screens/money/model';

const desk = (volume: Volume = 'normal', full = false) => {
    const money = createMoney(createStore(startRecords('professional', volume), { delay: 0, isFull: () => full }));
    return {
        money,
        invoice: (id: string) => money.get().invoices.find((row) => row.id === id)!,
        payment: (id: string) => money.get().payments.find((row) => row.id === id)!,
    };
};

test('the numbers are those that Home shows', () => {
    for (const [volume, drafts, week, payments] of [
        ['empty', 0, 0, 0],
        ['normal', 3, 1, 6],
        ['busy', 17, 4, 88],
    ] as const) {
        const { invoices, payments: all } = desk(volume).money.get();
        expect(listInvoices(invoices, undefined, clock).counts.open).toBe(drafts);
        expect(dueThisWeek(invoices, clock)).toBe(week);
        const { counts } = listPayments(all, undefined);
        expect(counts.all - counts.voided).toBe(payments);
        // No draft ever has more than it asks for.
        expect(invoices.every((row) => BigInt(balanceOf(row)) >= 0n)).toBe(true);
        expect(all.every((row) => BigInt(leftOf(row)) >= 0n)).toBe(true);
    }
});

test('currencies are never added together', () => {
    const { invoices, payments } = desk().money.get();
    expect(invoiceSummary(listInvoices(invoices, undefined, clock))).toBe(
        '€800 and US$900 still to come in. 1 draft is past due.',
    );
    expect(paymentSummary(listPayments(payments, undefined))).toBe('€480 and US$450 are not matched to a draft yet.');
});

test('a draft says where it stands', () => {
    const { invoice } = desk();
    const label = (id: string) => invoiceState(invoice(id), clock).label;
    expect(['inv-1', 'inv-2', 'inv-3', 'inv-4'].map(label)).toEqual([
        'Partly received',
        'Past due',
        'Received in full',
        'Voided',
    ]);
    expect(dueOf(invoice('inv-2'), clock)).toBe('Thu 10 Dec, 7 days ago');
});

test('a draft of nothing has not received anything', () => {
    const { invoice } = desk();
    const nothing = { ...invoice('inv-2'), total_minor: '0' };
    expect(invoiceState(nothing, clock).label).toBe('Draft');
    expect(invoiceSummary(listInvoices([nothing], undefined, clock))).toBe('Nothing is to come in.');
});

test('a full plan refuses new drafts and payments, after the rule about the reference', async () => {
    const { money } = desk('normal', true);
    const payment = {
        currency: 'EUR',
        amount_minor: '100',
        received_on: '2026-12-16',
        evidence_reference: 'Statement 12, line 4',
        correction_of: null,
    };
    expect(await money.recordPayment(payment)).toMatchObject({ message: REFERENCE_USED });
    expect(await money.recordPayment({ ...payment, evidence_reference: 'New' })).toMatchObject({ message: FULL });
    expect(
        await money.createInvoice({ recipient_name: 'A', currency: 'EUR', due_date: null, lines: [] }),
    ).toMatchObject({ message: FULL });
});

test('a payment that was not matched says why, and blames nobody without a reason', () => {
    expect(notMatched({ ok: false, problem: 'conflict' })).toContain('changed first');
    expect(notMatched({ ok: false, problem: 'refused', message: 'Too much.' })).toBe('Too much.');
    expect(notMatched({ ok: false, problem: 'failed' })).toContain('did not answer');
});

test('a payment is recorded, matched, undone and voided, with the rules of the product', async () => {
    const { money, invoice, payment } = desk();
    const input = {
        currency: 'USD',
        amount_minor: '100000',
        received_on: '2026-12-16',
        evidence_reference: 'Statement 13, line 1',
        correction_of: null,
    };
    const made = await money.recordPayment(input);
    if (!made.ok) throw new Error('not recorded');
    expect(await money.recordPayment({ ...input, evidence_reference: 'STATEMENT 12, line 4' })).toMatchObject({
        problem: 'refused',
    });
    const match = (amount_minor: string) =>
        money.match({
            payment: made.value,
            paymentVersion: payment(made.value).version,
            invoice: 'inv-2',
            invoiceVersion: invoice('inv-2').version,
            amount_minor,
        });
    expect(await match('100000'), 'more than the draft asks for').toMatchObject({ problem: 'refused' });
    expect(await match('90000')).toMatchObject({ ok: true });
    expect(invoiceState(invoice('inv-2'), clock).label).toBe('Received in full');
    expect(await money.voidInvoice('inv-2', invoice('inv-2').version)).toMatchObject({ problem: 'refused' });
    expect(await money.voidPayment(made.value, payment(made.value).version)).toMatchObject({ problem: 'refused' });

    await money.undoMatch(made.value, payment(made.value).allocations[0]!.id, 'Wrong client');
    expect(payment(made.value).allocations[0]).toMatchObject({ reversal_reason: 'Wrong client' });
    expect(balanceOf(invoice('inv-2'))).toBe('90000');
    expect(await money.voidPayment(made.value, payment(made.value).version)).toMatchObject({ ok: true });
    expect(await money.voidInvoice('inv-2', invoice('inv-2').version)).toMatchObject({ ok: true });
    expect(await money.voidInvoice('inv-2', invoice('inv-2').version), 'only once').toMatchObject({ ok: false });
});

test('a conflict leaves the draft as the other person saved it', async () => {
    const store = createStore(startRecords('professional', 'normal'), { delay: 0 });
    const money = createMoney(store);
    store.arm('conflict');
    const before = money.get().invoices.find(({ id }) => id === 'inv-2')!;
    expect(await money.voidInvoice('inv-2', before.version)).toEqual({ ok: false, problem: 'conflict' });
    expect(money.get().invoices.find(({ id }) => id === 'inv-2')).toMatchObject({
        status: 'draft',
        due_date: '2026-12-17',
        version: 2,
    });
});

test('the form counts exactly and says what is missing', () => {
    const form = { ...emptyInvoice('EUR', 'Aldermoor'), lines: [{ ...emptyLine(), quantity: '3', unit: '0.10' }] };
    expect(formTotal(form)).toEqual({ currency: 'EUR', amount_minor: '30' });
    expect(Object.keys(checkInvoice(form))).toEqual(['lines.0.description']);
    expect(checkInvoice({ ...form, lines: [{ ...emptyLine(), quantity: '1.5' }] })).toHaveProperty([
        'lines.0.quantity',
    ]);
    expect(invoiceInput(form).lines[0]).toMatchObject({ quantity: 3, unit_price_minor: '10' });
    expect(amountError('0', 'EUR')).toContain('above 0');
    expect(amountError('12.5', 'JPY')).toContain('no decimals');
    expect(amountError('12', 'EUR', '1000')).toBe('At most €10 is left.');
    expect(amountError('10', 'EUR', '1000')).toBeUndefined();
});
